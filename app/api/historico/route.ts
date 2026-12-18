import { leerHistorico } from "@/lib/db";
import { contornoHex } from "@/lib/geojson";
import { redirigirSiNoCanonica } from "@/lib/http";
import { barriosPorHora } from "@/lib/ranking";
import { armarHistorico, esTipoDia, type RespuestaHistorico } from "@/lib/historico";

const sinCache = { "Cache-Control": "no-store" };

/** GET /api/historico?dia=habil|finde — promedios por hexágono y hora. */
export async function GET(request: Request) {
  const dia = new URL(request.url).searchParams.get("dia");
  if (!esTipoDia(dia)) {
    return Response.json({ error: 'El parámetro "dia" tiene que ser "habil" o "finde"' }, { status: 400, headers: sinCache });
  }
  const redireccion = redirigirSiNoCanonica(request, `?dia=${dia}`);
  if (redireccion) return redireccion;
  if (!process.env.DATABASE_URL) {
    return Response.json({ error: "El modo histórico necesita una base de datos configurada" }, { status: 503, headers: sinCache });
  }

  try {
    const filas = await leerHistorico(dia);
    const cuerpo: RespuestaHistorico = { dia, zonas: armarHistorico(filas, contornoHex), barrios: barriosPorHora(filas) };
    // Una hora en la CDN: los datos cambian cada 15 minutos y así la base no se despierta en cada visita.
    return Response.json(cuerpo, { headers: { "Cache-Control": "public, s-maxage=3600" } });
  } catch (error) {
    console.error("historico:", error instanceof Error ? error.message : error);
    return Response.json({ error: "No se pudo leer el histórico" }, { status: 502, headers: sinCache });
  }
}
