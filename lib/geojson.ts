import { cellToBoundary } from "h3-js";
import { promedio } from "./agrupar";
import type { Zona, ZonasGeoJSON } from "./tipos";

/** Convierte las zonas en polígonos GeoJSON. Se hace en el servidor para no mandar h3-js al navegador. */
export function zonasAGeoJSON(zonas: Zona[]): ZonasGeoJSON {
  return {
    type: "FeatureCollection",
    features: zonas.map((z) => {
      const borde = cellToBoundary(z.hex, true); // true = orden [lng, lat], anillo cerrado
      return {
        type: "Feature",
        geometry: { type: "Polygon", coordinates: [borde] },
        properties: { hex: z.hex, promedio: Math.round(promedio(z) * 10) / 10, n: z.n },
      };
    }),
  };
}
