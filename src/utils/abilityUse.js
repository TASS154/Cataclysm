/** Uso de habilidade: custo, o que falta para usar e o gasto. Serve à ficha e ao painel da vez. */
import { abilityType, canSpendResource, getResource, resourceName, statResolver, syncOverheatFlags } from "./rampageRules";
import { findDice } from "./dice";
import { system } from "../systems";

/** Custo com o desconto do campo dominante. */
export function abilityCost(sheet, ability) {
  const base = Number(ability.cost) || 0;
  if (!abilityType(ability.type).fields || !ability.field) return base;
  if (ability.field !== (sheet.characterInfo?.dominantField || "")) return base;
  const discount = system.sheet.fieldDiscount(Number(sheet.level) || 1);
  return Math.max(0, Math.floor(base * (1 - discount / 100)));
}

/** `problem` diz por que não dá para usar agora, ou "". */
export function checkAbility(sheet, ability) {
  const resource = getResource(abilityType(ability.type).resource);
  const cost = resource ? abilityCost(sheet, ability) : 0;
  const has = Number(sheet.bars?.[resource?.key]) || 0;
  let problem = "";
  if (resource && (Number(ability.cost) || 0) > 0 && !canSpendResource(sheet, resource.key)) {
    problem = "Overheat: este recurso está inutilizável até recuperar pelo menos metade do máximo ou fazer Descanso Longo.";
  } else if (has < cost) {
    problem = `Recurso insuficiente! Você tem ${has} de ${resourceName(resource)}, mas precisa de ${cost}.`;
  }
  return { resource, cost, problem };
}

export const abilityDice = (ability, stats) => findDice(ability.damage, statResolver(stats));

/**
 * Usa a habilidade. `roll(fórmula, título)` devolve false se ainda houver dados na mesa.
 * Devolve o problema (texto), ou "" se deu certo ou não havia o que fazer.
 */
export function runAbility({ sheet, ability, stats, roll, commit }) {
  const { resource, cost, problem } = checkAbility(sheet, ability);
  if (problem) return problem;
  const dice = abilityDice(ability, stats);
  // Rola antes de gastar: com dados ainda na mesa, o uso não vale e nada é descontado.
  if (dice && !roll(dice, ability.title)) return "";
  if (ability.soundUrl) new Audio(ability.soundUrl).play().catch(() => {});
  if (cost > 0) {
    const next = JSON.parse(JSON.stringify(sheet));
    next.bars = { ...next.bars, [resource.key]: Math.max(0, (Number(next.bars?.[resource.key]) || 0) - cost) };
    commit(syncOverheatFlags(next));
  }
  return "";
}
