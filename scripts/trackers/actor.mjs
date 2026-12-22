// Actor changes: HP, temp HP, currency, system-specific values and custom tracked values.

import { MOD_ID } from "../constants.mjs";
import { adapter } from "../systems/index.mjs";
import { getCustomResources, getWorldBool, getWorldPath, onSettingsChange } from "../settings.mjs";
import { isNameBlacklisted } from "../blacklist.mjs";
import { isSkipped, readNumber, round, updateTouchesRoots } from "../utils.mjs";
import { getCurrencyTrackers } from "./currency.mjs";
import { getTrackedActor } from "./filters.mjs";
import { numberTracker, readAfter, readBefore } from "./values.mjs";

let cachedCustomTrackers = null;
let cachedWatchedRoots = null;
onSettingsChange(() => {
  cachedCustomTrackers = null;
  cachedWatchedRoots = null;
});

/** Top-level update keys that can affect anything tracked on an actor. */
function getWatchedRoots() {
  if (cachedWatchedRoots) return cachedWatchedRoots;
  const paths = [
    getWorldPath("hpPath"),
    getWorldPath("tempHpPath"),
    getWorldPath("tempHpMaxPath"),
    getWorldPath("currencyBasePath"),
    ...getCustomResources().map(res => res.path)
  ];
  cachedWatchedRoots = new Set(["system"]);
  for (const path of paths) {
    if (typeof path === "string" && path.trim()) cachedWatchedRoots.add(path.trim().split(".")[0]);
  }
  return cachedWatchedRoots;
}

/** Health paths from the adapter, or from the manual path settings when auto-detection is off. */
function resolveHealthPaths(actor) {
  const detected = adapter.getHealthPaths(actor);
  if (getWorldBool("autoDetectPaths", true)) return detected;
  return {
    hpPath: getWorldPath("hpPath"),
    tempPath: getWorldPath("tempHpPath"),
    tempMaxPath: getWorldPath("tempHpMaxPath"),
    damageSystem: detected.damageSystem
  };
}

function getHealthTrackers(actor) {
  const { hpPath, tempPath, tempMaxPath, damageSystem, tempMaxLabel = { k: "Line.TempMax" } } = resolveHealthPaths(actor);
  const trackers = [];
  // In damage systems (Demonlord) the value counts damage taken, so an increase is a loss
  if (hpPath) {
    trackers.push(damageSystem
      ? numberTracker({ id: "hp", path: hpPath, label: { k: "Line.Damage" }, icon: "heart-crack", downIcon: "heart", up: "loss", down: "gain", kind: "hp" })
      : numberTracker({ id: "hp", path: hpPath, label: { k: "Line.HP" }, icon: "heart", downIcon: "heart-crack", kind: "hp" }));
  }
  if (tempPath) trackers.push(numberTracker({ id: "temp", path: tempPath, label: { k: "Line.TempHP" }, icon: "shield-halved", kind: "temp" }));
  if (tempMaxPath) trackers.push(numberTracker({ id: "tempmax", path: tempMaxPath, label: tempMaxLabel, icon: "circle-plus", kind: "tempmax" }));
  return trackers;
}

/** Trackers for the Custom Tracked Values with a path whose name is not ignored. */
function getCustomTrackers() {
  cachedCustomTrackers ??= getCustomResources().filter(res => res.path && !isNameBlacklisted(res.name)).map((res, index) => ({
    id: `custom.${index}.${res.path}`,
    paths: [res.path],
    read: actor => readNumber(actor, res.path),
    report: (old, now) => {
      // Replacer functions, so "$" sequences in names are not treated as replacement patterns
      const text = (now > old ? res.msgGain : res.msgLoss)
        .replace(/{name}/g, () => res.name)
        .replace(/{old}/g, () => String(round(old)))
        .replace(/{new}/g, () => String(round(now)))
        .replace(/{diff}/g, () => String(Math.abs(round(now - old))));
      return { custom: res.icon, text, old, now, tone: "custom", kind: "custom", color: res.color };
    }
  }));
  return cachedCustomTrackers;
}

/** @returns {import("./values.mjs").Tracker[]} */
export function getActorTrackers(actor) {
  return [
    ...getHealthTrackers(actor),
    ...getCurrencyTrackers(actor),
    ...adapter.getActorTrackers(actor),
    ...getCustomTrackers()
  ];
}

/** @param {import("../collector.mjs").default} collector */
export function registerActorTracking(collector) {
  Hooks.on("preUpdateActor", (actor, change, options) => {
    if (isSkipped(options) || !getTrackedActor(actor)) return;
    // Skip updates that cannot touch anything tracked (e.g. flag-only, name, image or ownership updates)
    if (!updateTouchesRoots(change, getWatchedRoots())) return;
    const before = readBefore(getActorTrackers(actor), actor, change);
    if (!before.length) return;
    // Stored on the operation options rather than in a module-level map, so an update that never happens leaves
    // nothing behind. Keyed by document ID: one operation can update several actors with shared options.
    options[MOD_ID] ??= {};
    options[MOD_ID][actor.id] = before;
  });

  Hooks.on("updateActor", (actor, change, options, userId) => {
    const before = options?.[MOD_ID]?.[actor.id];
    if (userId !== game.userId || !before) return;
    collector.push(actor, actor, readAfter(getActorTrackers(actor), actor, before), adapter.getRest(actor, options));
  });
}
