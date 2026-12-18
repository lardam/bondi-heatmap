// Crea las tablas de db/schema.sql en la base de DATABASE_URL.
// Uso: npm run db:schema  (lee .env.local). Si las tablas ya existen, Postgres avisa y no toca nada.
import { readFileSync } from "node:fs";
import { neon } from "@neondatabase/serverless";

const sql = neon(process.env.DATABASE_URL);
const sentencias = readFileSync(new URL("../db/schema.sql", import.meta.url), "utf8")
  .replace(/--.*$/gm, "")
  .split(";")
  .map((s) => s.trim())
  .filter(Boolean);

// El driver HTTP acepta una sentencia por consulta; transaction() las agrupa de forma atómica.
await sql.transaction(sentencias.map((s) => sql.query(s)));
console.log(`Listo: ${sentencias.length} sentencias aplicadas.`);
