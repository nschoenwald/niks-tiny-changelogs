// Trackers: how a tracked value is read from a document, and which line a change of it posts.

import { getDelta, readNumber, willUpdatePath } from "../utils.mjs";

/**
 * A tracked value of an actor or item. Before an update that touches one of its paths the value is read, and again
 * right after the update; when the value changed, `report` describes the change.
 * @typedef {object} Tracker
 * @property {string} id         Unique among the trackers of the document
 * @property {string[]} paths    Data paths an update has to touch. Empty for values that change in other ways (see
 *                               adapter.getEffectValue)
 * @property {(doc: Actor|Item) => number|string|boolean} read
 * @property {(old: *, now: *, context: {doc: Actor|Item, changes: Map<string, {old: *, now: *}>}) =>
 *   Omit<import("../entries.mjs").Line, "actor">|{group: string, sign: "+"|"-", ref: import("../entries.mjs").Text}|null} report
 *   `changes` holds all changes reported together for the document, by tracker ID
 * @property {boolean} [always]  Item trackers only: also for items whose name or type is ignored
 */

/**
 * A tracker for a number that posts its old and new value.
 * @param {object} options
 * @param {string} options.id
 * @param {string} options.path
 * @param {import("../entries.mjs").Text} options.label
 * @param {string} options.icon
 * @param {string} options.kind
 * @param {import("../entries.mjs").Tone} [options.up]    Tone of an increase
 * @param {import("../entries.mjs").Tone} [options.down]  Tone of a decrease
 * @param {string} [options.downIcon]                     Icon of a decrease, when it differs
 * @param {string} [options.maxPath]                      Shown after the new value
 * @returns {Tracker}
 */
export function numberTracker({ id, path, label, icon, kind, up = "gain", down = "loss", downIcon = icon, maxPath }) {
  return {
    id,
    paths: [path],
    read: doc => readNumber(doc, path),
    report: (old, now, { doc }) => {
      const line = { icon: now > old ? icon : downIcon, text: label, old, now, tone: now > old ? up : down, kind };
      const max = maxPath ? readNumber(doc, maxPath) : 0;
      return max > 0 ? { ...line, max } : line;
    }
  };
}

/**
 * A tracker for limited uses stored as spent uses, reported as uses left.
 * @param {object} options
 * @param {string} options.id
 * @param {string[]} options.paths
 * @param {(doc: Actor|Item) => number} options.readSpent
 * @param {(doc: Actor|Item) => number} options.readMax
 * @param {import("../entries.mjs").Text} options.label
 * @param {string} options.icon
 * @param {string} options.kind
 * @param {boolean} [options.showMax]
 * @returns {Tracker}
 */
export function spentTracker({ id, paths, readSpent, readMax, label, icon, kind, showMax = true }) {
  return {
    id,
    paths,
    read: readSpent,
    report: (oldSpent, nowSpent, { doc }) => {
      const max = readMax(doc);
      if (!(max > 0)) return null;
      const line = { icon, text: label, old: max - oldSpent, now: max - nowSpent, tone: nowSpent < oldSpent ? "gain" : "spend", kind };
      return showMax ? { ...line, max } : line;
    }
  };
}

/** Whether two recorded values differ, ignoring floating point noise. */
export function isChanged(old, now) {
  return typeof old === "number" && typeof now === "number" ? getDelta(old, now) !== 0 : old !== now;
}

/**
 * The current values of all trackers the update touches, before it happens.
 * @param {Tracker[]} trackers
 * @param {Actor|Item} doc
 * @param {object} change
 * @returns {[string, *][]}  Pairs rather than an object, since IDs can contain dots and this travels in the options
 */
export function readBefore(trackers, doc, change) {
  return trackers
    .filter(tracker => tracker.paths.some(path => willUpdatePath(change, path)))
    .map(tracker => [tracker.id, tracker.read(doc)]);
}

/**
 * The values from readBefore together with the current ones. Unchanged values are included: they mark that this
 * update left them as they were.
 * @param {Tracker[]} trackers
 * @param {Actor|Item} doc
 * @param {[string, *][]} before
 * @returns {{id: string, old: *, now: *}[]}
 */
export function readAfter(trackers, doc, before) {
  const byId = new Map(trackers.map(tracker => [tracker.id, tracker]));
  return before.filter(([id]) => byId.has(id)).map(([id, old]) => ({ id, old, now: byId.get(id).read(doc) }));
}
