import BaseSystemAdapter from "./base.mjs";
import { getWorldBool } from "../settings.mjs";
import { numberTracker, spentTracker } from "../trackers/values.mjs";
import { itemRef, readNumber, readRaw } from "../utils.mjs";

const INSPIRATION_PATH = "system.attributes.inspiration";
const XP_PATH = "system.details.xp.value";

/** Whether a spell counts as prepared (0 = unprepared, 1 = prepared, 2 = always prepared). */
function isSpellPrepared(item) {
  return Number(readRaw(item, "system.prepared") ?? 0) >= 1;
}

const INSPIRATION_TRACKER = {
  id: "inspiration",
  paths: [INSPIRATION_PATH],
  read: actor => Boolean(readRaw(actor, INSPIRATION_PATH)),
  report: (old, now) => ({
    icon: "dice-d20", text: { k: now ? "Dnd5e.InspirationGained" : "Dnd5e.InspirationSpent" },
    tone: now ? "gain" : "spend", kind: "inspiration"
  })
};

/** Death saves; `type` is part of the translation keys ("Success", "Failure"). */
function deathSaveTracker(path, type, icon, isGood) {
  return {
    id: `death.${type}`,
    paths: [path],
    read: actor => readNumber(actor, path),
    report: (old, now) => {
      const count = Math.abs(now - old);
      const key = `Dnd5e.${type}${now > old ? "Gained" : "Lost"}${count === 1 ? "One" : "Many"}`;
      return { icon, text: { k: key, d: { count, now } }, tone: (now > old) === isGood ? "gain" : "loss", kind: "deathsave" };
    }
  };
}

const DEATH_SAVE_TRACKERS = [
  deathSaveTracker("system.attributes.death.success", "Success", "heart-pulse", true),
  deathSaveTracker("system.attributes.death.failure", "Failure", "skull", false)
];

const LEGENDARY_TRACKERS = [["legact", "Dnd5e.LegendaryActions", "crown"], ["legres", "Dnd5e.LegendaryResistances", "shield"]]
  .map(([key, label, icon]) => spentTracker({
    id: key, icon, kind: "legendary", label: { k: label },
    paths: [`system.resources.${key}.spent`],
    readSpent: actor => readNumber(actor, `system.resources.${key}.spent`),
    readMax: actor => readNumber(actor, `system.resources.${key}.max`)
  }));

const XP_TRACKER = numberTracker({ id: "xp", path: XP_PATH, label: { k: "Line.XP" }, icon: "star", kind: "xp" });

const EXHAUSTION_TRACKER = {
  id: "exhaustion",
  // Recorded from the condition effect (getEffectValue)
  paths: [],
  read: actor => readNumber(actor, "system.attributes.exhaustion"),
  // More exhaustion is bad
  report: (old, now) => ({ icon: "face-tired", text: { k: "Dnd5e.Exhaustion" }, old, now, tone: now > old ? "loss" : "gain", kind: "exhaustion" })
};

/** Spell slots of every spellcasting method, by level, with Pact Magic after the regular slots. */
function getSpellSlotTrackers(actor) {
  const slots = Object.entries(actor.system?.spells ?? {})
    .filter(([key, slot]) => key !== "spell0" && slot && typeof slot === "object" && "value" in slot);
  const order = ([key]) => (/^spell\d+$/.test(key) ? Number(key.slice(5)) : (key === "pact" ? 100 : 101));
  return slots.sort((a, b) => order(a) - order(b)).map(([key, slot]) => {
    const level = key.match(/^spell(\d+)$/)?.[1];
    // Methods added by other modules bring their own label
    const name = level ? { k: "Dnd5e.SlotLevel", d: { level } } : (key === "pact" ? { k: "Dnd5e.SlotPact" } : String(slot.label ?? key));
    return numberTracker({
      id: `slot.${key}`, path: `system.spells.${key}.value`, label: { k: "Dnd5e.Slots", d: { slot: name } },
      icon: "hat-wizard", down: "spend", kind: "spellslot"
    });
  });
}

const PREPARED_TRACKER = {
  id: "prepared",
  paths: ["system.prepared", "system.method"],
  read: isSpellPrepared,
  report: (old, now, { doc }) => ({ group: "spells", sign: now ? "+" : "-", ref: itemRef(doc) })
};

/** Shown as Hit Dice left, so expending them reads as a decrease. */
function getHitDiceTracker(item) {
  const die = readRaw(item, "system.hd.denomination");
  return {
    ...spentTracker({
      id: "hitdice", icon: "heart-pulse", kind: "hitdice", showMax: false,
      label: die ? { k: "Dnd5e.HitDiceDie", d: { die } } : { k: "Dnd5e.HitDice" },
      paths: ["system.hd.spent"],
      readSpent: doc => readNumber(doc, "system.hd.spent"),
      readMax: doc => readNumber(doc, "system.hd.max")
    }),
    // A value of the character rather than of the class item
    always: true
  };
}

function getLevelTracker(item) {
  return numberTracker({
    id: "levels", path: "system.levels", label: { k: "Dnd5e.ClassLevel", d: { item: itemRef(item) } },
    icon: "angles-up", downIcon: "angles-down", kind: "level"
  });
}

/** Limited uses of an item's activities, next to the item's own uses. */
function getActivityTrackers(item) {
  return Array.from(item.system?.activities ?? []).filter(activity => Number(activity.uses?.max) > 0).map(({ id, name }) => {
    const get = doc => doc.system.activities.get(id)?.uses;
    return spentTracker({
      id: `activity.${id}`, icon: "battery-half", kind: "item-uses",
      label: { k: "Dnd5e.ActivityUses", d: { item: itemRef(item), activity: String(name ?? "") } },
      paths: [`system.activities.${id}.uses.spent`],
      readSpent: doc => Number(get(doc)?.spent) || 0,
      readMax: doc => Number(get(doc)?.max) || 0
    });
  });
}

