import { ZONA_HORARIA } from "./config";

const formato = new Intl.DateTimeFormat("en-CA", {
  timeZone: ZONA_HORARIA,
  year: "numeric",
  month: "2-digit",
  day: "2-digit",
  hour: "2-digit",
  hourCycle: "h23",
});

/** Fecha (AAAA-MM-DD) y hora (0-23) en Buenos Aires para un timestamp Unix en segundos. */
export function fechaHoraBuenosAires(unixSegundos: number): { fecha: string; hora: number } {
  const partes = Object.fromEntries(
    formato.formatToParts(new Date(unixSegundos * 1000)).map((p) => [p.type, p.value]),
  );
  return { fecha: `${partes.year}-${partes.month}-${partes.day}`, hora: Number(partes.hour) };
}
