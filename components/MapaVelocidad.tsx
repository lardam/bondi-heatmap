"use client";

import { Map as MapaLibre, NavigationControl, setWorkerUrl, type GeoJSONSource, type PointLike } from "maplibre-gl";
import "maplibre-gl/dist/maplibre-gl.css";
import { useEffect, useRef, useState } from "react";
import { BBOX_CABA, ZONA_HORARIA } from "@/lib/config";
import { colorPorPromedio, ESCALA_KMH, OPACIDAD_ZONAS } from "@/lib/escala";
import type { PropiedadesZona, RespuestaEnVivo } from "@/lib/tipos";

// Mapa base gratuito y sin API key.
const ESTILO = "https://tiles.openfreemap.org/styles/positron";
const REFRESCO_MS = 60_000; // coincide con el s-maxage de /api/en-vivo

// MapLibre 6 calcula la URL de su worker en tiempo de ejecución y el bundler no la detecta.
// Con `new URL(..., import.meta.url)` Turbopack publica el archivo como asset de la misma versión.
setWorkerUrl(new URL("maplibre-gl/dist/maplibre-gl-worker.mjs", import.meta.url).href);

const TEXTOS_MAPA = {
  "Map.Title": "Mapa de velocidad de colectivos. Flechas para moverse, + y − para acercar, Enter para ver la zona del centro.",
  "NavigationControl.ZoomIn": "Acercar",
  "NavigationControl.ZoomOut": "Alejar",
  "AttributionControl.ToggleAttribution": "Mostrar u ocultar créditos",
};

