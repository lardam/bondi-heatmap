-- `if not exists`: `npm run db:schema` se puede correr de nuevo para sumar tablas nuevas sin tocar las existentes.

-- Acumulados por día, hora (de Buenos Aires) y hexágono H3. Promedio = suma / n.
create table if not exists velocidad_zona (
  fecha date not null,
  hora smallint not null,
  hex text not null,
  suma real not null,
  n integer not null,
  primary key (fecha, hora, hex)
);

-- Un registro por feed procesado: evita sumar dos veces la misma muestra.
create table if not exists muestras (
  feed_ts bigint primary key,
  creada timestamptz not null default now()
);

-- Cada intento de consultar la API desde el cron, salga bien o mal: mide la confiabilidad de la fuente.
create table if not exists intentos (
  id bigint generated always as identity primary key,
  ejecucion timestamptz not null, -- inicio de la corrida del cron; agrupa sus intentos
  numero smallint not null,
  ok boolean not null,
  latencia_ms integer not null,
  motivo text -- timeout, red, http, formato o desconocido; null si salió bien
);
