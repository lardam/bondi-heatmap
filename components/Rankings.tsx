import type { Puesto } from "@/lib/tipos";

const kmh = (x: number) => `${x.toLocaleString("es-AR", { minimumFractionDigits: 1, maximumFractionDigits: 1 })} km/h`;

/**
 * Los barrios y las líneas más lentos. `lineas` es undefined en el histórico,
 * que no guarda la línea de cada colectivo.
 */
export default function Rankings(props: { barrios: Puesto[]; lineas?: Puesto[]; coberturaLineas?: number }) {
  return (
    <details className="mt-2 border-t border-zinc-200 pt-2 text-sm">
      <summary className="cursor-pointer font-medium focus-visible:outline-2 focus-visible:outline-offset-2">
        Dónde van más lentos
      </summary>
      <Lista titulo="Barrios" puestos={props.barrios} nombre={(p) => p.nombre} />
      {props.lineas ? (
        <>
          <Lista titulo="Líneas" puestos={props.lineas} nombre={(p) => `Línea ${p.nombre}`} />
          {props.coberturaLineas !== undefined && (
            <p className="mt-1 text-xs text-zinc-600">
              Sobre el {Math.round(props.coberturaLineas * 100)} % de los colectivos: los que tienen la línea
              identificada. Paradas incluidas, solo dentro de CABA.
            </p>
          )}
        </>
      ) : (
        <p className="mt-2 text-xs text-zinc-600">El ranking de líneas está solo en el modo en vivo.</p>
      )}
    </details>
  );
}

function Lista(props: { titulo: string; puestos: Puesto[]; nombre: (p: Puesto) => string }) {
  return (
    <section className="mt-2">
      <h2 className="text-xs font-medium text-zinc-600">{props.titulo}</h2>
      {props.puestos.length === 0 ? (
        <p className="text-xs text-zinc-600">Todavía no hay datos suficientes.</p>
      ) : (
        <ol className="mt-0.5 list-inside list-decimal tabular-nums marker:text-zinc-500">
          {props.puestos.map((p) => (
            <li key={p.nombre} title={`${p.n.toLocaleString("es-AR")} mediciones`}>
              {props.nombre(p)} <span className="float-right">{kmh(p.promedio)}</span>
            </li>
          ))}
        </ol>
      )}
    </section>
  );
}
