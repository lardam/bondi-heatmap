import { latLngToCell } from "h3-js";
import { describe, expect, it } from "vitest";
import { agrupar, conMinimo, msAKmh, promedio } from "./agrupar";
import { bbox, estaEnCaba } from "./caba";
import { BBOX_CABA } from "./config";
import { ahoraEnBuenosAires, fechaHoraBuenosAires } from "./fecha";
import feedEjemplo from "./fixture/feed-ejemplo.json";
import { zonasAGeoJSON } from "./geojson";
import type { EntidadVehiculo, FeedVehiculos } from "./tipos";

const TS = 1797600260;
const OBELISCO = { lat: -34.6037, lng: -58.3816 };

let siguienteId = 0;
function vehiculo(cambios: {
  lat?: number;
  lng?: number;
  speed?: number;
  edad?: number;
  sinViaje?: boolean;
  id?: string;
}): EntidadVehiculo {
  const id = cambios.id ?? String(++siguienteId);
  return {
    _id: id,
    _vehicle: {
      _position: {
        _latitude: cambios.lat ?? OBELISCO.lat,
        _longitude: cambios.lng ?? OBELISCO.lng,
        _speed: cambios.speed ?? 5,
      },
      _timestamp: TS - (cambios.edad ?? 0),
      _trip: cambios.sinViaje ? null : { _route_id: "1", _trip_id: "1-1", _direction_id: 0 },
      _vehicle: { _id: id, _label: "x" },
    },
  };
}
const feed = (...entidades: EntidadVehiculo[]): FeedVehiculos => ({ _header: { _timestamp: TS }, _entity: entidades });

describe("msAKmh", () => {
  it("convierte m/s a km/h", () => {
    expect(msAKmh(10)).toBe(36);
    expect(msAKmh(3.611111)).toBeCloseTo(13, 3);
  });
});

describe("agrupar", () => {
  it("descarta vehículos sin _trip", () => {
    const r = agrupar(feed(vehiculo({ sinViaje: true }), vehiculo({})));
    expect(r.descartados.sinViaje).toBe(1);
    expect(r.zonas[0]?.n).toBe(1);
  });

  it("descarta posiciones de más de 5 minutos respecto del encabezado", () => {
    const r = agrupar(feed(vehiculo({ edad: 300 }), vehiculo({ edad: 301 }), vehiculo({ edad: -301 })));
    expect(r.descartados.posicionVieja).toBe(2);
    expect(r.zonas[0]?.n).toBe(1);
  });

  it("descarta puntos fuera de CABA, tanto fuera del bbox como dentro del bbox pero fuera del polígono", () => {
    const lanus = vehiculo({ lat: -34.7, lng: -58.39 });
    const rio = vehiculo({ lat: -34.53, lng: -58.34 });
    const r = agrupar(feed(lanus, rio, vehiculo({})));
    expect(r.descartados.fueraDeCaba).toBe(2);
    expect(r.zonas).toHaveLength(1);
  });

  it("conserva las velocidades en 0 y promedia suma / n", () => {
    const r = agrupar(feed(vehiculo({ speed: 0 }), vehiculo({ speed: 10 })));
    const zona = r.zonas[0]!;
    expect(zona.hex).toBe(latLngToCell(OBELISCO.lat, OBELISCO.lng, 8));
    expect(zona.n).toBe(2);
    expect(zona.suma).toBe(36);
    expect(promedio(zona)).toBe(18);
  });

  it("identifica al colectivo por _vehicle._id y usa su posición más reciente", () => {
    const r = agrupar(feed(vehiculo({ id: "A", speed: 1, edad: 60 }), vehiculo({ id: "A", speed: 10, edad: 0 })));
    expect(r.descartados.duplicados).toBe(1);
    expect(r.zonas[0]).toMatchObject({ n: 1, suma: 36 });
  });

  it("descarta entidades con datos inválidos", () => {
    const rota = vehiculo({});
    rota._vehicle._position._speed = Number.NaN;
    expect(agrupar(feed(rota)).descartados.datosInvalidos).toBe(1);
  });

  it("procesa el fixture de ejemplo", () => {
    const r = agrupar(feedEjemplo as FeedVehiculos);
    expect(r.descartados).toMatchObject({ sinViaje: 1, posicionVieja: 1, fueraDeCaba: 2 });
    expect(r.zonas.reduce((t, z) => t + z.n, 0)).toBe(19);
    expect(conMinimo(r.zonas, 3).length).toBeGreaterThan(0);
  });
});

describe("estaEnCaba", () => {
  it("reconoce puntos conocidos", () => {
    expect(estaEnCaba(OBELISCO.lat, OBELISCO.lng)).toBe(true);
    expect(estaEnCaba(-34.6158, -58.4333)).toBe(true); // Parque Centenario
    expect(estaEnCaba(-34.66, -58.36)).toBe(false); // Avellaneda, dentro del bbox
  });
});

describe("fechaHoraBuenosAires", () => {
  it("usa la fecha local aunque en UTC ya sea el día siguiente", () => {
    // 2026-01-01 02:30 UTC = 2025-12-31 23:30 en Buenos Aires (UTC-3)
    const ts = Date.UTC(2026, 0, 1, 2, 30) / 1000;
    expect(fechaHoraBuenosAires(ts)).toEqual({ fecha: "2025-12-31", hora: 23 });
  });

  it("devuelve la hora 0 a la medianoche local", () => {
    const ts = Date.UTC(2026, 5, 15, 3, 0) / 1000;
    expect(fechaHoraBuenosAires(ts)).toEqual({ fecha: "2026-06-15", hora: 0 });
  });
});

describe("zonasAGeoJSON", () => {
  it("arma un hexágono cerrado con promedio redondeado", () => {
    const hex = latLngToCell(OBELISCO.lat, OBELISCO.lng, 8);
    const [f] = zonasAGeoJSON([{ hex, suma: 100, n: 3 }]).features;
    const anillo = f!.geometry.coordinates[0]!;
    expect(anillo).toHaveLength(7);
    expect(anillo[0]).toEqual(anillo[6]);
    expect(f!.properties).toEqual({ hex, promedio: 33.3, n: 3 });
  });
});

describe("BBOX_CABA", () => {
  it("contiene el bounding box del polígono oficial", () => {
    const [oeste, sur, este, norte] = BBOX_CABA;
    expect(oeste).toBeLessThanOrEqual(bbox.oeste);
    expect(sur).toBeLessThanOrEqual(bbox.sur);
    expect(este).toBeGreaterThanOrEqual(bbox.este);
    expect(norte).toBeGreaterThanOrEqual(bbox.norte);
    expect(bbox.oeste - oeste).toBeLessThan(0.01);
  });
});

describe("ahoraEnBuenosAires", () => {
  it("usa el día de Buenos Aires para decidir hábil o fin de semana", () => {
    // Sábado 2026-12-19 01:00 UTC = viernes 18 a las 22 h en Buenos Aires
    expect(ahoraEnBuenosAires(new Date(Date.UTC(2026, 11, 19, 1)))).toEqual({ dia: "habil", hora: 22 });
    expect(ahoraEnBuenosAires(new Date(Date.UTC(2026, 11, 20, 15)))).toEqual({ dia: "finde", hora: 12 });
  });
});

describe("agrupar por recorrido", () => {
  it("acumula la velocidad de cada _route_id con los mismos filtros que las zonas", () => {
    const { porRecorrido } = agrupar(feedEjemplo as FeedVehiculos);
    const total = [...porRecorrido.values()].reduce((t, r) => t + r.n, 0);
    expect(total).toBe(19); // los mismos 19 colectivos que quedan en las zonas
  });
});
