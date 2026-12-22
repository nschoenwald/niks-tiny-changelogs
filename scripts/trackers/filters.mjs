// Which actors and items are tracked at all.

import { adapter } from "../systems/index.mjs";
import { getSetting } from "../settings.mjs";
import { isNameBlacklisted } from "../blacklist.mjs";

/**
 * The document as an actor whose changes are tracked, or null: not an actor, an actor in a compendium, or a type the
 * system excludes.
 */
export function getTrackedActor(doc) {
  return doc instanceof Actor && !doc.inCompendium && adapter.isTrackedActor(doc) ? doc : null;
}

/** Whether an item is left out of the changelog by its name, its type or the system. */
export function isIgnoredItem(item) {
  return !adapter.isTrackedItem(item)
    || Boolean(getSetting("ignoredItemTypes")?.has?.(item.type))
    || isNameBlacklisted(item.name);
}
