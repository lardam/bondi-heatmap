import { connection } from "next/server";
import { Suspense } from "react";
import { agrupar, conMinimo, promedio } from "@/lib/agrupar";
import { ErrorApiTransporte, obtenerFeed } from "@/lib/api-transporte";
import { N_MINIMO_EN_VIVO } from "@/lib/config";

// Etapa 1: resumen en texto. En la etapa 2 esta página pasa a ser el mapa.
export default function Inicio() {
  return (
    <main className="mx-auto flex w-full max-w-2xl flex-col gap-4 p-6">
      <h1 className="text-2xl font-semibold">Velocidad de los colectivos en CABA</h1>
      <p className="text-sm text-zinc-600 dark:text-zinc-400">
        Mide la velocidad de los colectivos, paradas incluidas, no la del tránsito general.
      </p>
      <Suspense fallback={<p role="status">Cargando posiciones…</p>}>
        <ResumenEnVivo />
      </Suspense>
    </main>
  );
}

async function ResumenEnVivo() {
  await connection(); // se calcula en cada pedido, no en el build

  let resultado;
  try {
    const { feed, origen } = await obtenerFeed();
    resultado = { ...agrupar(feed), origen };
  } catch (error) {
    const mensaje = error instanceof ErrorApiTransporte ? error.message : "Error inesperado";
    return <p role="alert" className="text-red-700 dark:text-red-400">{mensaje}</p>;
  }

  const zonas = conMinimo(resultado.zonas, N_MINIMO_EN_VIVO).sort((a, b) => promedio(a) - promedio(b));

  return (
    <section className="flex flex-col gap-3">
      {resultado.origen === "ejemplo" && (
        <p className="rounded bg-amber-100 px-3 py-2 text-sm text-amber-900">
          Datos de ejemplo: no hay credenciales de la API configuradas.
        </p>
      )}
      {zonas.length === 0 ? (
        <p>Todavía no hay datos suficientes.</p>
      ) : (
        <table className="text-sm">
          <caption className="text-left text-zinc-600 dark:text-zinc-400">
            Hexágonos con al menos {N_MINIMO_EN_VIVO} colectivos
          </caption>
          <thead>
            <tr className="text-left">
              <th className="py-1">Hexágono H3</th>
              <th>Promedio (km/h)</th>
              <th>Colectivos</th>
            </tr>
          </thead>
          <tbody>
            {zonas.map((z) => (
              <tr key={z.hex}>
                <td className="py-1 font-mono">{z.hex}</td>
                <td>{promedio(z).toFixed(1)}</td>
                <td>{z.n}</td>
              </tr>
            ))}
          </tbody>
        </table>
      )}
    </section>
  );
}