export default class Dnd5eAdapter extends BaseSystemAdapter {
  registerSettings() {
    this.registerToggle("trackDnd5eInspiration", true);
    this.registerToggle("trackDnd5eDeathSaves", true);
    this.registerToggle("trackDnd5eSpellPrep", true);
    this.registerToggle("trackDnd5eSpellSlots", true);
    this.registerToggle("trackDnd5eHitDice", true);
    this.registerToggle("trackDnd5eXP", true);
    this.registerToggle("trackDnd5eExhaustion", true);
    this.registerToggle("trackDnd5eLevels", true);
    this.registerToggle("trackDnd5eLegendary", false);
    this.registerToggle("dnd5eRestSummary", true);
    this.registerToggle("trackDnd5eBloodied", false);
  }

  // dnd5e applies and removes Bloodied itself whenever HP cross the threshold; recognized by its status id
  isTrackedEffect(effect) {
    if (effect.statuses?.has?.("bloodied")) return getWorldBool("trackDnd5eBloodied");
    return true;
  }

  // The exhaustion level lives in its condition effect: the actor's value follows it, also when it was changed on the
  // actor. Watching the effect covers the sheet, the token's status menu, rests and other modules alike.
  getEffectValue(effect) {
    if (effect.type !== "condition" || effect.system?.type !== "exhaustion" || !getWorldBool("trackDnd5eExhaustion")) return null;
    return { id: "exhaustion", value: Number(effect.system.level) || 1 };
  }

  // Group sheets belong to the players' party; vehicles, encounters and factions are the GM's
  isNpc(actor) {
    return actor?.type !== "character" && actor?.type !== "group";
  }

  // Hidden copies of the spells that magic items cast (Cast activities), created and deleted by the system
  isTrackedItem(item) {
    return !item.flags?.dnd5e?.cachedFor;
  }

  // Rest updates carry `isRest`; the rest type comes from dnd5e.preRestCompleted (see registerRestTracking)
  getRest(doc, options) {
    if (!options?.isRest || !getWorldBool("dnd5eRestSummary")) return null;
    const actor = doc instanceof Item ? doc.parent : doc;
    return this.#restTypes.get(actor?.uuid) ?? "rest";
  }

  /** Rest type ("short", "long", …) of each actor whose rest updates are underway, keyed by actor UUID. */
  #restTypes = new Map();

  registerHooks() {
    Hooks.on("dnd5e.preRestCompleted", (actor, result, config) => {
      this.#restTypes.set(actor.uuid, config?.type ?? "rest");
    });
    Hooks.on("dnd5e.restCompleted", actor => this.#restTypes.delete(actor.uuid));
  }

  getRestLabel(type) {
    if (type === "short") return { k: "Line.ShortRest" };
    if (type === "long") return { k: "Line.LongRest" };
    // Rest types added by other modules or later system versions
    const label = CONFIG.DND5E?.restTypes?.[type]?.label;
    return label ? { l: label } : super.getRestLabel(type);
  }

  getRestIcon(type) {
    return type === "short" ? "mug-hot" : "campground";
  }

  getHealthPaths(actor) {
    return {
      hpPath: "system.attributes.hp.value",
      tempPath: "system.attributes.hp.temp",
      tempMaxPath: "system.attributes.hp.tempmax",
      damageSystem: false
    };
  }

  getCurrencyPaths(doc, manualBase) {
    if (doc instanceof Item) return manualBase ? [manualBase, "system.currency"] : ["system.currency"];
    return super.getCurrencyPaths(doc, manualBase);
  }

  getCoinKeys() {
    return CONFIG.DND5E?.currencies ? Object.keys(CONFIG.DND5E.currencies) : super.getCoinKeys();
  }

  getCoinLabel(key) {
    const label = CONFIG.DND5E?.currencies?.[key]?.label;
    return label ? { l: label } : super.getCoinLabel(key);
  }

  getActorTrackers(actor) {
    const isCharacter = actor.type === "character";
    const trackers = [];
    if (getWorldBool("trackDnd5eInspiration")) trackers.push(INSPIRATION_TRACKER);
    if (isCharacter && getWorldBool("trackDnd5eDeathSaves")) trackers.push(...DEATH_SAVE_TRACKERS);
    if (getWorldBool("trackDnd5eSpellSlots")) trackers.push(...getSpellSlotTrackers(actor));
    if (isCharacter && getWorldBool("trackDnd5eXP")) trackers.push(XP_TRACKER);
    if (getWorldBool("trackDnd5eExhaustion")) trackers.push(EXHAUSTION_TRACKER);
    if (getWorldBool("trackDnd5eLegendary")) trackers.push(...LEGENDARY_TRACKERS);
    return trackers;
  }

  getItemTrackers(item) {
    const trackers = [];
    if (item.type === "class") {
      if (getWorldBool("trackDnd5eHitDice")) trackers.push(getHitDiceTracker(item));
      if (getWorldBool("trackDnd5eLevels")) trackers.push(getLevelTracker(item));
    }
    if (getWorldBool("trackItemChanges")) trackers.push(...getActivityTrackers(item));
    if (item.type === "spell" && getWorldBool("trackDnd5eSpellPrep")) trackers.push(PREPARED_TRACKER);
    return trackers;
  }
}
