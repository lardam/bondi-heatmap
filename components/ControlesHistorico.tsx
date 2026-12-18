"use client";

import type { TipoDia } from "@/lib/historico";

interface Props {
  hora: number;
  onHora: (hora: number) => void;
  reproduciendo: boolean;
  onReproducir: (reproducir: boolean) => void;
  dia: TipoDia;
  onDia: (dia: TipoDia) => void;
  comparar: boolean;
  onComparar: (comparar: boolean) => void;
}

const DIAS: [TipoDia, string][] = [
  ["habil", "Día hábil"],
  ["finde", "Fin de semana"],
];

export default function ControlesHistorico(p: Props) {
  return (
    <section aria-label="Controles del histórico" className="w-full rounded-lg bg-white/95 p-3 shadow sm:w-96">
      <div className="flex items-center gap-3">
        <button
          type="button"
          onClick={() => p.onReproducir(!p.reproduciendo)}
          aria-label={p.reproduciendo ? "Pausar" : "Reproducir las 24 horas"}
          className="grid size-9 shrink-0 place-items-center rounded-full bg-zinc-900 text-white focus-visible:outline-2 focus-visible:outline-offset-2"
        >
          <span aria-hidden>{p.reproduciendo ? "❚❚" : "▶"}</span>
        </button>
        <label htmlFor="hora" className="w-12 shrink-0 text-sm font-medium tabular-nums">
          {p.hora} h
        </label>
        <input
          id="hora"
          type="range"
          min={0}
          max={23}
          step={1}
          value={p.hora}
          aria-valuetext={`${p.hora} horas`}
          onChange={(e) => {
            p.onReproducir(false);
            p.onHora(Number(e.target.value));
          }}
          className="h-9 min-w-0 flex-1 accent-zinc-900"
        />
      </div>

      <div className="mt-2 flex flex-wrap items-center gap-x-4 gap-y-2 text-sm">
        <fieldset className="flex overflow-hidden rounded border border-zinc-300">
          <legend className="sr-only">Tipo de día</legend>
          {DIAS.map(([valor, texto]) => (
            <label
              key={valor}
              className="cursor-pointer px-2.5 py-1 has-checked:bg-zinc-900 has-checked:text-white has-focus-visible:outline-2 has-focus-visible:-outline-offset-2"
            >
              <input
                type="radio"
                name="dia"
                value={valor}
                checked={p.dia === valor}
                onChange={() => p.onDia(valor)}
                className="sr-only"
              />
              {texto}
            </label>
          ))}
        </fieldset>
        <label className="flex cursor-pointer items-center gap-1.5">
          <input
            type="checkbox"
            checked={p.comparar}
            onChange={(e) => p.onComparar(e.target.checked)}
            className="size-4 accent-zinc-900"
          />
          Comparar con su promedio de 0 a 5 h
        </label>
      </div>
    </section>
  );
}
