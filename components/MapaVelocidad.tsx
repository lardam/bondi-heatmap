"use client";

import { Map as MapaLibre, NavigationControl, setWorkerUrl, type GeoJSONSource, type PointLike } from "maplibre-gl";
import "maplibre-gl/dist/maplibre-gl.css";
import Link from "next/link";
import { useEffect, useMemo, useRef, useState } from "react";
import ControlesHistorico from "@/components/ControlesHistorico";
import PanelZona from "@/components/PanelZona";
import Rankings from "@/components/Rankings";
import { BBOX_CABA, N_MINIMO_EN_VIVO, N_MINIMO_HISTORICO, ZONA_HORARIA } from "@/lib/config";
import { colorSegun, ESCALA_KMH, ESCALA_RELATIVA, OPACIDAD_ZONAS } from "@/lib/escala";
import { ahoraEnBuenosAires } from "@/lib/fecha";
import { geojsonDeHora, type RespuestaHistorico, type TipoDia } from "@/lib/historico";
import type { RespuestaEnVivo, ZonasGeoJSON } from "@/lib/tipos";

// Mapa base gratuito y sin API key.
const ESTILO = "https://tiles.openfreemap.org/styles/positron";
const REFRESCO_MS = 60_000; // coincide con el s-maxage de /api/en-vivo
const PASO_REPRODUCCION_MS = 1500;
const VACIO: ZonasGeoJSON = { type: "FeatureCollection", features: [] };

// MapLibre 6 calcula la URL de su worker en tiempo de ejecución y el bundler no la detecta.
// Con `new URL(..., import.meta.url)` Turbopack publica el archivo como asset de la misma versión.
setWorkerUrl(new URL("maplibre-gl/dist/maplibre-gl-worker.mjs", import.meta.url).href);

const TEXTOS_MAPA = {
  "Map.Title": "Mapa de velocidad de colectivos. Flechas para moverse, + y − para acercar, Enter para ver la zona del centro.",
  "NavigationControl.ZoomIn": "Acercar",
  "NavigationControl.ZoomOut": "Alejar",
  "AttributionControl.ToggleAttribution": "Mostrar u ocultar créditos",
};

type Modo = "vivo" | "historico";
type Resultado<T> = { ok: true; datos: T } | { ok: false; error: string };

