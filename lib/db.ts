import { neon } from "@neondatabase/serverless";
import { fechaHoraBuenosAires } from "./fecha";
import type { FilaHistorica, TipoDia } from "./historico";
import type { Zona } from "./tipos";

/** Cliente HTTP de Neon: una consulta por pedido, ideal para funciones serverless. */
export function conexion() {
  const url = process.env.DATABASE_URL;
  if (!url) throw new Error("Falta DATABASE_URL");
  return neon(url);
}

/**
 * Registra el feed y acumula sus zonas en una sola sentencia SQL, que Postgres ejecuta de forma atómica.
 * Si `feed_ts` ya estaba registrado, `nueva` queda vacía y no se suma nada: repetir es inofensivo.
 */
export async function guardarMuestra(feedTs: number, zonas: Zona[]) {
  const { fecha, hora } = fechaHoraBuenosAires(feedTs);
  const sql = conexion();
  const [resultado] = await sql`
    with nueva as (
      insert into muestras (feed_ts) values (${feedTs})
      on conflict (feed_ts) do nothing
      returning feed_ts
    ),
    acumuladas as (
      insert into velocidad_zona (fecha, hora, hex, suma, n)
      select ${fecha}::date, ${hora}::smallint, z.hex, z.suma, z.n
      from unnest(${zonas.map((z) => z.hex)}::text[], ${zonas.map((z) => z.suma)}::real[], ${zonas.map((z) => z.n)}::int[])
        as z(hex, suma, n)
      where exists (select 1 from nueva)
      on conflict (fecha, hora, hex) do update
        set suma = velocidad_zona.suma + excluded.suma,
            n = velocidad_zona.n + excluded.n
      returning 1
    )
    select (select count(*) from nueva)::int as nueva, (select count(*) from acumuladas)::int as zonas
  `;
  return { fecha, hora, nueva: resultado?.nueva === 1, zonasGuardadas: Number(resultado?.zonas ?? 0) };
}

/** Totales por hexágono y hora, sumando todos los días del tipo pedido (isodow 6 y 7 = fin de semana). */
export async function leerHistorico(dia: TipoDia): Promise<FilaHistorica[]> {
  const sql = conexion();
  const filas = await sql`
    select hex, hora, sum(suma)::float8 as suma, sum(n)::int as n
    from velocidad_zona
    where (extract(isodow from fecha) >= 6) = ${dia === "finde"}
    group by hex, hora
  `;
  return filas as FilaHistorica[];
}
