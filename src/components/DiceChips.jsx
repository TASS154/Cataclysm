import React from "react";
import { useRoll } from "../context/RollContext";
import { listDice } from "../utils/dice";

/** Botões para rolar os dados citados num texto. Ficam fora do campo, que continua livre para editar. */
export default function DiceChips({ text, title }) {
  const roll = useRoll();
  const found = roll ? listDice(text, roll.resolve) : [];
  if (!found.length) return null;
  return (
    <div className="dice-chips">
      {found.map((formula) => (
        <button key={formula} type="button" className="chip" onClick={() => roll.rollText(formula, title)}>
          🎲 {formula}
        </button>
      ))}
    </div>
  );
}
