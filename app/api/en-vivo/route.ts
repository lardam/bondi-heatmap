import { connection } from "next/server";
import { agrupar, conMinimo } from "@/lib/agrupar";
import { ErrorApiTransporte, obtenerFeed } from "@/lib/api-transporte";
import { barrioDeHex } from "@/lib/barrios";
import { N_MINIMO_EN_VIVO, N_MINIMO_RANKING_EN_VIVO } from "@/lib/config";
import { zonasAGeoJSON } from "@/lib/geojson";
import { redirigirSiNoCanonica } from "@/lib/http";
import { lineaDe } from "@/lib/lineas";
import { masLentos, sumarPor } from "@/lib/ranking";
import type { RespuestaEnVivo } from "@/lib/tipos";

// La API de transporte puede tardar más de 20 s.
export const maxDuration = 60;

export async function GET(request: Request) {
  await connection(); // siempre en el momento del pedido, nunca en el build
  const redireccion = redirigirSiNoCanonica(request, "");
  if (redireccion) return redireccion;

  try {
    const { feed, origen } = await obtenerFeed();
    const { feedTs, zonas, porRecorrido } = agrupar(feed);
    const recorridos = [...porRecorrido].map(([ruta, r]) => ({ ...r, linea: lineaDe(ruta) }));
    const porLinea = sumarPor(recorridos, (r) => r.linea);
    const total = recorridos.reduce((t, r) => t + r.n, 0);
    const conLinea = [...porLinea.values()].reduce((t, l) => t + l.n, 0);
    const cuerpo: RespuestaEnVivo = {
      origen,
      feedTs,
      zonas: zonasAGeoJSON(conMinimo(zonas, N_MINIMO_EN_VIVO)),
      barrios: masLentos(sumarPor(zonas, (z) => barrioDeHex(z.hex)), N_MINIMO_RANKING_EN_VIVO),
      lineas: masLentos(porLinea, N_MINIMO_RANKING_EN_VIVO),
      coberturaLineas: total ? conLinea / total : 0,
    };
    // La CDN de Vercel guarda la respuesta un minuto: la API externa se consulta como mucho una vez por minuto.
    return Response.json(cuerpo, {
      headers: { "Cache-Control": "public, s-maxage=60, stale-while-revalidate=120" },
    });
  } catch (error) {
    // Los errores de la API ya vienen sin la URL; cualquier otro se loguea y se responde genérico.
    if (!(error instanceof ErrorApiTransporte)) console.error("en-vivo:", error);
    const mensaje = error instanceof ErrorApiTransporte ? error.message : "Error inesperado al procesar los datos";
    return Response.json({ error: mensaje }, { status: 502, headers: { "Cache-Control": "no-store" } });
  }
}
