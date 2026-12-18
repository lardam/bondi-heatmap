import { ZONA_HORARIA } from "./config";
import type { TipoDia } from "./historico";

const formato = new Intl.DateTimeFormat("en-CA", {
  timeZone: ZONA_HORARIA,
  year: "numeric",
  month: "2-digit",
  day: "2-digit",
  hour: "2-digit",
  hourCycle: "h23",
  weekday: "short",
});

/** Fecha (AAAA-MM-DD) y hora (0-23) en Buenos Aires para un timestamp Unix en segundos. */
export function fechaHoraBuenosAires(unixSegundos: number): { fecha: string; hora: number } {
  const partes = partesBuenosAires(new Date(unixSegundos * 1000));
  return { fecha: `${partes.year}-${partes.month}-${partes.day}`, hora: Number(partes.hour) };
}

/** Tipo de día y hora actuales en Buenos Aires, para arrancar el histórico en "ahora". */
export function ahoraEnBuenosAires(fecha = new Date()): { dia: TipoDia; hora: number } {
  const partes = partesBuenosAires(fecha);
  return { dia: partes.weekday === "Sat" || partes.weekday === "Sun" ? "finde" : "habil", hora: Number(partes.hour) };
}

const partesBuenosAires = (fecha: Date) =>
  Object.fromEntries(formato.formatToParts(fecha).map((p) => [p.type, p.value]));
