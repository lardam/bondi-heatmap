// Barrios oficiales (dataset "Barrios" de Buenos Aires Data, en WGS84).
import { cellToLatLng } from "h3-js";
import datos from "../data/barrios.json";
import { dentroDelPoligono, type Poligono } from "./caba";

// El dataset trae los nombres sin tildes; se corrigen solo para mostrarlos.
const NOMBRES: Record<string, string> = {
  Agronomia: "Agronomía",
  Constitucion: "Constitución",
  "San Cristobal": "San Cristóbal",
  "San Nicolas": "San Nicolás",
  "Velez Sarsfield": "Vélez Sarsfield",
  "Villa Del Parque": "Villa del Parque",
  "Villa Gral. Mitre": "Villa General Mitre",
  "Villa Ortuzar": "Villa Ortúzar",
  "Villa Pueyrredon": "Villa Pueyrredón",
};

const barrios = datos.features.map((f) => ({
  nombre: NOMBRES[f.properties.nombre] ?? f.properties.nombre,
  poligono: f.geometry.coordinates as unknown as Poligono,
}));

export function barrioDe(lat: number, lng: number): string | null {
  return barrios.find((b) => dentroDelPoligono(lng, lat, b.poligono))?.nombre ?? null;
}

// Un hexágono se asigna entero al barrio que contiene su centro. Se memoriza: los hexágonos se repiten.
const porHex = new Map<string, string | null>();
export function barrioDeHex(hex: string): string | null {
  if (!porHex.has(hex)) {
    const [lat, lng] = cellToLatLng(hex);
    porHex.set(hex, barrioDe(lat, lng));
  }
  return porHex.get(hex)!;
}
