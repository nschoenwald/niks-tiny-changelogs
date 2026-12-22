// Currency on actors and items (containers).

import { adapter } from "../systems/index.mjs";
import { getWorldBool, getWorldPath } from "../settings.mjs";
import { itemRef } from "../utils.mjs";
import { numberTracker } from "./values.mjs";

/**
 * One tracker per coin of an actor or item.
 * @param {Actor|Item} doc  The actor, or an item on it
 * @returns {import("./values.mjs").Tracker[]}
 */
export function getCurrencyTrackers(doc) {
  if (!getWorldBool("trackCurrency", true)) return [];
  return adapter.getCurrencyInfo(doc, getWorldPath("currencyBasePath")).map(({ key, path }) => {
    const coin = adapter.getCoinLabel(key);
    return numberTracker({
      id: `coin.${key}`, path, icon: "coins", kind: "currency", up: "currency", down: "currency",
      // Coins in a container name the container: "Gold in Backpack"
      label: doc instanceof Item ? { k: "Line.CoinsIn", d: { coin, container: itemRef(doc) } } : coin
    });
  });
}
