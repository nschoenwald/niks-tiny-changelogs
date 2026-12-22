import BaseSystemAdapter from "./base.mjs";
import { getWorldBool } from "../settings.mjs";
import { numberTracker } from "../trackers/values.mjs";

const SILVER_PATH = "system.silver";

const OMENS_TRACKER = numberTracker({
  id: "omens", path: "system.omens.value", label: { k: "Line.Omens" }, icon: "eye", down: "spend", kind: "omens"
});

// Remaining power uses of the day
const POWERS_TRACKER = numberTracker({
  id: "powers", path: "system.powerUses.value", label: { k: "Line.Powers" }, icon: "hat-wizard", down: "spend", kind: "spellslot"
});

function getAbilityTrackers(actor) {
  return Object.keys(actor.system?.abilities ?? {}).map(key => numberTracker({
    id: `ability.${key}`, path: `system.abilities.${key}.value`, label: key.charAt(0).toUpperCase() + key.slice(1),
    icon: "dice-d20", kind: "ability"
  }));
}

export default class MorkBorgAdapter extends BaseSystemAdapter {
  registerSettings() {
    this.registerToggle("trackMorkBorgAbilities", false);
    this.registerToggle("trackMorkBorgOmens", true);
    this.registerToggle("trackMorkBorgPowers", true);
  }

  // Container actors (carts, stashes) and the misery tracker are not characters
  isTrackedActor(actor) {
    return actor?.type !== "container" && actor?.type !== "misery-tracker";
  }

  isNpc(actor) {
    return actor?.type === "creature" || actor?.type === "follower";
  }

  getHealthPaths(actor) {
    return {
      hpPath: "system.hp.value",
      tempPath: null,
      tempMaxPath: null,
      damageSystem: false
    };
  }

  // Characters and followers keep silver as a flat number at system.silver, not in a currency object
  getCurrencyInfo(doc, manualBase) {
    if (manualBase || !(doc instanceof Actor)) return super.getCurrencyInfo(doc, manualBase);
    return Number.isFinite(Number(foundry.utils.getProperty(doc, SILVER_PATH))) ? [{ key: "silver", path: SILVER_PATH }] : [];
  }

  getActorTrackers(actor) {
    const trackers = [];
    if (getWorldBool("trackMorkBorgAbilities")) trackers.push(...getAbilityTrackers(actor));
    if (getWorldBool("trackMorkBorgOmens")) trackers.push(OMENS_TRACKER);
    if (getWorldBool("trackMorkBorgPowers") && foundry.utils.hasProperty(actor, "system.powerUses.value")) trackers.push(POWERS_TRACKER);
    return trackers;
  }
}
