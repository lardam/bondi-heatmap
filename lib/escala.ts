import type { ExpressionSpecification } from "maplibre-gl";

/**
 * Escala de color por velocidad tipo mapa de calor: YlOrRd de ColorBrewer, apta para daltonismo
 * porque la luminosidad crece de forma pareja (también se lee en escala de grises).
 * Bordó = lento, amarillo = rápido. Se omite el amarillo más pálido porque no contrasta con el mapa base.
 * La usan el mapa y la leyenda, así que es la única fuente de verdad.
 */
export const ESCALA_KMH: [kmh: number, color: string][] = [
  [0, "#800026"],
  [5, "#bd0026"],
  [10, "#e31a1c"],
  [15, "#fc4e2a"],
  [20, "#fd8d3c"],
  [25, "#feb24c"],
  [30, "#fed976"], // 30 km/h o más
];

/** Opacidad de los hexágonos; la leyenda usa la misma para que los colores coincidan. */
export const OPACIDAD_ZONAS = 0.75;

export const colorPorPromedio: ExpressionSpecification = [
  "interpolate",
  ["linear"],
  ["get", "promedio"],
  ...ESCALA_KMH.flat(),
];
