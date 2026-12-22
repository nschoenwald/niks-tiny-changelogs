import BaseSystemAdapter from "./base.mjs";
import { getWorldBool } from "../settings.mjs";
import { numberTracker, spentTracker } from "../trackers/values.mjs";

// Conditions and effects are items in PF2e
const EFFECT_TYPES = new Set(["condition", "effect", "affliction"]);
const PLAYER_TYPES = new Set(["character", "familiar", "party"]);

const RESOURCE_TRACKERS = [
  numberTracker({ id: "stamina", path: "system.attributes.hp.sp.value", label: { k: "Pf2e.Stamina" }, icon: "person-running", kind: "stamina" }),
  numberTracker({ id: "resolve", path: "system.resources.resolve.value", label: { k: "Pf2e.Resolve" }, icon: "hand-fist", down: "spend", kind: "resolve" }),
  numberTracker({ id: "heropoints", path: "system.resources.heroPoints.value", label: { k: "Pf2e.HeroPoints" }, icon: "medal", down: "spend", kind: "heropoints" }),
  numberTracker({ id: "focus", path: "system.resources.focus.value", label: { k: "Pf2e.FocusPoints" }, icon: "bullseye", down: "spend", kind: "focus" })
];

const XP_TRACKER = numberTracker({ id: "xp", path: "system.details.xp.value", label: { k: "Line.XP" }, icon: "star", kind: "xp" });

/** Spell slots of a spellcasting entry: a number left, or prepared spells that are marked as expended. */
function getSlotTrackers(entry) {
  const isPrepared = entry.system.prepared?.value === "prepared" && !entry.system.prepared.flexible;
  return Object.entries(entry.system.slots ?? {}).filter(([key]) => /^slot([1-9]|10)$/.test(key)).map(([key]) => {
    const path = `system.slots.${key}`;
    const label = { k: "Pf2e.Slots", d: { rank: Number(key.slice(4)) } };
    if (!isPrepared) {
      return numberTracker({ id: key, path: `${path}.value`, label, icon: "hat-wizard", down: "spend", kind: "spellslot", maxPath: `${path}.max` });
    }
    const spells = doc => Object.values(doc.system.slots?.[key]?.prepared ?? {}).filter(spell => spell?.id);
    return spentTracker({
      id: key, label, icon: "hat-wizard", kind: "spellslot",
      paths: [`${path}.prepared`],
      readSpent: doc => spells(doc).filter(spell => spell.expended).length,
      readMax: doc => spells(doc).length
    });
  });
}

/** The value of a condition such as Frightened. */
function getConditionTracker(item) {
  // The prepared name includes the value ("Frightened 2")
  const name = item._source?.name ?? item.name;
  return numberTracker({ id: "condition", path: "system.value.value", label: String(name), icon: "sparkles", up: "loss", down: "gain", kind: "effect" });
}

export default class Pf2eAdapter extends BaseSystemAdapter {
  registerSettings() {
    this.registerToggle("trackPf2eConditions", true);
    this.registerToggle("trackPf2eResources", true);
    this.registerToggle("trackPf2eSpellSlots", true);
    this.registerToggle("trackPf2eXP", true);
  }

  isNpc(actor) {
    return !PLAYER_TYPES.has(actor?.type);
  }

  getHealthPaths(actor) {
    return {
      hpPath: "system.attributes.hp.value",
      tempPath: "system.attributes.hp.temp",
      tempMaxPath: null,
      damageSystem: false
    };
  }

  // PF2e keeps coins as treasure items: one item per denomination, its quantity is the amount
  getCoinItemLabel(item) {
    if (item.type !== "treasure" || !item.isCoinage) return null;
    const label = CONFIG.PF2E?.currencies?.[item.unit];
    return label ? { l: label } : this.getCoinLabel(item.unit ?? item.name);
  }

  getItemSetting(item) {
    return EFFECT_TYPES.has(item.type) ? "trackPf2eConditions" : super.getItemSetting(item);
  }

  getItemGroup(item) {
    return EFFECT_TYPES.has(item.type) ? "effects" : super.getItemGroup(item);
  }

  // Consumables count remaining uses at system.uses.value, innate spells at system.location.uses.value;
  // system.equipped is an object (carry type, hands held)
  getItemPaths(item) {
    const uses = item.type === "spell" ? "system.location.uses" : "system.uses";
    return { ...super.getItemPaths(item), usesMax: `${uses}.max`, usesSpent: null, usesValue: `${uses}.value`, equipped: null };
  }

  getActorTrackers(actor) {
    const trackers = [];
    if (getWorldBool("trackPf2eResources")) trackers.push(...RESOURCE_TRACKERS);
    if (actor.type === "character" && getWorldBool("trackPf2eXP")) trackers.push(XP_TRACKER);
    return trackers;
  }

  getItemTrackers(item) {
    if (item.type === "spellcastingEntry") return getWorldBool("trackPf2eSpellSlots") ? getSlotTrackers(item) : [];
    if (item.type === "condition") return getWorldBool("trackPf2eConditions") ? [getConditionTracker(item)] : [];
    return [];
  }
}