export default function MapaVelocidad() {
  const contenedor = useRef<HTMLDivElement>(null);
  const mapa = useRef<MapaLibre | null>(null);
  const [mapaListo, setMapaListo] = useState(false);

  const [modo, setModo] = useState<Modo>("vivo");
  const [hexSeleccionado, setHexSeleccionado] = useState<string | null>(null);

  const [vivo, setVivo] = useState<RespuestaEnVivo | null>(null);
  const [errorVivo, setErrorVivo] = useState<string | null>(null);
  const [intentoVivo, setIntentoVivo] = useState(0);

  // Histórico: se pide una vez por tipo de día y queda en memoria (la CDN lo cachea una hora).
  const [historicos, setHistoricos] = useState<Partial<Record<TipoDia, Resultado<RespuestaHistorico>>>>({});
  const [dia, setDia] = useState<TipoDia>("habil");
  const [hora, setHora] = useState(0);
  const [reproduciendo, setReproduciendo] = useState(false);
  const [comparar, setComparar] = useState(false);

  // Crear el mapa una sola vez.
  useEffect(() => {
    const m = new MapaLibre({
      container: contenedor.current!,
      style: ESTILO,
      bounds: BBOX_CABA,
      fitBoundsOptions: { padding: 16 },
      locale: TEXTOS_MAPA,
      attributionControl: { compact: true },
      // Las animaciones de cámara ya respetan prefers-reduced-motion en MapLibre.
    });
    m.addControl(new NavigationControl({ showCompass: false }), "top-right");

    m.on("load", () => {
      m.addSource("zonas", { type: "geojson", data: VACIO });
      m.addLayer({
        id: "zonas-relleno",
        type: "fill",
        source: "zonas",
        paint: { "fill-opacity": OPACIDAD_ZONAS, "fill-outline-color": "#ffffff" },
      });
      m.addLayer({
        id: "zonas-seleccion",
        type: "line",
        source: "zonas",
        filter: ["==", ["get", "hex"], ""],
        paint: { "line-color": "#000000", "line-width": 3 },
      });
      setMapaListo(true);
    });

    const zonaEn = (punto: PointLike) =>
      m.queryRenderedFeatures(punto, { layers: ["zonas-relleno"] })[0]?.properties?.hex ?? null;

    m.on("click", (e) => setHexSeleccionado(zonaEn(e.point)));
    m.on("mousemove", "zonas-relleno", () => (m.getCanvas().style.cursor = "pointer"));
    m.on("mouseleave", "zonas-relleno", () => (m.getCanvas().style.cursor = ""));

    // Teclado: con el mapa enfocado, Enter elige la zona bajo la mira del centro.
    m.getCanvas().addEventListener("keydown", (e) => {
      if (e.key === "Enter") setHexSeleccionado(zonaEn(m.project(m.getCenter())));
    });

    mapa.current = m;
    return () => m.remove();
  }, []);

  // En vivo: pedir al entrar al modo, cada minuto y al tocar "Reintentar".
  useEffect(() => {
    if (modo !== "vivo") return;
    let vigente = true;
    const actualizar = () =>
      pedir<RespuestaEnVivo>("/api/en-vivo").then((r) => {
        if (!vigente) return;
        if (r.ok) setVivo(r.datos);
        setErrorVivo(r.ok ? null : r.error);
      });
    actualizar();
    const intervalo = setInterval(actualizar, REFRESCO_MS);
    return () => {
      vigente = false;
      clearInterval(intervalo);
    };
  }, [modo, intentoVivo]);

  // El gráfico de 24 h usa el histórico del tipo de día que se está viendo; en vivo, el del día del feed.
  const diaGrafico: TipoDia = modo === "historico" || !vivo ? dia : ahoraEnBuenosAires(new Date(vivo.feedTs * 1000)).dia;
  const necesitaHistorico = modo === "historico" || hexSeleccionado !== null;

  useEffect(() => {
    if (!necesitaHistorico || historicos[diaGrafico]) return;
    let vigente = true;
    pedir<RespuestaHistorico>(`/api/historico?dia=${diaGrafico}`).then((r) => {
      if (vigente) setHistoricos((h) => ({ ...h, [diaGrafico]: r }));
    });
    return () => {
      vigente = false;
    };
  }, [necesitaHistorico, diaGrafico, historicos]);

  // Reproducción: avanza una hora por paso. Nunca arranca sola.
  useEffect(() => {
    if (!reproduciendo) return;
    const intervalo = setInterval(() => setHora((h) => (h + 1) % 24), PASO_REPRODUCCION_MS);
    return () => clearInterval(intervalo);
  }, [reproduciendo]);

  const historico = historicos[diaGrafico];
  const comparando = modo === "historico" && comparar;
  const zonasMapa = useMemo(() => {
    if (modo === "vivo") return vivo?.zonas ?? null;
    return historico?.ok ? geojsonDeHora(historico.datos.zonas, hora, comparar) : null;
  }, [modo, vivo, historico, hora, comparar]);

  // Volcar datos, colores y selección al mapa.
  useEffect(() => {
    if (mapaListo) mapa.current?.getSource<GeoJSONSource>("zonas")?.setData(zonasMapa ?? VACIO);
  }, [mapaListo, zonasMapa]);

  useEffect(() => {
    const color = comparando ? colorSegun("relativo", ESCALA_RELATIVA) : colorSegun("promedio", ESCALA_KMH);
    if (mapaListo) mapa.current?.setPaintProperty("zonas-relleno", "fill-color", color);
  }, [mapaListo, comparando]);

  useEffect(() => {
    if (mapaListo) mapa.current?.setFilter("zonas-seleccion", ["==", ["get", "hex"], hexSeleccionado ?? ""]);
  }, [mapaListo, hexSeleccionado]);

  useEffect(() => {
    const cerrarConEscape = (e: KeyboardEvent) => e.key === "Escape" && setHexSeleccionado(null);
    window.addEventListener("keydown", cerrarConEscape);
    return () => window.removeEventListener("keydown", cerrarConEscape);
  }, []);

  const cambiarModo = (nuevo: Modo) => {
    if (nuevo === modo) return;
    setReproduciendo(false);
    if (nuevo === "historico") {
      // Arranca en el tipo de día y la hora actuales de Buenos Aires.
      const ahora = ahoraEnBuenosAires();
      setDia(ahora.dia);
      setHora(ahora.hora);
    }
    setModo(nuevo);
  };

  const valorSeleccionado = zonasMapa?.features.find((f) => f.properties.hex === hexSeleccionado)?.properties ?? null;
  const historicaSeleccionada = !historico
    ? undefined
    : historico.ok
      ? (historico.datos.zonas.find((z) => z.hex === hexSeleccionado) ?? null)
      : null;

  const estado = estadoDeCarga();
  function estadoDeCarga(): { cargando?: string; error?: string; vacio?: string } {
    if (modo === "vivo") {
      if (errorVivo) return { error: errorVivo };
      if (!vivo) return { cargando: "Cargando posiciones de los colectivos…" };
      return vivo.zonas.features.length === 0 ? { vacio: "Todavía no hay datos suficientes." } : {};
    }
    if (!historico) return { cargando: "Cargando el histórico…" };
    if (!historico.ok) return { error: historico.error };
    if (historico.datos.zonas.length === 0)
      return { vacio: "Todavía no hay datos suficientes. El recolector suma una muestra cada 15 minutos." };
    if (zonasMapa?.features.length === 0)
      return {
        vacio: comparar
          ? `Todavía no hay datos suficientes de las ${hora} h y de 0 a 5 h para comparar.`
          : `Todavía no hay datos suficientes de las ${hora} h.`,
      };
    return {};
  }

  const reintentar = () =>
    modo === "vivo" ? setIntentoVivo((i) => i + 1) : setHistoricos((h) => ({ ...h, [diaGrafico]: undefined }));

  return (
    <div className="group relative h-dvh w-full">
      {/* h-full y no absolute: el CSS de MapLibre fuerza position: relative en el contenedor. */}
      <div ref={contenedor} className="h-full w-full" />

      {/* Mira visible solo cuando el mapa tiene el foco del teclado. */}
      <div
        aria-hidden
        className="pointer-events-none absolute top-1/2 left-1/2 hidden size-6 -translate-1/2 rounded-full border-2 border-black group-has-[canvas:focus-visible]:block"
      />

      <header className="absolute top-2 left-2 max-w-[calc(100%-4rem)] rounded-lg bg-white/95 p-3 shadow sm:max-w-sm">
        <h1 className="text-base font-semibold sm:text-lg">Velocidad de los colectivos en CABA</h1>
        <div role="group" aria-label="Modo" className="mt-2 inline-flex overflow-hidden rounded border border-zinc-300 text-sm">
          {(["vivo", "historico"] as const).map((m) => (
            <button
              key={m}
              type="button"
              aria-pressed={modo === m}
              onClick={() => cambiarModo(m)}
              className="px-2.5 py-1 aria-pressed:bg-zinc-900 aria-pressed:text-white focus-visible:outline-2 focus-visible:-outline-offset-2"
            >
              {m === "vivo" ? "En vivo" : "Histórico"}
            </button>
          ))}
        </div>
        <p className="mt-1 text-sm text-zinc-700">
          {modo === "vivo"
            ? `Ahora${vivo ? ` · ${horaBuenosAires(vivo.feedTs)}` : ""}`
            : `Promedio a las ${hora} h · ${dia === "habil" ? "días hábiles" : "fines de semana"}`}
        </p>
        <p className="mt-1 text-xs text-zinc-600">
          Mide la velocidad de los colectivos, paradas incluidas, no la del tránsito general.{" "}
          <Link href="/estado" className="underline underline-offset-2">
            Estado del recolector
          </Link>
        </p>
        {modo === "vivo" && vivo && (
          <Rankings barrios={vivo.barrios} lineas={vivo.lineas} coberturaLineas={vivo.coberturaLineas} />
        )}
        {modo === "historico" && historico?.ok && <Rankings barrios={historico.datos.barrios[hora] ?? []} />}
        {modo === "vivo" && vivo?.origen === "ejemplo" && (
          <p className="mt-2 rounded bg-amber-100 px-2 py-1 text-xs font-medium text-amber-900">
            Datos de ejemplo: no hay credenciales de la API configuradas.
          </p>
        )}
      </header>

      <Estado {...estado} onReintentar={reintentar} />

      <div className="absolute right-2 bottom-8 left-2 flex flex-col items-start gap-2 sm:right-auto">
        <Leyenda modo={modo} comparando={comparando} />
        {modo === "historico" && (
          <ControlesHistorico
            hora={hora}
            onHora={setHora}
            reproduciendo={reproduciendo}
            onReproducir={setReproduciendo}
            dia={dia}
            onDia={setDia}
            comparar={comparar}
            onComparar={setComparar}
          />
        )}
      </div>

      {hexSeleccionado && (
        <PanelZona
          modo={modo}
          valor={valorSeleccionado}
          historica={historicaSeleccionada}
          hora={modo === "vivo" && vivo ? ahoraEnBuenosAires(new Date(vivo.feedTs * 1000)).hora : hora}
          dia={diaGrafico}
          comparar={comparando}
          onCerrar={() => setHexSeleccionado(null)}
        />
      )}
    </div>
  );
}

