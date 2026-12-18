import { describe, expect, it } from "vitest";
import { autorizado } from "./auth";

describe("autorizado", () => {
  it("acepta solo el Bearer exacto", () => {
    expect(autorizado("Bearer s3creto", "s3creto")).toBe(true);
    expect(autorizado("Bearer otro", "s3creto")).toBe(false);
    expect(autorizado("s3creto", "s3creto")).toBe(false);
    expect(autorizado(null, "s3creto")).toBe(false);
  });

  it("rechaza todo si falta CRON_SECRET", () => {
    expect(autorizado("Bearer ", "")).toBe(false);
    expect(autorizado("Bearer undefined", undefined)).toBe(false);
  });
});
