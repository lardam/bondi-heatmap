import { connection } from "next/server";
import { agrupar, conMinimo } from "@/lib/agrupar";
import { ErrorApiTransporte, obtenerFeed } from "@/lib/api-transporte";
import { N_MINIMO_EN_VIVO } from "@/lib/config";
import { zonasAGeoJSON } from "@/lib/geojson";
import { redirigirSiNoCanonica } from "@/lib/http";
import type { RespuestaEnVivo } from "@/lib/tipos";

// La API de transporte puede tardar más de 20 s.
export const maxDuration = 60;

export async function GET(request: Request) {
  await connection(); // siempre en el momento del pedido, nunca en el build
  const redireccion = redirigirSiNoCanonica(request, "");
  if (redireccion) return redireccion;

  try {
    const { feed, origen } = await obtenerFeed();
    const { feedTs, zonas } = agrupar(feed);
    const cuerpo: RespuestaEnVivo = { origen, feedTs, zonas: zonasAGeoJSON(conMinimo(zonas, N_MINIMO_EN_VIVO)) };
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
