import { latLngToCell } from "h3-js";
import { estaEnCaba } from "./caba";
import { ANTIGUEDAD_MAXIMA_S, RESOLUCION_H3 } from "./config";
import type { EntidadVehiculo, FeedVehiculos, Zona } from "./tipos";

export const msAKmh = (ms: number) => ms * 3.6;

export const promedio = (zona: Zona) => zona.suma / zona.n;

export const conMinimo = (zonas: Zona[], nMinimo: number) => zonas.filter((z) => z.n >= nMinimo);

export interface ResultadoAgrupado {
  feedTs: number;
  zonas: Zona[];
  porRecorrido: Map<string, { suma: number; n: number }>; // por _route_id, con los mismos filtros que las zonas
  descartados: {
    datosInvalidos: number;
    sinViaje: number;
    posicionVieja: number;
    fueraDeCaba: number;
    duplicados: number;
  };
}

/**
 * Agrupa las velocidades del feed por hexágono H3.
 * Descarta vehículos sin viaje, con posición vieja o fuera de CABA.
 * Las velocidades en 0 se conservan: un colectivo parado también es parte de la medición.
 */
export function agrupar(feed: FeedVehiculos): ResultadoAgrupado {
  const feedTs = feed._header._timestamp;
  const descartados = { datosInvalidos: 0, sinViaje: 0, posicionVieja: 0, fueraDeCaba: 0, duplicados: 0 };
  // Un mismo colectivo puede aparecer más de una vez: nos quedamos con su posición más reciente.
  const porVehiculo = new Map<string, { ts: number; hex: string; ruta: string; kmh: number }>();

  for (const entidad of feed._entity) {
    if (!tieneDatosValidos(entidad)) {
      descartados.datosInvalidos++;
      continue;
    }
    const v = entidad._vehicle;
    if (!v._trip) {
      descartados.sinViaje++;
      continue;
    }
    if (Math.abs(feedTs - v._timestamp) > ANTIGUEDAD_MAXIMA_S) {
      descartados.posicionVieja++;
      continue;
    }
    const { _latitude: lat, _longitude: lng, _speed } = v._position;
    if (!estaEnCaba(lat, lng)) {
      descartados.fueraDeCaba++;
      continue;
    }
    const id = v._vehicle._id;
    const previo = porVehiculo.get(id);
    if (previo) descartados.duplicados++;
    if (!previo || v._timestamp > previo.ts) {
      porVehiculo.set(id, {
        ts: v._timestamp,
        hex: latLngToCell(lat, lng, RESOLUCION_H3),
        ruta: v._trip._route_id,
        kmh: msAKmh(_speed),
      });
    }
  }

  const zonas = new Map<string, Zona>();
  const porRecorrido = new Map<string, { suma: number; n: number }>();
  for (const { hex, ruta, kmh } of porVehiculo.values()) {
    const zona = zonas.get(hex) ?? { hex, suma: 0, n: 0 };
    zona.suma += kmh;
    zona.n++;
    zonas.set(hex, zona);
    const recorrido = porRecorrido.get(ruta) ?? { suma: 0, n: 0 };
    recorrido.suma += kmh;
    recorrido.n++;
    porRecorrido.set(ruta, recorrido);
  }

  return { feedTs, zonas: [...zonas.values()], porRecorrido, descartados };
}

// El feed viene de afuera: chequeamos en tiempo de ejecución lo que el tipo solo promete.
function tieneDatosValidos(e: EntidadVehiculo): boolean {
  const v = e?._vehicle;
  const p = v?._position;
  return (
    Number.isFinite(p?._latitude) &&
    Number.isFinite(p?._longitude) &&
    Number.isFinite(p?._speed) &&
    p._speed >= 0 &&
    Number.isFinite(v._timestamp) &&
    typeof v._vehicle?._id === "string"
  );
}
