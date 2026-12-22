import BaseSystemAdapter from "./base.mjs";
import { getWorldBool } from "../settings.mjs";
import { numberTracker } from "../trackers/values.mjs";
import { itemRef, readRaw } from "../utils.mjs";

const LUCK_PATH = "system.luck.available";

const LUCK_TRACKERS = [
  // A single luck token, or a number of them with the pulp mode variant
  {
    id: "luck",
    paths: [LUCK_PATH],
    read: actor => Boolean(readRaw(actor, LUCK_PATH)),
    report: (old, now) => ({ icon: "clover", text: { k: now ? "Shadowdark.LuckGained" : "Shadowdark.LuckSpent" }, tone: now ? "gain" : "spend", kind: "luck" })
  },
  numberTracker({ id: "lucktokens", path: "system.luck.remaining", label: { k: "Shadowdark.LuckTokens" }, icon: "clover", down: "spend", kind: "luck" })
];

const XP_TRACKERS = [
  numberTracker({ id: "level", path: "system.level.value", label: { k: "Shadowdark.Level" }, icon: "angles-up", downIcon: "angles-down", kind: "level" }),
  numberTracker({ id: "xp", path: "system.level.xp", label: { k: "Line.XP" }, icon: "star", kind: "xp" })
];

// Spells and class abilities that can't be used again until a rest after a failed check
const LOSABLE_TYPES = new Set(["Spell", "Class Ability"]);
const LOST_SPELL_TRACKER = {
  id: "lost",
  paths: ["system.lost"],
  read: item => Boolean(readRaw(item, "system.lost")),
  report: (old, now, { doc }) => ({
    icon: "hat-wizard", text: { k: now ? "Shadowdark.SpellLost" : "Shadowdark.SpellRegained", d: { spell: itemRef(doc) } },
    tone: now ? "spend" : "gain", kind: "spellslot"
  })
};

export default class ShadowdarkAdapter extends BaseSystemAdapter {
  registerSettings() {
    this.registerToggle("trackShadowdarkLuck", true);
    this.registerToggle("trackShadowdarkXP", true);
    this.registerToggle("trackShadowdarkSpells", true);
  }

  // Dropped light sources become "Light" actors that every player owns
  isTrackedActor(actor) {
    return actor?.type !== "Light";
  }

  isNpc(actor) {
    return actor?.type !== "Player";
  }

  getHealthPaths(actor) {
    return {
      hpPath: "system.attributes.hp.value",
      tempPath: null,
      tempMaxPath: null,
      damageSystem: false
    };
  }

  // Player characters keep coins at system.coins (gp, sp, cp)
  getCurrencyPaths(doc, manualBase) {
    if (doc instanceof Actor && !manualBase) return ["system.coins"];
    return super.getCurrencyPaths(doc, manualBase);
  }

  getCoinKeys() {
    return ["gp", "sp", "cp"];
  }

  // Class abilities count remaining uses at system.uses.available
  getItemPaths(item) {
    return { ...super.getItemPaths(item), usesSpent: null, usesValue: "system.uses.available" };
  }

  getActorTrackers(actor) {
    if (actor.type !== "Player") return [];
    const trackers = [];
    if (getWorldBool("trackShadowdarkLuck")) trackers.push(...LUCK_TRACKERS);
    if (getWorldBool("trackShadowdarkXP")) trackers.push(...XP_TRACKERS);
    return trackers;
  }

  getItemTrackers(item) {
    return LOSABLE_TYPES.has(item.type) && getWorldBool("trackShadowdarkSpells") ? [LOST_SPELL_TRACKER] : [];
  }
}
