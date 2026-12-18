// route_id → número de línea. El feed solo trae route_id; la tabla se mantiene con `npm run actualizar-lineas`.
import tabla from "../data/lineas.json";

const lineas: Record<string, string | undefined> = tabla;

export const lineaDe = (routeId: string): string | null => lineas[routeId] ?? null;
