import { ErrorApiTransporte } from "./api-transporte";

export interface Intento {
  numero: number;
  ok: boolean;
  latenciaMs: number;
  motivo: string | null; // null si salió bien
}

export interface OpcionesReintento {
  presupuestoMs: number; // tiempo total disponible para todos los intentos
  timeoutMaxMs: number; // ningún intento espera más que esto
  timeoutMinMs: number; // si queda menos tiempo que esto, no vale la pena otro intento
  pausaMs: number; // espera entre intentos
}

/**
 * Ejecuta `tarea` hasta que salga bien o se agote el presupuesto de tiempo.
 * Cada intento recibe su propio timeout, recortado para no pasarse del presupuesto,
 * y queda registrado con su latencia y el motivo de la falla.
 */
export async function conReintentos<T>(
  tarea: (timeoutMs: number) => Promise<T>,
  opciones: OpcionesReintento,
): Promise<{ resultado: T | null; intentos: Intento[]; ultimoError: unknown }> {
  const fin = Date.now() + opciones.presupuestoMs;
  const intentos: Intento[] = [];
  let ultimoError: unknown = null;

  for (let numero = 1; ; numero++) {
    const timeoutMs = Math.min(opciones.timeoutMaxMs, fin - Date.now());
    if (timeoutMs < opciones.timeoutMinMs) break;

    const inicio = Date.now();
    try {
      const resultado = await tarea(timeoutMs);
      intentos.push({ numero, ok: true, latenciaMs: Date.now() - inicio, motivo: null });
      return { resultado, intentos, ultimoError: null };
    } catch (error) {
      ultimoError = error;
      const motivo = error instanceof ErrorApiTransporte ? error.motivo : "desconocido";
      intentos.push({ numero, ok: false, latenciaMs: Date.now() - inicio, motivo });
      await new Promise((r) => setTimeout(r, opciones.pausaMs));
    }
  }
  return { resultado: null, intentos, ultimoError };
}
