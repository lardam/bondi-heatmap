import feedEjemplo from "./fixture/feed-ejemplo.json";
import type { FeedVehiculos } from "./tipos";

const URL_API = "https://apitransporte.buenosaires.gob.ar/colectivos/vehiclePositions";
// Medido: la API suele tardar entre 10 y 15 s, y a veces bastante más.
const TIMEOUT_MS = 45_000;

/** "ejemplo" = no hay credenciales y se usa el fixture del repo (modo demo). */
export type OrigenDatos = "api" | "ejemplo";

export class ErrorApiTransporte extends Error {}

export async function obtenerFeed(): Promise<{ feed: FeedVehiculos; origen: OrigenDatos }> {
  const clientId = process.env.TRANSPORTE_CLIENT_ID;
  const clientSecret = process.env.TRANSPORTE_CLIENT_SECRET;
  if (!clientId || !clientSecret) return { feed: feedEjemplo as FeedVehiculos, origen: "ejemplo" };

  const url = new URL(URL_API);
  url.search = new URLSearchParams({ client_id: clientId, client_secret: clientSecret, json: "1" }).toString();

  // La URL lleva las credenciales: nunca se loguea ni se incluye en los errores.
  let respuesta: Response;
  try {
    // Sin caché de fetch: la respuesta pesa varios MB y supera el límite de 2 MB.
    respuesta = await fetch(url, { cache: "no-store", signal: AbortSignal.timeout(TIMEOUT_MS) });
  } catch (error) {
    const motivo = error instanceof Error && error.name === "TimeoutError" ? "tiempo agotado" : "error de red";
    throw new ErrorApiTransporte(`No se pudo consultar la API de transporte (${motivo})`);
  }
  if (!respuesta.ok) throw new ErrorApiTransporte(`La API de transporte respondió ${respuesta.status}`);

  const datos: unknown = await respuesta.json().catch(() => null);
  if (!esFeed(datos)) throw new ErrorApiTransporte("La API de transporte devolvió un formato inesperado");
  return { feed: datos, origen: "api" };
}

function esFeed(datos: unknown): datos is FeedVehiculos {
  const d = datos as Partial<FeedVehiculos> | null;
  return Number.isFinite(d?._header?._timestamp) && Array.isArray(d?._entity);
}
