import type { Metadata } from "next";
import { cacheLife } from "next/cache";
import Link from "next/link";
import { ZONA_HORARIA } from "@/lib/config";
import { leerEstado } from "@/lib/db";

export const metadata: Metadata = { title: "Estado del recolector · Velocidad de colectivos en CABA" };

const fecha = (iso: string) =>
  new Date(iso).toLocaleString("es-AR", { timeZone: ZONA_HORARIA, dateStyle: "short", timeStyle: "short" });
const segundos = (ms: number | null) => (ms === null ? "—" : `${(ms / 1000).toLocaleString("es-AR", { maximumFractionDigits: 1 })} s`);
const porcentaje = (parte: number, total: number) => (total === 0 ? "—" : `${Math.round((parte / total) * 100)} %`);

// Se cachea 15 minutos (lo mismo que tarda en llegar una muestra nueva): las visitas no despiertan la base.
async function obtenerEstado() {
  "use cache";
  cacheLife({ stale: 300, revalidate: 900, expire: 3600 });
  if (!process.env.DATABASE_URL) return null;
  try {
    return await leerEstado();
  } catch (error) {
    console.error("estado:", error instanceof Error ? error.message : error);
    return null;
  }
}

export default async function Estado() {
  const estado = await obtenerEstado();

  return (
    <main className="mx-auto h-dvh max-w-3xl overflow-y-auto p-6">
      <Link href="/" className="text-sm text-zinc-600 underline underline-offset-2">
        ← Volver al mapa
      </Link>
      <h1 className="mt-3 text-2xl font-semibold">Estado del recolector</h1>
      <p className="mt-1 text-sm text-zinc-600">
        El cron consulta la API de transporte de la Ciudad cada 15 minutos. Si falla, reintenta dentro de la misma
        corrida. Últimos 7 días; se actualiza cada 15 minutos.
      </p>

      {!estado ? (
        <p role="status" className="mt-6">
          No se pudo leer el estado. Revisá que la base de datos esté configurada.
        </p>
      ) : (
        <Contenido {...estado} />
      )}
    </main>
  );
}

function Contenido({ corridas, latencia, ultimaMuestra }: NonNullable<Awaited<ReturnType<typeof obtenerEstado>>>) {
  const exitosas = corridas.filter((c) => c.ok);
  const recuperadas = exitosas.filter((c) => c.intentos > 1).length;
  const intentos = corridas.reduce((t, c) => t + c.intentos, 0);

  if (corridas.length === 0) {
    return (
      <p role="status" className="mt-6">
        Todavía no hay corridas registradas.
      </p>
    );
  }

  return (
    <>
      <dl className="mt-6 grid grid-cols-2 gap-3 sm:grid-cols-4">
        <Dato titulo="Corridas con muestra" valor={porcentaje(exitosas.length, corridas.length)} detalle={`${exitosas.length} de ${corridas.length}`} />
        <Dato titulo="Salvadas por un reintento" valor={String(recuperadas)} detalle={`${intentos} ${intentos === 1 ? "intento" : "intentos"} en total`} />
        <Dato titulo="Latencia de la API" valor={segundos(latencia.p50)} detalle={`mediana · p95 ${segundos(latencia.p95)}`} />
        <Dato
          titulo="Última muestra"
          valor={ultimaMuestra.creada ? fecha(ultimaMuestra.creada) : "—"}
          detalle={`${ultimaMuestra.total.toLocaleString("es-AR")} guardadas`}
        />
      </dl>

      <h2 className="mt-8 text-lg font-semibold">Últimas corridas</h2>
      <div className="mt-2 overflow-x-auto">
        <table className="w-full text-left text-sm tabular-nums">
          <thead className="border-b border-zinc-300 text-zinc-600">
            <tr>
              <th scope="col" className="py-2 pr-4 font-medium">Inicio</th>
              <th scope="col" className="pr-4 font-medium">Resultado</th>
              <th scope="col" className="pr-4 font-medium">Intentos</th>
              <th scope="col" className="pr-4 font-medium">Latencia</th>
              <th scope="col" className="font-medium">Fallas</th>
            </tr>
          </thead>
          <tbody>
            {corridas.slice(0, 30).map((c) => (
              <tr key={c.ejecucion} className="border-b border-zinc-100">
                <td className="py-1.5 pr-4">{fecha(c.ejecucion)}</td>
                <td className="pr-4">{c.ok ? "✓ Guardada" : "✗ Sin muestra"}</td>
                <td className="pr-4">{c.intentos}</td>
                <td className="pr-4">{segundos(c.latencia_ok)}</td>
                <td className="text-zinc-600">{c.motivos ?? "—"}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </>
  );
}

function Dato({ titulo, valor, detalle }: { titulo: string; valor: string; detalle: string }) {
  return (
    <div className="rounded-lg border border-zinc-200 p-3">
      <dt className="text-xs text-zinc-600">{titulo}</dt>
      <dd className="mt-1 text-xl font-semibold">{valor}</dd>
      <dd className="text-xs text-zinc-600">{detalle}</dd>
    </div>
  );
}
