import { describe, expect, it } from "vitest";
import { armarHistorico, esTipoDia, geojsonDeHora, type FilaHistorica } from "./historico";

const contorno = (): [number, number][] => [[0, 0], [1, 0], [1, 1], [0, 0]];
const fila = (hex: string, hora: number, kmh: number, n: number): FilaHistorica => ({ hex, hora, suma: kmh * n, n });

describe("esTipoDia", () => {
  it("acepta solo habil y finde", () => {
    expect(esTipoDia("habil")).toBe(true);
    expect(esTipoDia("finde")).toBe(true);
    expect(esTipoDia("lunes")).toBe(false);
    expect(esTipoDia(null)).toBe(false);
  });
});

describe("armarHistorico", () => {
  it("oculta las horas con n < 20 y las zonas sin ninguna hora válida", () => {
    const zonas = armarHistorico([fila("a", 8, 10, 20), fila("a", 9, 10, 19), fila("b", 8, 10, 19)], contorno);
    expect(zonas.map((z) => z.hex)).toEqual(["a"]);
    expect(zonas[0]!.promedios[8]).toBe(10);
    expect(zonas[0]!.promedios[9]).toBeNull();
    expect(zonas[0]!.n[9]).toBe(19);
  });

  it("promedia como suma / n, no como promedio de promedios", () => {
    // Dos filas de la misma hora (por ejemplo, de dos días distintos): 10 km/h con n=30 y 40 km/h con n=10.
    const [zona] = armarHistorico([fila("a", 8, 10, 30), fila("a", 8, 40, 10)], contorno);
    expect(zona!.promedios[8]).toBe(17.5);
  });

  it("calcula la base de 0 a 5 h solo si esas horas juntan 20 mediciones", () => {
    const conBase = armarHistorico([fila("a", 2, 30, 12), fila("a", 4, 20, 8), fila("a", 8, 10, 25)], contorno);
    expect(conBase[0]!.base).toBe(26);
    const sinBase = armarHistorico([fila("a", 2, 30, 12), fila("a", 8, 10, 25)], contorno);
    expect(sinBase[0]!.base).toBeNull();
  });
});

describe("geojsonDeHora", () => {
  const zonas = armarHistorico([fila("a", 3, 30, 25), fila("a", 8, 15, 25), fila("b", 8, 12, 25)], contorno);

  it("incluye solo las zonas con dato a esa hora", () => {
    expect(geojsonDeHora(zonas, 8, false).features.map((f) => f.properties.hex)).toEqual(["a", "b"]);
    expect(geojsonDeHora(zonas, 3, false).features.map((f) => f.properties.hex)).toEqual(["a"]);
  });

  it("al comparar, deja solo zonas con base y calcula el porcentaje", () => {
    const { features } = geojsonDeHora(zonas, 8, true);
    expect(features).toHaveLength(1);
    expect(features[0]!.properties).toEqual({ hex: "a", promedio: 15, n: 25, relativo: 50 });
  });
});
