import { createContext, useContext } from "react";

/**
 * Rolagens disparadas pela ficha.
 * { resolve, rollText(formula, titulo), rollAttribute(chave), rollSkill(chave) } ou null fora da tela principal.
 */
export const RollContext = createContext(null);
export const useRoll = () => useContext(RollContext);
