# Velocidad de colectivos en CABA

Mapa interactivo de la velocidad promedio de los colectivos por zona (hexágonos H3) en la Ciudad de Buenos Aires.

> En construcción. El README completo (arquitectura, metodología, limitaciones) llega en la etapa 5.

## Correr en local

```bash
npm install
npm run dev
```

Sin credenciales, la app funciona en **modo demo** con `lib/fixture/feed-ejemplo.json` y lo avisa en pantalla.
Para datos reales, copiá `.env.example` a `.env.local` y completá las credenciales de la
[API de Transporte](https://apitransporte.buenosaires.gob.ar).

```bash
npm run verificar-api   # resume la forma de una respuesta real
npm test                # tests con Vitest
npm run db:schema       # crea las tablas de db/schema.sql en DATABASE_URL
```

## Datos

- `data/caba-perimetro.json`: dataset [Perímetro](https://data.buenosaires.gob.ar/dataset/perimetro) de Buenos Aires Data (CC-BY-2.5-AR), descargado el 18/12/2026.
