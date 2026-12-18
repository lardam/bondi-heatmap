-- Acumulados por día, hora (de Buenos Aires) y hexágono H3. Promedio = suma / n.
create table velocidad_zona (
  fecha date not null,
  hora smallint not null,
  hex text not null,
  suma real not null,
  n integer not null,
  primary key (fecha, hora, hex)
);

-- Un registro por feed procesado: evita sumar dos veces la misma muestra.
create table muestras (
  feed_ts bigint primary key,
  creada timestamptz not null default now()
);