export default function MapaVelocidad() {
  const contenedor = useRef<HTMLDivElement>(null);
  const mapa = useRef<MapaLibre | null>(null);
  const [mapaListo, setMapaListo] = useState(false);
  const [datos, setDatos] = useState<RespuestaEnVivo | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [hexSeleccionado, setHexSeleccionado] = useState<string | null>(null);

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
      m.addSource("zonas", { type: "geojson", data: { type: "FeatureCollection", features: [] } });
      m.addLayer({
        id: "zonas-relleno",
        type: "fill",
        source: "zonas",
        paint: { "fill-color": colorPorPromedio, "fill-opacity": OPACIDAD_ZONAS, "fill-outline-color": "#ffffff" },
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

  // Pedir los datos al montar, cada minuto y al tocar "Reintentar" (que incrementa `intento`).
  const [intento, setIntento] = useState(0);
  useEffect(() => {
    let vigente = true;
    const actualizar = () =>
      pedirEnVivo().then((r) => {
        if (!vigente) return;
        if (r.ok) setDatos(r.datos);
        setError(r.ok ? null : r.error);
      });
    actualizar();
    const intervalo = setInterval(actualizar, REFRESCO_MS);
    return () => {
      vigente = false;
      clearInterval(intervalo);
    };
  }, [intento]);

  // Volcar los datos y la selección al mapa.
  useEffect(() => {
    if (mapaListo && datos) mapa.current?.getSource<GeoJSONSource>("zonas")?.setData(datos.zonas);
  }, [mapaListo, datos]);

  useEffect(() => {
    if (mapaListo) mapa.current?.setFilter("zonas-seleccion", ["==", ["get", "hex"], hexSeleccionado ?? ""]);
  }, [mapaListo, hexSeleccionado]);

  useEffect(() => {
    const cerrarConEscape = (e: KeyboardEvent) => e.key === "Escape" && setHexSeleccionado(null);
    window.addEventListener("keydown", cerrarConEscape);
    return () => window.removeEventListener("keydown", cerrarConEscape);
  }, []);

  const seleccion = datos?.zonas.features.find((f) => f.properties.hex === hexSeleccionado)?.properties ?? null;
  const sinDatos = datos !== null && datos.zonas.features.length === 0;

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
        <p className="text-sm text-zinc-700">
          En vivo{datos && ` · ${horaBuenosAires(datos.feedTs)}`}
        </p>
        <p className="mt-1 text-xs text-zinc-600">
          Mide la velocidad de los colectivos, paradas incluidas, no la del tránsito general.
        </p>
        {datos?.origen === "ejemplo" && (
          <p className="mt-2 rounded bg-amber-100 px-2 py-1 text-xs font-medium text-amber-900">
            Datos de ejemplo: no hay credenciales de la API configuradas.
          </p>
        )}
      </header>

      <Estado cargando={!datos && !error} error={error} sinDatos={sinDatos} onReintentar={() => setIntento((i) => i + 1)} />

      <Leyenda />

      {seleccion && <PanelZona zona={seleccion} onCerrar={() => setHexSeleccionado(null)} />}
    </div>
  );
}

function Estado(props: { cargando: boolean; error: string | null; sinDatos: boolean; onReintentar: () => void }) {
  if (!props.cargando && !props.error && !props.sinDatos) return null;
  return (
    <div className="absolute top-1/2 left-1/2 w-[min(20rem,90%)] -translate-1/2 rounded-lg bg-white/95 p-4 text-center shadow">
      {props.cargando && <p role="status">Cargando posiciones de los colectivos…</p>}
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
      {props.sinDatos && !props.error && <p role="status">Todavía no hay datos suficientes.</p>}
    </div>
  );
}

function Leyenda() {
  const maximo = ESCALA_KMH.at(-1)![0];
  const gradiente = ESCALA_KMH.map(([kmh, color]) => `${color} ${(kmh / maximo) * 100}%`).join(", ");
  return (
    <figure className="absolute bottom-8 left-2 w-52 rounded-lg bg-white/95 p-2 text-xs shadow">
      <figcaption className="mb-1 font-medium">Velocidad promedio (km/h)</figcaption>
      <div aria-hidden className="h-3 rounded" style={{ background: `linear-gradient(to right, ${gradiente})`, opacity: OPACIDAD_ZONAS }} />
      <div aria-hidden className="mt-0.5 flex justify-between">
        <span>0</span>
        <span>10</span>
        <span>20</span>
        <span>30+</span>
      </div>
      <p className="sr-only">Escala de bordó (0 km/h, lento) a rojo, naranja y amarillo (30 km/h o más, rápido).</p>
      <p className="mt-1 text-zinc-600">Zonas con al menos 3 colectivos.</p>
    </figure>
  );
}

function PanelZona({ zona, onCerrar }: { zona: PropiedadesZona; onCerrar: () => void }) {
  return (
    <section
      aria-label="Zona seleccionada"
      aria-live="polite"
      className="absolute inset-x-2 bottom-8 rounded-lg bg-white p-4 shadow-lg sm:inset-x-auto sm:top-2 sm:right-14 sm:bottom-auto sm:w-64"
    >
      <div className="flex items-start justify-between gap-2">
        <h2 className="text-sm font-medium text-zinc-700">Zona seleccionada</h2>
        <button
          type="button"
          onClick={onCerrar}
          aria-label="Cerrar detalle de la zona"
          className="-m-1 rounded p-1 leading-none text-zinc-600 hover:bg-zinc-100 focus-visible:outline-2"
        >
          ✕
        </button>
      </div>
      <p className="mt-1 text-3xl font-semibold">
        {zona.promedio.toLocaleString("es-AR")} <span className="text-base font-normal">km/h</span>
      </p>
      <p className="text-sm text-zinc-700">
        Promedio de {zona.n} {zona.n === 1 ? "colectivo" : "colectivos"} en este momento
      </p>
    </section>
  );
}

const horaBuenosAires = (unixSegundos: number) =>
  new Date(unixSegundos * 1000).toLocaleTimeString("es-AR", { timeZone: ZONA_HORARIA, hour: "2-digit", minute: "2-digit" });

async function pedirEnVivo(): Promise<{ ok: true; datos: RespuestaEnVivo } | { ok: false; error: string }> {
  try {
    const respuesta = await fetch("/api/en-vivo");
    const cuerpo = await respuesta.json();
    if (!respuesta.ok) return { ok: false, error: cuerpo.error ?? `Error ${respuesta.status}` };
    return { ok: true, datos: cuerpo as RespuestaEnVivo };
  } catch {
    return { ok: false, error: "No se pudo conectar con el servidor" };
  }
}
