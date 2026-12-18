import { latLngToCell } from "h3-js";
import { describe, expect, it } from "vitest";
import { barrioDe, barrioDeHex } from "./barrios";
import { barriosPorHora, masLentos, sumarPor } from "./ranking";

describe("barrios", () => {
  it("ubica puntos conocidos en su barrio, con el nombre corregido", () => {
    expect(barrioDe(-34.6037, -58.3816)).toBe("San Nicolás"); // Obelisco
    expect(barrioDe(-34.6064, -58.4357)).toBe("Caballito"); // Parque Centenario
    expect(barrioDe(-34.6611, -58.3669)).toBeNull(); // Avellaneda
  });

  it("asigna el hexágono por su centro", () => {
    expect(barrioDeHex(latLngToCell(-34.6037, -58.3816, 8))).toBe("San Nicolás");
  });
});

describe("masLentos", () => {
  const grupos = new Map([
    ["A", { suma: 100, n: 10 }], // 10 km/h
    ["B", { suma: 50, n: 10 }], // 5 km/h
    ["C", { suma: 10, n: 5 }], // 2 km/h, pero con pocas mediciones
    ["D", { suma: 300, n: 20 }], // 15 km/h
  ]);

  it("ordena de más lento a más rápido y descarta los que no llegan al mínimo", () => {
    expect(masLentos(grupos, 10).map((p) => p.nombre)).toEqual(["B", "A", "D"]);
    expect(masLentos(grupos, 10, 2)).toEqual([
      { nombre: "B", promedio: 5, n: 10 },
      { nombre: "A", promedio: 10, n: 10 },
    ]);
  });

  it("promedia sumas, no promedios", () => {
    const g = sumarPor(
      [
        { clave: "X", suma: 10, n: 1 },
        { clave: "X", suma: 200, n: 9 },
        { clave: null, suma: 1, n: 1 },
      ],
      (i) => i.clave,
    );
    expect(g).toEqual(new Map([["X", { suma: 210, n: 10 }]]));
  });

  it("arma un ranking por hora del histórico", () => {
    const hex = latLngToCell(-34.6037, -58.3816, 8);
    const porHora = barriosPorHora([
      { hex, hora: 8, suma: 1000, n: 100 },
      { hex, hora: 9, suma: 1000, n: 50 },
    ]);
    expect(porHora).toHaveLength(24);
    expect(porHora[8]).toEqual([{ nombre: "San Nicolás", promedio: 10, n: 100 }]);
    expect(porHora[9]).toEqual([]);
  });
});
