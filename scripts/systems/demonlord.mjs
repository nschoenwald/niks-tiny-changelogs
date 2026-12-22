import BaseSystemAdapter from "./base.mjs";
import { getWorldBool } from "../settings.mjs";
import { numberTracker } from "../trackers/values.mjs";

const MADNESS_TRACKERS = [
  numberTracker({ id: "insanity", path: "system.characteristics.insanity.value", label: { k: "Line.Insanity" }, icon: "brain", up: "loss", down: "gain", kind: "insanity" }),
  numberTracker({ id: "corruption", path: "system.characteristics.corruption.value", label: { k: "Line.Corruption" }, icon: "skull", up: "loss", down: "gain", kind: "corruption" })
];

const FORTUNE_TRACKER = numberTracker({
  id: "fortune", path: "system.characteristics.fortune", label: { k: "Line.Fortune" }, icon: "clover", down: "spend", kind: "fortune"
});

export default class DemonlordAdapter extends BaseSystemAdapter {
  registerSettings() {
    this.registerToggle("trackDemonlordInsanity", true);
    this.registerToggle("trackDemonlordFortune", true);
  }

  // Vehicles have nothing tracked but their health
  isTrackedActor(actor) {
    return actor?.type !== "vehicle";
  }

  isNpc(actor) {
    return actor?.type !== "character";
  }

  getHealthPaths(actor) {
    return {
      hpPath: "system.characteristics.health.value",
      tempPath: null,
      tempMaxPath: "system.characteristics.health.max",
      tempMaxLabel: { k: "Line.MaxHealth" },
      damageSystem: true
    };
  }

  // Actors keep coins at system.wealth, next to non-coin fields (lifestyle, description)
  getCurrencyPaths(doc, manualBase) {
    if (doc instanceof Actor && !manualBase) return ["system.wealth"];
    return super.getCurrencyPaths(doc, manualBase);
  }

  getCoinKeys() {
    return ["gc", "ss", "cp", "bits"];
  }

  getCoinLabel(key) {
    return key === "cp" ? { k: "Coin.CopperPennies" } : super.getCoinLabel(key);
  }

  // Talent uses and spell castings count spent uses; equipped items are "worn"
  getItemPaths(item) {
    const uses = item.type === "spell" ? "system.castings" : "system.uses";
    return {
      ...super.getItemPaths(item),
      usesMax: `${uses}.max`,
      usesSpent: `${uses}.value`,
      equipped: "system.wear"
    };
  }

  getActorTrackers(actor) {
    const trackers = [];
    if (getWorldBool("trackDemonlordInsanity")) trackers.push(...MADNESS_TRACKERS);
    if (actor.type === "character" && getWorldBool("trackDemonlordFortune")) trackers.push(FORTUNE_TRACKER);
    return trackers;
  }
}
