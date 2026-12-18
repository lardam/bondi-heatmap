// Suma a data/lineas.json los recorridos (route_id) que están circulando ahora, con su número de línea.
// El feed GTFS-RT solo trae route_id; el nombre sale de /vehiclePositionsSimple, que trae
// una parte de los colectivos. Correrlo varias veces, a distintas horas, completa la tabla.
// Uso: npm run actualizar-lineas  (lee .env.local)
import { readFile, writeFile } from "node:fs/promises";

const ARCHIVO = new URL("../data/lineas.json", import.meta.url);
const { TRANSPORTE_CLIENT_ID: id, TRANSPORTE_CLIENT_SECRET: secret } = process.env;
if (!id || !secret) {
  console.error("Faltan TRANSPORTE_CLIENT_ID y TRANSPORTE_CLIENT_SECRET en .env.local");
  process.exit(1);
}

const url = new URL("https://apitransporte.buenosaires.gob.ar/colectivos/vehiclePositionsSimple");
url.search = new URLSearchParams({ client_id: id, client_secret: secret }).toString();

let vehiculos;
try {
  const respuesta = await fetch(url, { signal: AbortSignal.timeout(150_000) });
  if (!respuesta.ok) throw new Error(`HTTP ${respuesta.status}`);
  vehiculos = await respuesta.json();
} catch (error) {
  console.error("No se pudo consultar la API:", error.name); // sin la URL
  process.exit(1);
}

const lineas = JSON.parse(await readFile(ARCHIVO, "utf8").catch(() => "{}"));
const antes = Object.keys(lineas).length;
let cambiados = 0;
for (const v of vehiculos) {
  // "39D", "93 Sívori" o "55 Rotonda" son ramales: la línea es el número del principio.
  const linea = /^\d+/.exec(v.route_short_name ?? "")?.[0];
  if (!linea || !v.route_id) continue;
  if (lineas[v.route_id] && lineas[v.route_id] !== linea) cambiados++;
  lineas[v.route_id] = linea;
}
const ordenadas = Object.fromEntries(Object.entries(lineas).sort(([a], [b]) => Number(a) - Number(b)));
await writeFile(ARCHIVO, JSON.stringify(ordenadas, null, 1) + "\n");
console.log(`Recorridos: ${antes} → ${Object.keys(ordenadas).length} (${cambiados} cambiaron de línea)`);
