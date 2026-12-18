// Lógica del modo histórico sin dependencias de servidor: la usan la ruta y el navegador.
import { N_MINIMO_HISTORICO } from "./config";
import type { PropiedadesZona, Puesto, ZonasGeoJSON } from "./tipos";

export type TipoDia = "habil" | "finde";
export const esTipoDia = (valor: unknown): valor is TipoDia => valor === "habil" || valor === "finde";

/** Horas de madrugada que sirven de referencia para comparar cada zona consigo misma. */
export const HORAS_BASE = [0, 1, 2, 3, 4, 5];

/** Fila agregada que devuelve la base: totales de un hexágono a una hora. */
export interface FilaHistorica {
  hex: string;
  hora: number;
  suma: number;
  n: number;
}

export interface ZonaHistorica {
  hex: string;
  contorno: [lng: number, lat: number][];
  promedios: (number | null)[]; // 24 valores; null si a esa hora hay menos de N_MINIMO_HISTORICO mediciones
  n: number[]; // 24 valores
  base: number | null; // promedio de 0 a 5 h, si esas horas juntan N_MINIMO_HISTORICO mediciones
}

export interface RespuestaHistorico {
  dia: TipoDia;
  zonas: ZonaHistorica[];
  barrios: Puesto[][]; // los 5 barrios más lentos de cada hora
}

const redondear = (x: number) => Math.round(x * 10) / 10;

/** Agrupa las filas por hexágono. Descarta las zonas que no llegan al mínimo en ninguna hora. */
export function armarHistorico(
  filas: FilaHistorica[],
  contornoDe: (hex: string) => [number, number][],
): ZonaHistorica[] {
  const porHex = new Map<string, { suma: number[]; n: number[] }>();
  for (const f of filas) {
    const acc = porHex.get(f.hex) ?? { suma: Array(24).fill(0), n: Array(24).fill(0) };
    acc.suma[f.hora] += f.suma;
    acc.n[f.hora] += f.n;
    porHex.set(f.hex, acc);
  }

  const zonas: ZonaHistorica[] = [];
  for (const [hex, { suma, n }] of porHex) {
    const promedios = n.map((cant, h) => (cant >= N_MINIMO_HISTORICO ? redondear(suma[h]! / cant) : null));
    if (promedios.every((p) => p === null)) continue;

    const nBase = HORAS_BASE.reduce((t, h) => t + n[h]!, 0);
    const sumaBase = HORAS_BASE.reduce((t, h) => t + suma[h]!, 0);
    const base = nBase >= N_MINIMO_HISTORICO ? redondear(sumaBase / nBase) : null;

    zonas.push({ hex, contorno: contornoDe(hex), promedios, n, base });
  }
  return zonas;
}

/**
 * Arma el GeoJSON de una hora. Con `comparar`, solo entran las zonas con referencia de madrugada
 * y cada una lleva `relativo`: su velocidad como porcentaje de la de 0 a 5 h.
 */
export function geojsonDeHora(zonas: ZonaHistorica[], hora: number, comparar: boolean): ZonasGeoJSON {
  const features: ZonasGeoJSON["features"] = [];
  for (const z of zonas) {
    const promedio = z.promedios[hora];
    if (promedio == null || (comparar && z.base == null)) continue;
    const properties: PropiedadesZona = { hex: z.hex, promedio, n: z.n[hora]! };
    if (comparar && z.base) properties.relativo = Math.round((promedio / z.base) * 100);
    features.push({ type: "Feature", geometry: { type: "Polygon", coordinates: [z.contorno] }, properties });
  }
  return { type: "FeatureCollection", features };
}