function Estado(props: { cargando?: string; error?: string; vacio?: string; onReintentar: () => void }) {
  if (!props.cargando && !props.error && !props.vacio) return null;
  return (
    <div className="absolute top-1/2 left-1/2 w-[min(20rem,90%)] -translate-1/2 rounded-lg bg-white/95 p-4 text-center shadow">
      {props.cargando && (
        <div role="status">
          {/* eslint-disable-next-line @next/next/no-img-element -- imagen chica y estática, no hace falta next/image */}
          <img src="/cabeza.webp" alt="" width={54} height={80} className="mx-auto mb-2 h-20 w-auto motion-safe:animate-cabeceo" />
          <p>{props.cargando}</p>
        </div>
      )}
      {props.vacio && <p role="status">{props.vacio}</p>}
      {props.error && (
        <div role="alert">
          <p className="text-red-800">{props.error}</p>
          <button
            type="button"
            onClick={props.onReintentar}
            className="mt-3 rounded bg-zinc-900 px-3 py-1.5 text-sm text-white focus-visible:outline-2 focus-visible:outline-offset-2"
          >
            Reintentar
          </button>
        </div>
      )}
    </div>
  );
}

function Leyenda({ modo, comparando }: { modo: Modo; comparando: boolean }) {
  const escala = comparando ? ESCALA_RELATIVA : ESCALA_KMH;
  const [minimo, maximo] = [escala[0]![0], escala.at(-1)![0]];
  const gradiente = escala.map(([v, color]) => `${color} ${((v - minimo) / (maximo - minimo)) * 100}%`).join(", ");
  const etiquetas = comparando ? ["40 % o menos", "70 %", "100 % o más"] : ["0", "10", "20", "30+"];

  return (
    <figure className="w-56 rounded-lg bg-white/95 p-2 text-xs shadow">
      <figcaption className="mb-1 font-medium">
        {comparando ? "Velocidad respecto de su promedio de 0 a 5 h" : "Velocidad promedio (km/h)"}
      </figcaption>
      <div aria-hidden className="h-3 rounded" style={{ background: `linear-gradient(to right, ${gradiente})`, opacity: OPACIDAD_ZONAS }} />
      <div aria-hidden className="mt-0.5 flex justify-between">
        {etiquetas.map((e) => (
          <span key={e}>{e}</span>
        ))}
      </div>
      <p className="sr-only">
        {comparando
          ? "Escala de bordó (40 % o menos de su velocidad de madrugada) a amarillo (igual o más rápido que de madrugada)."
          : "Escala de bordó (0 km/h, lento) a rojo, naranja y amarillo (30 km/h o más, rápido)."}
      </p>
      <p className="mt-1 text-zinc-600">
        {modo === "vivo"
          ? `Zonas con al menos ${N_MINIMO_EN_VIVO} colectivos.`
          : `Zonas con al menos ${N_MINIMO_HISTORICO} mediciones${comparando ? " a esta hora y de 0 a 5 h" : ""}.`}
      </p>
    </figure>
  );
}

const horaBuenosAires = (unixSegundos: number) =>
  new Date(unixSegundos * 1000).toLocaleTimeString("es-AR", { timeZone: ZONA_HORARIA, hour: "2-digit", minute: "2-digit" });

async function pedir<T>(url: string): Promise<Resultado<T>> {
  try {
    const respuesta = await fetch(url);
    const cuerpo = await respuesta.json();
    if (!respuesta.ok) return { ok: false, error: cuerpo.error ?? `Error ${respuesta.status}` };
    return { ok: true, datos: cuerpo as T };
  } catch {
    return { ok: false, error: "No se pudo conectar con el servidor" };
  }
}
