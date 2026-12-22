// Item changes on actors: added, deleted, quantity, limited uses, rename, equip, container currency
// and system-specific item values.

import { MOD_ID } from "../constants.mjs";
import { adapter } from "../systems/index.mjs";
import { getWorldBool } from "../settings.mjs";
import { isNameBlacklisted } from "../blacklist.mjs";
import { createEmitter, snapshotTarget } from "../messages.mjs";
import { isSkipped, itemRef, readNumber, readRaw, updateTouchesRoots } from "../utils.mjs";
import { getCurrencyTrackers } from "./currency.mjs";
import { getTrackedActor, isIgnoredItem } from "./filters.mjs";
import { readAfter, readBefore } from "./values.mjs";

// Everything tracked on items lives under `system` or is the name
const ITEM_WATCHED_ROOTS = new Set(["system", "name"]);
const ITEM_DELETE_STASH = new WeakMap();

/** Whether adding, removing or changing the amount of an item is tracked. Coins kept as items are currency. */
function isAmountTracked(item) {
  return getWorldBool(adapter.getCoinItemLabel(item) ? "trackCurrency" : adapter.getItemSetting(item), true);
}

function getQuantityTracker(path) {
  return {
    id: "quantity",
    paths: [path],
    read: doc => readNumber(doc, path),
    report: (old, now, { doc }) => {
      const coinLabel = adapter.getCoinItemLabel(doc);
      if (coinLabel) return { icon: "coins", text: coinLabel, old, now, tone: "currency", kind: "currency" };
      if (old === 0 && now === 1) return { group: "items", sign: "+", ref: itemRef(doc) };
      if (old === 1 && now === 0) return { group: "items", sign: "-", ref: itemRef(doc) };
      return { icon: "backpack", text: itemRef(doc), old, now, tone: now > old ? "gain" : "loss", kind: "item" };
    }
  };
}

/** Limited uses, read from spent or remaining uses depending on the system. */
function getUsesTracker({ usesMax, usesSpent, usesValue }) {
  return {
    id: "uses",
    paths: [usesSpent, usesValue].filter(Boolean),
    read: doc => (usesValue ? readNumber(doc, usesValue) : readNumber(doc, usesMax) - readNumber(doc, usesSpent)),
    report: (old, now, { doc, changes }) => {
      const max = readNumber(doc, usesMax);
      if (!(max > 0)) return null;
      // Spending the last use of one of several items (dnd5e's auto-destroy) lowers the quantity and refills the uses
      // in one update. The quantity line reports it; refilled uses would read as regained.
      const quantity = changes.get("quantity");
      if (quantity && quantity.now < quantity.old && now === max && now > old) return null;
      return {
        icon: "battery-half", text: { k: "Line.ItemUses", d: { item: itemRef(doc) } }, old, now, max,
        tone: now > old ? "gain" : "spend", kind: "item-uses"
      };
    }
  };
}

const NAME_TRACKER = {
  id: "name",
  paths: ["name"],
  read: doc => String(doc.name ?? ""),
  report: (old, now, { doc }) => (isNameBlacklisted(old) ? null
    : { icon: "pen", text: { k: "Line.Renamed", d: { old, item: itemRef(doc) } }, tone: "neutral", kind: "item" })
};

function getEquippedTracker(path) {
  return {
    id: "equipped",
    paths: [path],
    read: doc => Boolean(readRaw(doc, path)),
    report: (old, now, { doc }) => ({
      icon: "shirt", text: { k: now ? "Line.ItemEquipped" : "Line.ItemUnequipped", d: { item: itemRef(doc) } },
      tone: "neutral", kind: "equip"
    })
  };
}

/** @returns {import("./values.mjs").Tracker[]} */
export function getItemTrackers(item) {
  const paths = adapter.getItemPaths(item);
  const trackItems = getWorldBool("trackItemChanges", true);
  const trackers = [...adapter.getItemTrackers(item)];
  if (paths.quantity && isAmountTracked(item)) trackers.push(getQuantityTracker(paths.quantity));
  if (trackItems && paths.usesMax) trackers.push(getUsesTracker(paths));
  if (trackItems) trackers.push(NAME_TRACKER);
  if (paths.equipped && getWorldBool("trackEquipUnequip")) trackers.push(getEquippedTracker(paths.equipped));
  trackers.push(...getCurrencyTrackers(item));
  return trackers;
}

/** Post an item added to or removed from an actor. */
function emitAmount(emit, { sign, coinLabel, group, ref, qty }) {
  if (!coinLabel) return emit.group(group, sign, ref);
  const [old, now] = sign === "+" ? [0, qty] : [qty, 0];
  return emit.line({ icon: "coins", text: coinLabel, old, now, tone: "currency", kind: "currency" });
}

/** @param {import("../collector.mjs").default} collector */
export function registerItemTracking(collector) {
  Hooks.on("createItem", (item, options, userId) => {
    if (userId !== game.userId || isSkipped(options)) return;
    const actor = getTrackedActor(item.parent);
    if (!actor || isIgnoredItem(item) || !isAmountTracked(item)) return;
    const qty = readNumber(item, adapter.getItemPaths(item).quantity) || 1;
    emitAmount(createEmitter(actor), {
      sign: "+", coinLabel: adapter.getCoinItemLabel(item), group: adapter.getItemGroup(item), ref: itemRef(item, qty), qty
    });
  });

  Hooks.on("preUpdateItem", (item, change, options) => {
    if (isSkipped(options) || !getTrackedActor(item.parent)) return;
    if (!updateTouchesRoots(change, ITEM_WATCHED_ROOTS)) return;
    const ignored = isIgnoredItem(item);
    const before = readBefore(getItemTrackers(item).filter(tracker => !ignored || tracker.always), item, change);
    if (!before.length) return;
    // See preUpdateActor; keyed by item ID, since one operation can update many items
    options[MOD_ID] ??= {};
    options[MOD_ID][item.id] = before;
  });

  Hooks.on("updateItem", (item, change, options, userId) => {
    const before = options?.[MOD_ID]?.[item.id];
    if (userId !== game.userId || !before || !(item.parent instanceof Actor)) return;
    collector.push(item.parent, item, readAfter(getItemTrackers(item), item, before), adapter.getRest(item, options));
  });

  Hooks.on("preDeleteItem", (item, options) => {
    if (isSkipped(options)) return;
    const actor = getTrackedActor(item.parent);
    if (!actor || isIgnoredItem(item) || !isAmountTracked(item)) return;

    const qtyPath = adapter.getItemPaths(item).quantity;
    const hasQty = Boolean(qtyPath) && foundry.utils.hasProperty(item, qtyPath);
    const qty = hasQty ? readNumber(item, qtyPath) : 1;
    if (qty === 0) return;
    const { n, q } = itemRef(item, qty);
    ITEM_DELETE_STASH.set(item, {
      target: snapshotTarget(actor),
      // Deleted items can't be linked any more
      amount: { sign: "-", coinLabel: adapter.getCoinItemLabel(item), group: adapter.getItemGroup(item), ref: q ? { n, q } : { n }, qty }
    });
  });

  Hooks.on("deleteItem", (item, options, userId) => {
    const stash = ITEM_DELETE_STASH.get(item);
    ITEM_DELETE_STASH.delete(item);
    if (userId === game.userId && stash) emitAmount(createEmitter(stash.target), stash.amount);
  });
}
