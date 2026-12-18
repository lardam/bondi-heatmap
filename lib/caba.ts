// Límite oficial de la Ciudad (dataset "Perímetro" de Buenos Aires Data, en WGS84).
import perimetro from "../data/caba-perimetro.json";

type Punto = [lng: number, lat: number];
export type Poligono = Punto[][]; // primer anillo: borde exterior; el resto, huecos

const poligonos = perimetro.features.flatMap(
  (f) => f.geometry.coordinates as unknown as Poligono[],
);

// El bounding box se calcula del polígono para descartar rápido lo que queda lejos.
const puntos = poligonos.flat(2);
export const bbox = {
  oeste: Math.min(...puntos.map((p) => p[0])),
  este: Math.max(...puntos.map((p) => p[0])),
  sur: Math.min(...puntos.map((p) => p[1])),
  norte: Math.max(...puntos.map((p) => p[1])),
};

// ponytail: ~1 s para ~10.000 puntos contra 13.000 vértices; si molesta, simplificar el polígono.
export function estaEnCaba(lat: number, lng: number): boolean {
  if (lng < bbox.oeste || lng > bbox.este || lat < bbox.sur || lat > bbox.norte) return false;
  return poligonos.some((poligono) => dentroDelPoligono(lng, lat, poligono));
}

// Ray casting par-impar: se cuenta cuántos bordes cruza una semirrecta hacia la derecha.
// Recorriendo todos los anillos juntos, los huecos se restan solos.
export function dentroDelPoligono(x: number, y: number, anillos: Poligono): boolean {
  let dentro = false;
  for (const anillo of anillos) {
    for (let i = 0, j = anillo.length - 1; i < anillo.length; j = i++) {
      const [xi, yi] = anillo[i]!;
      const [xj, yj] = anillo[j]!;
      if (yi > y !== yj > y && x < ((xj - xi) * (y - yi)) / (yj - yi) + xi) dentro = !dentro;
    }
  }
  return dentro;
}
