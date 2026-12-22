// Collects the recorded old and new values of quick successive updates to one actor and its items into one report.

import { MOD_ID, COLLECT_MS, COLLECT_MAX_MS } from "./constants.mjs";

/**
 * The recorded value of one tracker before and after one or more updates.
 * @typedef {{old: number|string|boolean, now: number|string|boolean}} RecordedChange
 */

export default class ChangeCollector {
  /**
   * Keyed by actor UUID.
   * @type {Map<string, {actor: Actor, rest: string|null, docs: Map<string, {doc: Actor|Item, changes: Map<string, RecordedChange>}>,
   *   started: number, timer: number|null}>}
   */
  #pending = new Map();

  /**
   * @param {(actor: Actor, docs: {doc: Actor|Item, changes: Map<string, RecordedChange>}[], rest: string|null) => void} report
   */
  constructor(report) {
    this.report = report;
  }

  /**
   * Record changes of an actor or one of its items, and restart the actor's timer.
   * @param {Actor} actor
   * @param {Actor|Item} doc
   * @param {{id: string, old: *, now: *}[]} changes  Values keyed by tracker ID
   * @param {string|null} [rest]  The rest the changes belong to (adapter.getRest)
   */
  push(actor, doc, changes, rest = null) {
    const key = actor.uuid;
    // Someone else changed a value in between: what is pending ends here, so their change is not counted as ours
    const recorded = this.#pending.get(key)?.docs.get(doc.uuid)?.changes;
    if (recorded && changes.some(c => recorded.has(c.id) && recorded.get(c.id).now !== c.old)) this.flush(key);

    let entry = this.#pending.get(key);
    if (!entry) {
      entry = { actor, rest: null, docs: new Map(), started: Date.now(), timer: null };
      this.#pending.set(key, entry);
    }
    entry.rest ??= rest;
    let docEntry = entry.docs.get(doc.uuid);
    if (!docEntry) entry.docs.set(doc.uuid, docEntry = { doc, changes: new Map() });
    for (const { id, old, now } of changes) {
      const known = docEntry.changes.get(id);
      if (known) known.now = now;
      else docEntry.changes.set(id, { old, now });
    }

    clearTimeout(entry.timer);
    const wait = Math.min(COLLECT_MS, Math.max(entry.started + COLLECT_MAX_MS - Date.now(), 0));
    entry.timer = setTimeout(() => this.flush(key), wait);
  }

  /** Report what is pending for an actor now. */
  flush(key) {
    const entry = this.#pending.get(key);
    if (!entry) return;
    clearTimeout(entry.timer);
    // Remove first, so an error below cannot leave old values behind for later updates
    this.#pending.delete(key);
    try {
      this.report(entry.actor, [...entry.docs.values()], entry.rest);
    } catch (err) {
      console.error(`[${MOD_ID}] Failed to report changes of ${key}:`, err);
    }
  }
}
