// Consulta la API real una vez y resume la forma de la respuesta, sin mostrar credenciales.
// Uso: npm run verificar-api  (lee .env.local)

const { TRANSPORTE_CLIENT_ID: id, TRANSPORTE_CLIENT_SECRET: secret } = process.env;
if (!id || !secret) {
  console.error("Faltan TRANSPORTE_CLIENT_ID y TRANSPORTE_CLIENT_SECRET en .env.local");
  process.exit(1);
}

const url = new URL("https://apitransporte.buenosaires.gob.ar/colectivos/vehiclePositions");
url.search = new URLSearchParams({ client_id: id, client_secret: secret, json: "1" }).toString();

let respuesta;
try {
  respuesta = await fetch(url, { signal: AbortSignal.timeout(30_000) });
} catch (error) {
  console.error("No se pudo consultar la API:", error.name); // sin la URL
  process.exit(1);
}
console.log("HTTP", respuesta.status, respuesta.headers.get("content-type"));
const texto = await respuesta.text();
console.log("Tamaño:", (texto.length / 1e6).toFixed(2), "MB");
const datos = JSON.parse(texto);

console.log("Claves de primer nivel:", Object.keys(datos));
const entidades = datos._entity ?? [];
console.log("_header:", JSON.stringify(datos._header));
console.log("Entidades en _entity:", entidades.length);

// Estructura de una entidad, con los tipos en lugar de los valores.
const forma = (o) =>
  o && typeof o === "object" ? Object.fromEntries(Object.entries(o).map(([k, v]) => [k, forma(v)])) : typeof o;
console.log("Forma de una entidad:", JSON.stringify(forma(entidades[0]), null, 1));

const headerTs = Number(datos._header?._timestamp);
const vehiculos = entidades.map((e) => e._vehicle);
const kmh = vehiculos.map((v) => v?._position?._speed * 3.6).filter(Number.isFinite).sort((a, b) => a - b);
const pct = (p) => kmh[Math.floor((kmh.length - 1) * p)]?.toFixed(1);
console.log("Sin _trip:", vehiculos.filter((v) => !v?._trip).length);
console.log("Con velocidad 0:", kmh.filter((x) => x === 0).length);
console.log(`km/h — p10 ${pct(0.1)} · mediana ${pct(0.5)} · p90 ${pct(0.9)} · p99 ${pct(0.99)} · máx ${pct(1)}`);
console.log("Más de 5 min de diferencia con el header:", vehiculos.filter((v) => Math.abs(headerTs - v?._timestamp) > 300).length);
const ids = vehiculos.map((v) => v?._vehicle?._id);
console.log("_vehicle._id repetidos:", ids.length - new Set(ids).size);
const trips = vehiculos.map((v) => v?._trip?._trip_id).filter(Boolean);
console.log("_trip_id repetidos:", trips.length - new Set(trips).size);
