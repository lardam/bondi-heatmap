/** Resolución H3: cada hexágono mide unos 0,7 km². */
export const RESOLUCION_H3 = 8;

/** Una posición con más de 5 minutos de diferencia con el encabezado del feed se descarta. */
export const ANTIGUEDAD_MAXIMA_S = 5 * 60;

/** Mínimo de mediciones para mostrar un hexágono. */
export const N_MINIMO_HISTORICO = 20;
export const N_MINIMO_EN_VIVO = 3;

export const ZONA_HORARIA = "America/Argentina/Buenos_Aires";

/** Bounding box de CABA [oeste, sur, este, norte], redondeado del polígono oficial (lo verifica un test). */
export const BBOX_CABA: [number, number, number, number] = [-58.532, -34.706, -58.335, -34.526];

/** Mínimo de mediciones para que un barrio o una línea entre en el ranking de los más lentos. */
export const N_MINIMO_RANKING_EN_VIVO = 10;
export const N_MINIMO_RANKING_HISTORICO = 100;
