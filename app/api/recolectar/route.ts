import { agrupar } from "@/lib/agrupar";
import { ErrorApiTransporte, obtenerFeed } from "@/lib/api-transporte";
import { autorizado } from "@/lib/auth";
import { guardarMuestra, registrarIntentos } from "@/lib/db";
import { conReintentos } from "@/lib/reintentos";

// Lugar para dos o tres intentos contra una API que a veces tarda más de 40 s.
export const maxDuration = 120;

const REINTENTOS = {
  presupuestoMs: 100_000, // deja unos 20 s para agrupar y guardar
  timeoutMaxMs: 40_000, // las respuestas buenas medidas tardan entre 7 y 35 s
  timeoutMinMs: 10_000,
  pausaMs: 2_000,
};

const sinCache = { "Cache-Control": "no-store" };

/** La llama Vercel Cron cada 15 minutos con `Authorization: Bearer ${CRON_SECRET}`. */
export async function GET(request: Request) {
  if (!autorizado(request.headers.get("authorization"), process.env.CRON_SECRET)) {
    return Response.json({ error: "No autorizado" }, { status: 401, headers: sinCache });
  }

  const ejecucion = new Date();
  const { resultado, intentos, ultimoError } = await conReintentos((t) => obtenerFeed(t), REINTENTOS);
  for (const i of intentos.filter((i) => !i.ok)) {
    console.warn(`recolectar: intento ${i.numero} falló (${i.motivo}, ${i.latenciaMs} ms)`);
  }

  try {
    if (!resultado) {
      await registrarIntentos(ejecucion, intentos);
      const mensaje = ultimoError instanceof ErrorApiTransporte ? ultimoError.message : "Error al consultar la API";
      return Response.json({ error: mensaje, intentos }, { status: 502, headers: sinCache });
    }
    // Los datos de ejemplo nunca se guardan en la base.
    if (resultado.origen !== "api") {
      return Response.json({ error: "Faltan las credenciales de la API de transporte" }, { status: 503, headers: sinCache });
    }

    const { feedTs, zonas, descartados } = agrupar(resultado.feed);
    const [guardado] = await Promise.all([guardarMuestra(feedTs, zonas), registrarIntentos(ejecucion, intentos)]);
    return Response.json({ feedTs, ...guardado, descartados, intentos }, { headers: sinCache });
  } catch (error) {
    console.error("recolectar:", error instanceof Error ? error.message : error);
    return Response.json({ error: "Error al guardar en la base" }, { status: 502, headers: sinCache });
  }
}
