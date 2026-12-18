import feedEjemplo from "./fixture/feed-ejemplo.json";
import type { FeedVehiculos, OrigenDatos } from "./tipos";

const URL_API = "https://apitransporte.buenosaires.gob.ar/colectivos/vehiclePositions";
// Medido: la API suele tardar entre 10 y 15 s, y a veces bastante más.
const TIMEOUT_MS = 45_000;

export type MotivoFalla = "timeout" | "red" | "http" | "formato";

export class ErrorApiTransporte extends Error {
  constructor(
    readonly motivo: MotivoFalla,
    mensaje: string,
  ) {
    super(mensaje);
  }
}

export async function obtenerFeed(timeoutMs = TIMEOUT_MS): Promise<{ feed: FeedVehiculos; origen: OrigenDatos }> {
  const clientId = process.env.TRANSPORTE_CLIENT_ID;
  const clientSecret = process.env.TRANSPORTE_CLIENT_SECRET;
  if (!clientId || !clientSecret) return { feed: feedEjemplo as FeedVehiculos, origen: "ejemplo" };

  const url = new URL(URL_API);
  url.search = new URLSearchParams({ client_id: clientId, client_secret: clientSecret, json: "1" }).toString();

  // La URL lleva las credenciales: nunca se loguea ni se incluye en los errores.
  let datos: unknown;
  try {
    // Sin caché de fetch: la respuesta pesa varios MB y supera el límite de 2 MB.
    // El timeout cubre también la descarga del cuerpo, no solo la espera de los headers.
    const respuesta = await fetch(url, { cache: "no-store", signal: AbortSignal.timeout(timeoutMs) });
    if (!respuesta.ok) throw new ErrorApiTransporte("http", `La API de transporte respondió ${respuesta.status}`);
    datos = await respuesta.json();
  } catch (error) {
    if (error instanceof ErrorApiTransporte) throw error;
    if (error instanceof Error && error.name === "TimeoutError")
      throw new ErrorApiTransporte("timeout", "No se pudo consultar la API de transporte (tiempo agotado)");
    if (error instanceof SyntaxError)
      throw new ErrorApiTransporte("formato", "La API de transporte devolvió un JSON inválido");
    throw new ErrorApiTransporte("red", "No se pudo consultar la API de transporte (error de red)");
  }
  if (!esFeed(datos)) throw new ErrorApiTransporte("formato", "La API de transporte devolvió un formato inesperado");
  return { feed: datos, origen: "api" };
}

function esFeed(datos: unknown): datos is FeedVehiculos {
  const d = datos as Partial<FeedVehiculos> | null;
  return Number.isFinite(d?._header?._timestamp) && Array.isArray(d?._entity);
}
