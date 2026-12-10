import React, { useId, useMemo } from "react";

const ROUNDS = [
  { value: "baixo", icon: "↓", title: "Arredondar para baixo" },
  { value: "cima", icon: "↑", title: "Arredondar para cima" },
  { value: "proximo", icon: "≈", title: "Arredondar para o mais próximo" },
];

/**
 * Campo de conta do editor de sistemas: a caixa de texto, o seletor de arredondamento (↓ ↑ ≈)
 * e o erro da conta embaixo, conferido na hora com `scope.compile`.
 * `optional`: em branco não é erro (o campo fica desligado). Sem `onRound`, não há seletor.
 */
export default function FormulaInput({
  label,
  value,
  onChange,
  round = "baixo",
  onRound,
  dice = false,
  scope,
  extraNames = [],
  optional = false,
  placeholder,
  className = "",
}) {
  const id = useId();
  const text = value ?? "";
  const names = extraNames.join("|");
  const error = useMemo(() => {
    if (optional && !text.trim()) return null;
    return scope.compile(text, { round, dice, extraNames: names ? names.split("|") : [] }).error || null;
  }, [scope, text, round, dice, names, optional]);

  return (
    <div className={`sys-field sys-formula ${className}`}>
      <label htmlFor={id}>{label}</label>
      <div className="sys-formula-row">
        <input
          id={id}
          className="input-login"
          maxLength={200}
          placeholder={placeholder}
          value={text}
          aria-invalid={!!error}
          aria-describedby={error ? `${id}-erro` : undefined}
          onChange={(e) => onChange(e.target.value)}
        />
        {onRound && (
          <div className="segmented sys-round" role="group" aria-label={`Arredondamento de ${label}`}>
            {ROUNDS.map((r) => (
              <button key={r.value} type="button" title={r.title} aria-label={r.title} aria-pressed={round === r.value} onClick={() => onRound(r.value)}>
                {r.icon}
              </button>
            ))}
          </div>
        )}
      </div>
      {error && (
        <small id={`${id}-erro`} className="sys-formula-error">
          {error}
        </small>
      )}
    </div>
  );
}
