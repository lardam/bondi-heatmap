# Velocidad de los colectivos en CABA

Mapa interactivo de la velocidad promedio de los colectivos por zona de la Ciudad de Buenos Aires, en vivo y por hora del día.

**[bondi-heatmap.vercel.app](https://bondi-heatmap.vercel.app)** · [Estado del recolector](https://bondi-heatmap.vercel.app/estado)

![Modo en vivo: hexágonos coloreados por velocidad sobre CABA, con el detalle de una zona](docs/capturas/en-vivo.jpg)

> Mide la velocidad de los **colectivos**, paradas incluidas, no la del tránsito general.

## Qué hace

- **En vivo.** Cada minuto toma las posiciones de unos 14.000 colectivos del país, se queda con los que circulan dentro de CABA y promedia su velocidad por hexágono [H3](https://h3geo.org) de resolución 8 (0,74 km² cada uno).
- **Histórico.** Un cron guarda una muestra cada 15 minutos. El mapa muestra el promedio de cada zona a cada hora, para días hábiles o fines de semana, con un control de 0 a 23 h que se puede reproducir.
- **Comparación con la madrugada.** Cada zona se puede comparar con su propio promedio de 0 a 5 h: un 50 % significa que a esa hora los colectivos van a la mitad de la velocidad que tienen cuando las calles están vacías.
- **Detalle por zona.** Al tocar un hexágono aparece la velocidad, la cantidad de mediciones y un gráfico de las 24 horas.
- **Dónde van más lentos.** Los 5 barrios con menor velocidad promedio, en vivo y para cada hora del histórico, y las 5 líneas más lentas dentro de CABA, solo en vivo.

| Histórico | Estado del recolector |
|---|---|
| ![Modo histórico a las 12 h con el control de horas y el gráfico de 24 h de una zona](docs/capturas/historico.jpg) | ![Página de estado con tasa de éxito, latencia de la API y últimas corridas](docs/capturas/estado.jpg) |

Las capturas son de los primeros días de datos: el histórico se va completando a medida que el cron junta muestras.

## Arquitectura

```mermaid
flowchart LR
    API[(API de Transporte<br/>GCBA)]
    subgraph Vercel [Vercel · gru1]
        CDN{{CDN}}
        V["/api/en-vivo"]
        R["/api/recolectar"]
        H["/api/historico"]
        E["/estado"]
        C([Cron cada 15 min])
    end
    DB[(Neon Postgres<br/>sa-east-1)]
    U[Navegador]

    U -- cada 60 s --> CDN
    CDN -- "s-maxage=60" --> V --> API
    CDN -- "s-maxage=3600" --> H --> DB
    C --> R -- reintentos --> API
    R -- "una sentencia atómica" --> DB
    U --> E -. "cacheado 15 min" .-> DB
```

| Pieza | Qué hace |
|---|---|
| `lib/api-transporte.ts` | Cliente de la API: timeout, errores clasificados, sin caché de `fetch`, la URL con credenciales nunca se loguea. Sin credenciales, devuelve el fixture (modo demo). |
| `lib/agrupar.ts` | Filtra y agrupa por hexágono. Es el núcleo del cálculo y está cubierto por tests. |
| `lib/caba.ts` | Punto en polígono contra el límite oficial de CABA, con descarte previo por bounding box. |
| `lib/reintentos.ts` | Reintentos con un presupuesto de tiempo total y timeout por intento. |
| `lib/db.ts` | SQL directo con `@neondatabase/serverless`, sin ORM. |
| `lib/historico.ts` | Arma la serie por hora y la comparación; no depende del servidor, así que la usan la ruta y el navegador. |
| `lib/ranking.ts`, `lib/barrios.ts`, `lib/lineas.ts` | Rankings de barrios y líneas más lentos: ubicación de cada hexágono en su barrio y traducción de recorrido a línea. |
| `components/` | El mapa (MapLibre GL sobre OpenFreeMap), los controles del histórico y el panel de zona. |

### Decisiones de diseño

- **La CDN es el limitador de pedidos.** `/api/en-vivo` responde con `s-maxage=60`: con cualquier cantidad de visitantes, la API externa se consulta como mucho una vez por minuto. `/api/historico` usa `s-maxage=3600` para no despertar la base en cada visita. Para que nadie pueda saltear esa caché agregando parámetros (`?x=1`), las dos rutas redirigen a su URL canónica.
- **Guardado atómico e idempotente en una sola sentencia.** El driver HTTP de Neon manda una consulta por pedido. Una sola sentencia con CTEs que modifican datos registra el `feed_ts` en `muestras` y suma `suma` y `n` en `velocidad_zona` solo si ese registro es nuevo. Postgres ejecuta una sentencia entera o nada, así que no hace falta una transacción interactiva, y si el cron corre dos veces con el mismo feed no se suma nada.
- **Se guardan sumas, no promedios.** `velocidad_zona` acumula `suma` y `n` por fecha, hora y hexágono. Así se pueden combinar días con `sum(suma) / sum(n)` sin el error de promediar promedios.
- **La geometría se arma en el servidor.** Los hexágonos viajan como GeoJSON, así el navegador no tiene que cargar h3-js.
- **La fuente es poco confiable, y eso se mide.** En las primeras pruebas fallaron 2 de cada 5 consultas: por timeout, porque la API tardó más de 45 s, o por error de red. El recolector reintenta dentro de un presupuesto de 100 s, registra cada intento en la tabla `intentos` y publica la tasa de éxito y la latencia en [/estado](https://bondi-heatmap.vercel.app/estado). El cron corre en los minutos 7, 22, 37 y 52 para no coincidir con los clientes que consultan a los cuartos de hora en punto.
- **Región única.** Las funciones corren en `gru1` (São Paulo), al lado de la base de Neon (`sa-east-1`).
- **El plan gratuito de Neon fija la frecuencia.** Cada corrida despierta la base; una muestra cada 15 minutos entra en el plan gratuito.

## Metodología

1. **Fuente:** `GET /colectivos/vehiclePositions` de la [API de Transporte](https://apitransporte.buenosaires.gob.ar), que es GTFS-Realtime en JSON. La forma de la respuesta (`_entity`, `_header`) se confirmó con respuestas reales usando `npm run verificar-api`.
2. **Velocidad:** `_speed` viene en m/s y se convierte a km/h (× 3,6). Al convertir dan enteros, lo que indica que el origen mide en km/h.
3. **Se descartan** los vehículos sin `_trip`, los que tienen una posición de más de 5 minutos respecto de `_header._timestamp` y los que quedan fuera de CABA. Para esto último se usa primero el bounding box y después el polígono oficial.
4. **Se conservan las velocidades en 0:** un colectivo detenido en una parada o un semáforo es parte de lo que se mide.
5. **Cada colectivo se identifica por `_vehicle._vehicle._id`.** `_trip_id` se repite entre vehículos. Si un mismo colectivo aparece dos veces, se usa su posición más reciente.
6. **Promedio = suma / n.** No se usa la mediana.
7. **Mínimos para mostrar una zona:** 3 colectivos en vivo y 20 mediciones en el histórico. Son constantes en `lib/config.ts`.
8. **Fecha y hora** se calculan en `America/Argentina/Buenos_Aires` a partir del timestamp del feed.
9. **Comparación:** a cada hora, la velocidad de la zona dividida por su promedio de 0 a 5 h. Solo se calcula si esas horas juntan al menos 20 mediciones.
10. **Barrios:** cada hexágono se asigna al barrio oficial que contiene su centro, y el promedio del barrio es la suma de sus hexágonos dividida por la cantidad de mediciones. Entran al ranking los barrios con al menos 10 mediciones en vivo y 100 en el histórico.
11. **Líneas:** el feed trae un código de recorrido (`_route_id`) y no el número de línea. `data/lineas.json` traduce ese código a la línea; esa tabla sale de `/vehiclePositionsSimple`, que trae nombres como `39D` o `93 Sívori` (ramales de la 39 y la 93), y se actualiza con `npm run actualizar-lineas`. El GTFS estático que publica la API es de 2021 y sus códigos ya no coinciden con los actuales. Entran al ranking las líneas con al menos 10 colectivos dentro de CABA.

Con datos reales, una respuesta típica trae unas 14.000 entidades. De esas, unas 4.200 vienen sin viaje asignado, unas 6.500 quedan fuera de CABA y unas 200 tienen una posición vieja. Quedan unos 3.100 colectivos repartidos en unos 370 hexágonos.

## Limitaciones

- **No es la velocidad del tránsito.** Incluye el tiempo detenido en paradas, así que un colectivo es más lento que un auto en la misma calle.
- **Terminales y cabeceras.** Un colectivo esperando en la terminal con viaje asignado cuenta con velocidad 0 y probablemente baja el promedio de esas zonas. Todavía no se detecta.
- **Días hábiles = lunes a viernes.** Los feriados entran como días hábiles.
- **Son fotos, no recorridos.** Cada muestra es una posición instantánea cada 15 minutos; `n` cuenta observaciones, no colectivos distintos.
- **Muestras perdidas.** Si la API no responde en ninguno de los intentos, esa corrida no guarda nada. Los promedios no se distorsionan, pero algunas horas tienen menos datos.
- **Primera visita de cada minuto.** Cuando la caché vence, el primer visitante espera lo que tarde la API: de 10 a 30 s.
- **Líneas sin identificar.** El endpoint que da el nombre de la línea trae una parte de los colectivos, así que el ranking se calcula sobre cerca del 60 % de los que circulan; la app muestra el porcentaje exacto. Si la API reasigna códigos de recorrido, hay que volver a correr `npm run actualizar-lineas`.
- **Líneas del conurbano.** Una línea que entra poco a CABA y tiene su cabecera de este lado puede aparecer entre las más lentas por los colectivos que esperan en la terminal.
- **Bordes de barrio.** Un hexágono que cruza un límite cuenta entero para el barrio de su centro.
- **Velocidad informada por el GPS.** Se usa `_speed` tal como llega, sin calcularla a partir de posiciones sucesivas.

## Correr en local

Requisitos: Node.js 20.9 o más.

```bash
npm install
npm run dev
```

Sin credenciales, la app funciona en **modo demo** con `lib/fixture/feed-ejemplo.json` y lo avisa en pantalla. El modo histórico necesita una base de datos.

Para usar datos reales, copiá `.env.example` a `.env.local` y completá:

| Variable | Para qué |
|---|---|
| `TRANSPORTE_CLIENT_ID`, `TRANSPORTE_CLIENT_SECRET` | Credenciales de la [API de Transporte](https://apitransporte.buenosaires.gob.ar). |
| `DATABASE_URL` | Conexión a Postgres (por ejemplo, Neon). |
| `CRON_SECRET` | Secreto que Vercel Cron manda en `Authorization: Bearer …`. Se genera con `openssl rand -hex 32`. |

Ninguna lleva el prefijo `NEXT_PUBLIC_`: todas quedan en el servidor.

```bash
npm run db:schema       # crea las tablas de db/schema.sql (se puede repetir)
npm run verificar-api   # resume la forma de una respuesta real, sin mostrar credenciales
npm run actualizar-lineas  # suma a data/lineas.json los recorridos que están circulando
npm test                # tests con Vitest
npm run lint && npm run typecheck && npm run build
```

Para probar el recolector en local:

```bash
curl -H "Authorization: Bearer $CRON_SECRET" http://localhost:3000/api/recolectar
```

### Deploy en Vercel

1. Importar el repo y cargar las cuatro variables en **Settings → Environment Variables**.
2. `vercel.json` fija la región `gru1` y el cron de `/api/recolectar`. Vercel manda el `CRON_SECRET` solo.
3. Correr `npm run db:schema` una vez contra la base de producción.

## Tests

En `lib/*.test.ts` (Vitest) se cubren:

- **Descartes:** posiciones viejas, `_trip` null y puntos fuera de CABA, tanto fuera del bounding box como dentro de él pero fuera del polígono (el Río de la Plata).
- **Cálculo:** las velocidades en 0 se conservan, la conversión a km/h es correcta, un colectivo repetido cuenta una sola vez y el promedio es suma / n y no promedio de promedios.
- **Fechas:** el cambio de fecha por zona horaria (las 2:30 UTC del 1 de enero son el 31 de diciembre en Buenos Aires) y el cálculo de día hábil o fin de semana.
- **Histórico:** el mínimo de 20 mediciones y la referencia de 0 a 5 h.
- **Rankings:** la ubicación de puntos conocidos en su barrio, el orden de más lento a más rápido, el mínimo de mediciones y que el promedio sea de sumas.
- **Infraestructura:** los reintentos con presupuesto de tiempo, la autorización del cron y la redirección a URLs canónicas.

## Stack

Next.js 16 (App Router) · TypeScript estricto · Tailwind 4 · MapLibre GL 6 · h3-js · Neon Postgres · Vitest · Vercel.

## Datos y créditos

- Posiciones: [API de Transporte del GCBA](https://apitransporte.buenosaires.gob.ar).
- Límite de la Ciudad: dataset [Perímetro](https://data.buenosaires.gob.ar/dataset/perimetro) de Buenos Aires Data (CC-BY 2.5 AR), guardado en `data/caba-perimetro.json` el 18/12/2026.
- Barrios: dataset [Barrios](https://data.buenosaires.gob.ar/dataset/barrios) de Buenos Aires Data (CC-BY 2.5 AR), guardado en `data/barrios.json` el 18/12/2026. Los nombres se muestran con tildes.
- Mapa base: [OpenFreeMap](https://openfreemap.org) · © [OpenMapTiles](https://www.openmaptiles.org) · © colaboradores de [OpenStreetMap](https://www.openstreetmap.org/copyright).
- Escala de color: YlOrRd de [ColorBrewer](https://colorbrewer2.org), apta para daltonismo.
