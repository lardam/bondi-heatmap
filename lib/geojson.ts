import { cellToBoundary } from "h3-js";
import { promedio } from "./agrupar";
import type { Zona, ZonasGeoJSON } from "./tipos";

/** Convierte las zonas en polígonos GeoJSON. Se hace en el servidor para no mandar h3-js al navegador. */
export function zonasAGeoJSON(zonas: Zona[]): ZonasGeoJSON {
  return {
    type: "FeatureCollection",
    features: zonas.map((z) => {
      return {
        type: "Feature",
        geometry: { type: "Polygon", coordinates: [contornoHex(z.hex)] },
        properties: { hex: z.hex, promedio: Math.round(promedio(z) * 10) / 10, n: z.n },
      };
    }),
  };
}

/** Borde del hexágono en orden [lng, lat], con el anillo cerrado como pide GeoJSON. */
export const contornoHex = (hex: string) => cellToBoundary(hex, true) as [number, number][];
