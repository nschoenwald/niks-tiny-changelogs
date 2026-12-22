// Pure helpers shared by the trackers and the system adapters.

/**
 * Whether another module asked not to log this document operation, by passing
 * `{ niksTinyChangelogs: { skip: true } }` in the operation options (create, update or delete). Used by
 * Nik's Give & Take, which posts its own message for a transfer.
 * @param {object} [options]  The operation options passed to the document hooks.
 * @returns {boolean}
 */
export function isSkipped(options) {
  return options?.niksTinyChangelogs?.skip === true;
}

export function escapeHTML(str) {
  return foundry.utils.escapeHTML(String(str ?? ""));
}

export function readNumber(doc, path) {
  if (!path) return 0;
  const v = foundry.utils.getProperty(doc, path);
  return Number.isFinite(Number(v)) ? Number(v) : 0;
}

export function readRaw(doc, path) {
  if (!path) return undefined;
  return foundry.utils.getProperty(doc, path);
}

export function willUpdatePath(update, path) {
  return Boolean(path) && foundry.utils.hasProperty(update, path);
}

/** Whether an update touches any of the given top-level keys. */
export function updateTouchesRoots(update, roots) {
  // Deprecated "-=" / "==" keys are already converted to operators when the update reaches the hooks
  for (const key of Object.keys(update ?? {})) {
    if (roots.has(key.split(".")[0])) return true;
  }
  return false;
}

/** A number without floating point noise (0.1 + 0.2 = 0.3). */
export function round(n) {
  return Math.round(n * 10000) / 10000;
}

/** Difference between two values, rounded so floating point noise does not count as a change. */
export function getDelta(oldVal, newVal) {
  return round(newVal - oldVal);
}

/** Reference to an actor, by its token's name for unlinked tokens. */
export function actorRef(actor) {
  return { n: String(actor?.token?.name ?? actor?.name ?? ""), u: actor?.uuid ?? "" };
}

/** Reference to an item; linked only while the item exists on its actor. */
export function itemRef(item, quantity = 1) {
  const ref = { n: String(item.name ?? "") };
  if (item.parent?.items?.get(item.id) === item) ref.u = item.uuid;
  if (quantity > 1) ref.q = quantity;
  return ref;
}
