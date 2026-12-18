import { describe, expect, it } from "vitest";
import { ErrorApiTransporte } from "./api-transporte";
import { conReintentos } from "./reintentos";

const opciones = { presupuestoMs: 200, timeoutMaxMs: 80, timeoutMinMs: 30, pausaMs: 1 };
const falla = (motivo: "timeout" | "red") => new ErrorApiTransporte(motivo, "falló");

describe("conReintentos", () => {
  it("reintenta después de una falla y registra los dos intentos", async () => {
    let llamadas = 0;
    const r = await conReintentos(async () => {
      if (++llamadas === 1) throw falla("timeout");
      return "feed";
    }, opciones);
    expect(r.resultado).toBe("feed");
    expect(r.intentos.map((i) => [i.numero, i.ok, i.motivo])).toEqual([
      [1, false, "timeout"],
      [2, true, null],
    ]);
  });

  it("recorta el timeout de cada intento para no pasarse del presupuesto", async () => {
    const timeouts: number[] = [];
    const r = await conReintentos(async (timeoutMs) => {
      timeouts.push(timeoutMs);
      await new Promise((res) => setTimeout(res, timeoutMs));
      throw falla("timeout");
    }, opciones);
    expect(r.resultado).toBeNull();
    expect(timeouts[0]).toBe(80);
    expect(timeouts.every((t) => t <= 80 && t >= 30)).toBe(true);
    expect(timeouts.reduce((a, b) => a + b, 0)).toBeLessThanOrEqual(200);
  });

  it("no intenta si el presupuesto no alcanza el mínimo", async () => {
    const r = await conReintentos(async () => "feed", { ...opciones, presupuestoMs: 10 });
    expect(r.intentos).toHaveLength(0);
    expect(r.resultado).toBeNull();
  });

  it("marca como desconocido un error que no es de la API", async () => {
    const r = await conReintentos(async () => {
      throw new Error("otro");
    }, { ...opciones, presupuestoMs: 50 });
    expect(r.intentos[0]?.motivo).toBe("desconocido");
  });
});
