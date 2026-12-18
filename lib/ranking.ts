import { barrioDeHex } from "./barrios";
import { N_MINIMO_RANKING_HISTORICO } from "./config";
import type { FilaHistorica } from "./historico";
import type { Puesto } from "./tipos";

export interface Acumulado {
  suma: number;
  n: number;
}

/** Suma `suma` y `n` por clave. Lo que no tiene clave (null) queda afuera. */
export function sumarPor<T extends Acumulado>(items: Iterable<T>, clave: (item: T) => string | null) {
  const grupos = new Map<string, Acumulado>();
  for (const item of items) {
    const k = clave(item);
    if (k === null) continue;
    const g = grupos.get(k) ?? { suma: 0, n: 0 };
    g.suma += item.suma;
    g.n += item.n;
    grupos.set(k, g);
  }
  return grupos;
}

/** Los `cantidad` grupos con menor promedio (suma / n) entre los que llegan a `nMinimo` mediciones. */
export function masLentos(grupos: Map<string, Acumulado>, nMinimo: number, cantidad = 5): Puesto[] {
  return [...grupos]
    .filter(([, g]) => g.n >= nMinimo)
    .map(([nombre, g]) => ({ nombre, promedio: Math.round((g.suma / g.n) * 10) / 10, n: g.n }))
    .sort((a, b) => a.promedio - b.promedio || b.n - a.n)
    .slice(0, cantidad);
}

/** Ranking de barrios para cada una de las 24 horas del histórico. */
export function barriosPorHora(filas: FilaHistorica[]): Puesto[][] {
  return Array.from({ length: 24 }, (_, hora) =>
    masLentos(
      sumarPor(
        filas.filter((f) => f.hora === hora),
        (f) => barrioDeHex(f.hex),
      ),
      N_MINIMO_RANKING_HISTORICO,
    ),
  );
}
