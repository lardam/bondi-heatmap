import { describe, expect, it } from "vitest";
import { redirigirSiNoCanonica } from "./http";

const pedido = (url: string) => new Request(`https://ejemplo.test${url}`);

describe("redirigirSiNoCanonica", () => {
  it("deja pasar la URL canónica", () => {
    expect(redirigirSiNoCanonica(pedido("/api/en-vivo"), "")).toBeNull();
    expect(redirigirSiNoCanonica(pedido("/api/historico?dia=habil"), "?dia=habil")).toBeNull();
  });

  it("redirige las URLs con parámetros de más a la canónica", () => {
    const r = redirigirSiNoCanonica(pedido("/api/en-vivo?x=123"), "");
    expect(r?.status).toBe(308);
    expect(r?.headers.get("location")).toBe("https://ejemplo.test/api/en-vivo");
    const h = redirigirSiNoCanonica(pedido("/api/historico?dia=habil&cache=no"), "?dia=habil");
    expect(h?.headers.get("location")).toBe("https://ejemplo.test/api/historico?dia=habil");
  });
});
