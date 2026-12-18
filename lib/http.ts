/**
 * La CDN usa la URL completa como clave de caché: `?x=1` la saltearía y cada pedido así
 * consultaría la API externa o la base. Las URLs que no son la canónica se redirigen.
 */
export function redirigirSiNoCanonica(request: Request, busquedaCanonica: string): Response | null {
  const url = new URL(request.url);
  if (url.search === busquedaCanonica) return null;
  url.search = busquedaCanonica;
  return Response.redirect(url, 308);
}
