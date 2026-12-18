import type { FeatureCollection, Polygon } from "geojson";

// Forma del feed `vehiclePositions` de la API de transporte de la Ciudad.
// Es GTFS-Realtime serializado a JSON: todos los campos llevan `_` adelante.
// Forma confirmada con una respuesta real el 18/12/2026 (`npm run verificar-api`): ~14.000
// entidades, 8,6 MB. Solo tipamos lo que usamos; `_bearing` y `_occupancy_status` vienen siempre en 0.
// `_speed` llega en m/s, pero sale de km/h enteros: `_speed * 3.6` da números redondos.

export interface FeedVehiculos {
  _header: { _timestamp: number };
  _entity: EntidadVehiculo[];
}

export interface EntidadVehiculo {
  _id: string;
  _vehicle: {
    _position: { _latitude: number; _longitude: number; _speed: number }; // _speed en m/s
    _timestamp: number; // segundos Unix
    _trip: { _route_id: string; _trip_id: string; _direction_id: number } | null;
    _vehicle: { _id: string; _label: string }; // `_id` identifica al colectivo
  };
}

/** Acumulado de un hexágono H3: el promedio es `suma / n`. */
export interface Zona {
  hex: string;
  suma: number; // km/h
  n: number;
}

/** "ejemplo" = no hay credenciales y se usa el fixture del repo (modo demo). */
export type OrigenDatos = "api" | "ejemplo";

/** Propiedades de cada hexágono que recibe el mapa. */
export interface PropiedadesZona {
  hex: string;
  promedio: number; // km/h, redondeado a un decimal
  n: number;
  relativo?: number; // solo en el histórico comparado: % de la velocidad de 0 a 5 h
}

export type ZonasGeoJSON = FeatureCollection<Polygon, PropiedadesZona>;

/** Cuerpo de `GET /api/en-vivo`. */
export interface RespuestaEnVivo {
  origen: OrigenDatos;
  feedTs: number;
  zonas: ZonasGeoJSON;
  barrios: Puesto[]; // los 5 barrios más lentos
  lineas: Puesto[]; // las 5 líneas más lentas
  coberturaLineas: number; // fracción de colectivos cuya línea se conoce, de 0 a 1
}

/** Un barrio o una línea en un ranking de velocidad. */
export interface Puesto {
  nombre: string;
  promedio: number; // km/h
  n: number; // mediciones
}
