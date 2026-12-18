import { agrupar } from "@/lib/agrupar";
import { ErrorApiTransporte, obtenerFeed } from "@/lib/api-transporte";
import { autorizado } from "@/lib/auth";
import { guardarMuestra } from "@/lib/db";

// La API de transporte puede tardar más de 20 s.
export const maxDuration = 60;

const sinCache = { "Cache-Control": "no-store" };

/** La llama Vercel Cron cada 15 minutos con `Authorization: Bearer ${CRON_SECRET}`. */
export async function GET(request: Request) {
  if (!autorizado(request.headers.get("authorization"), process.env.CRON_SECRET)) {
    return Response.json({ error: "No autorizado" }, { status: 401, headers: sinCache });
  }

  try {
    const { feed, origen } = await obtenerFeed();
    // Los datos de ejemplo nunca se guardan en la base.
    if (origen !== "api") {
      return Response.json({ error: "Faltan las credenciales de la API de transporte" }, { status: 503, headers: sinCache });
    }
    const { feedTs, zonas, descartados } = agrupar(feed);
    const guardado = await guardarMuestra(feedTs, zonas);
    return Response.json({ feedTs, ...guardado, descartados }, { headers: sinCache });
  } catch (error) {
    if (!(error instanceof ErrorApiTransporte)) console.error("recolectar:", error);
    const mensaje = error instanceof ErrorApiTransporte ? error.message : "Error al recolectar";
    return Response.json({ error: mensaje }, { status: 502, headers: sinCache });
  }
}
