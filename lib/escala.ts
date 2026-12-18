import type { ExpressionSpecification } from "maplibre-gl";

/**
 * Escala de color por velocidad tipo mapa de calor: YlOrRd de ColorBrewer, apta para daltonismo
 * porque la luminosidad crece de forma pareja (también se lee en escala de grises).
 * Bordó = lento, amarillo = rápido. Se omite el amarillo más pálido porque no contrasta con el mapa base.
 * La usan el mapa y la leyenda, así que es la única fuente de verdad.
 */
const COLORES = ["#800026", "#bd0026", "#e31a1c", "#fc4e2a", "#fd8d3c", "#feb24c", "#fed976"];
type Escala = [valor: number, color: string][];
const conColores = (valores: number[]): Escala => valores.map((v, i) => [v, COLORES[i]!]);

/** Velocidad en km/h: el último valor vale para "30 o más". */
export const ESCALA_KMH = conColores([0, 5, 10, 15, 20, 25, 30]);

/** Comparación con la madrugada: % de la velocidad de 0 a 5 h (100 = igual de rápido). */
export const ESCALA_RELATIVA = conColores([40, 50, 60, 70, 80, 90, 100]);

/** Opacidad de los hexágonos; la leyenda usa la misma para que los colores coincidan. */
export const OPACIDAD_ZONAS = 0.75;

/** Expresión de MapLibre que interpola el color según una propiedad de cada hexágono. */
export const colorSegun = (propiedad: "promedio" | "relativo", escala: Escala): ExpressionSpecification => [
  "interpolate",
  ["linear"],
  ["get", propiedad],
  ...escala.flat(),
];
