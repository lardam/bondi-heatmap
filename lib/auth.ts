import { timingSafeEqual } from "node:crypto";

/** Valida `Authorization: Bearer <secreto>`. Sin secreto configurado, nadie pasa. */
export function autorizado(header: string | null, secreto: string | undefined): boolean {
  if (!secreto || !header) return false;
  const recibido = Buffer.from(header);
  const esperado = Buffer.from(`Bearer ${secreto}`);
  // Comparación en tiempo constante para no filtrar el secreto por diferencias de tiempo.
  return recibido.length === esperado.length && timingSafeEqual(recibido, esperado);
}
