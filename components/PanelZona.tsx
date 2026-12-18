"use client";

import type { TipoDia, ZonaHistorica } from "@/lib/historico";
import type { PropiedadesZona } from "@/lib/tipos";

interface Props {
  modo: "vivo" | "historico";
  /** Valor de la zona en el momento (vivo) o la hora (histórico) que se está viendo; null si no alcanza el mínimo. */
  valor: PropiedadesZona | null;
  /** Serie de 24 horas: undefined mientras carga, null si no hay datos suficientes. */
  historica: ZonaHistorica | null | undefined;
  hora: number;
  dia: TipoDia;
  comparar: boolean;
  onCerrar: () => void;
}

const NOMBRE_DIA: Record<TipoDia, string> = { habil: "días hábiles", finde: "fines de semana" };
const formato = (x: number) => x.toLocaleString("es-AR");

export default function PanelZona(p: Props) {
  return (
    <section
      aria-label="Zona seleccionada"
      className="absolute inset-x-2 bottom-8 z-10 rounded-lg bg-white p-4 shadow-lg sm:inset-x-auto sm:top-2 sm:right-14 sm:bottom-auto sm:w-72"
    >
      <div className="flex items-start justify-between gap-2">
        <h2 className="text-sm font-medium text-zinc-700">Zona seleccionada</h2>
        <button
          type="button"
          onClick={p.onCerrar}
          aria-label="Cerrar detalle de la zona"
          className="-m-1 rounded p-1 leading-none text-zinc-600 hover:bg-zinc-100 focus-visible:outline-2"
        >
          ✕
        </button>
      </div>

      <div aria-live="polite">
        {p.valor ? (
          <>
            <p className="mt-1 text-3xl font-semibold">
              {formato(p.valor.promedio)} <span className="text-base font-normal">km/h</span>
            </p>
            <p className="text-sm text-zinc-700">
              {p.modo === "vivo"
                ? `Promedio de ${p.valor.n} ${p.valor.n === 1 ? "colectivo" : "colectivos"} en este momento`
                : `Promedio de ${formato(p.valor.n)} mediciones a las ${p.hora} h, ${NOMBRE_DIA[p.dia]}`}
            </p>
            {p.comparar && p.valor.relativo !== undefined && p.historica?.base != null && (
              <p className="mt-1 text-sm font-medium text-zinc-900">
                {p.valor.relativo} % de su velocidad de 0 a 5 h ({formato(p.historica.base)} km/h)
              </p>
            )}
          </>
        ) : (
          <p className="mt-1 text-sm text-zinc-700">
            {p.comparar && p.historica && p.historica.base === null
              ? "Esta zona todavía no tiene datos suficientes de 0 a 5 h para compararla."
              : `Todavía no hay datos suficientes en esta zona ${p.modo === "vivo" ? "en este momento" : "a esta hora"}.`}
          </p>
        )}
      </div>

      <h3 className="mt-3 text-xs font-medium text-zinc-700">Promedio por hora · {NOMBRE_DIA[p.dia]}</h3>
      {p.historica === undefined ? (
        <p className="mt-1 text-xs text-zinc-600">Cargando el histórico…</p>
      ) : p.historica === null ? (
        <p className="mt-1 text-xs text-zinc-600">Todavía no hay datos suficientes para el gráfico.</p>
      ) : (
        <GraficoHoras promedios={p.historica.promedios} horaActual={p.hora} base={p.historica.base} />
      )}
    </section>
  );
}

const ANCHO = 240;
const ALTO_BARRAS = 64;
const PASO = ANCHO / 24;
const ANCHO_BARRA = PASO - 2; // 2 px de separación entre barras
const RADIO = 2;

/** Barras de 24 horas: una sola serie, sin leyenda; la hora que se ve en el mapa va resaltada. */
function GraficoHoras({ promedios, horaActual, base }: { promedios: (number | null)[]; horaActual: number; base: number | null }) {
  const valores = promedios.filter((v): v is number => v !== null);
  const maximo = Math.ceil(Math.max(30, base ?? 0, ...valores) / 10) * 10;
  const y = (kmh: number) => ALTO_BARRAS * (1 - kmh / maximo);

  return (
    <figure className="mt-3">
      <svg viewBox={`0 0 ${ANCHO} ${ALTO_BARRAS + 14}`} className="w-full overflow-visible" aria-hidden>
        <text x={0} y={-3} className="fill-zinc-500 text-[8px]">
          {maximo} km/h
        </text>
        {base !== null && (
          <g>
            <line x1={0} x2={ANCHO} y1={y(base)} y2={y(base)} className="stroke-zinc-500" strokeDasharray="3 3" />
            <text x={ANCHO} y={y(base) - 2} textAnchor="end" className="fill-zinc-600 text-[8px]">
              0 a 5 h
            </text>
          </g>
        )}
        {promedios.map((v, h) => {
          const x = h * PASO + 1;
          return (
            <g key={h}>
              {v !== null && <path d={barraRedondeada(x, y(v), ALTO_BARRAS)} className={h === horaActual ? "fill-zinc-900" : "fill-zinc-400"} />}
              {/* Zona de hover más grande que la barra: toda la columna. */}
              <rect x={h * PASO} y={0} width={PASO} height={ALTO_BARRAS} fill="transparent">
                <title>{v === null ? `${h} h: sin datos suficientes` : `${h} h: ${formato(v)} km/h`}</title>
              </rect>
            </g>
          );
        })}
        <line x1={0} x2={ANCHO} y1={ALTO_BARRAS} y2={ALTO_BARRAS} className="stroke-zinc-300" />
        {[0, 6, 12, 18, 23].map((h) => (
          <text key={h} x={h * PASO + PASO / 2} y={ALTO_BARRAS + 11} textAnchor="middle" className="fill-zinc-600 text-[8px]">
            {h} h
          </text>
        ))}
      </svg>
      <table className="sr-only">
        <caption>Velocidad promedio por hora</caption>
        <tbody>
          {promedios.map((v, h) => (
            <tr key={h}>
              <th scope="row">{h} h</th>
              <td>{v === null ? "sin datos suficientes" : `${formato(v)} km/h`}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </figure>
  );
}

/** Rectángulo apoyado en la base con solo las esquinas de arriba redondeadas. */
function barraRedondeada(x: number, arriba: number, base: number) {
  const r = Math.min(RADIO, (base - arriba) / 2, ANCHO_BARRA / 2);
  const derecha = x + ANCHO_BARRA;
  return `M${x},${base} V${arriba + r} Q${x},${arriba} ${x + r},${arriba} H${derecha - r} Q${derecha},${arriba} ${derecha},${arriba + r} V${base} Z`;
}
