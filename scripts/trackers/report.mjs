// Turns collected changes into changelog lines.

import ChangeCollector from "../collector.mjs";
import { createEmitter } from "../messages.mjs";
import { getActorTrackers } from "./actor.mjs";
import { getItemTrackers } from "./item.mjs";
import { isIgnoredItem } from "./filters.mjs";
import { isChanged } from "./values.mjs";

function reportChanges(actor, docs, rest) {
  const emit = createEmitter(actor, { rest });
  // The actor's own changes first, whichever update came first
  docs.sort((a, b) => Number(a.doc instanceof Item) - Number(b.doc instanceof Item));

  for (const { doc, changes } of docs) {
    const isItem = doc instanceof Item;
    const ignored = isItem && isIgnoredItem(doc);
    for (const tracker of isItem ? getItemTrackers(doc) : getActorTrackers(doc)) {
      const change = changes.get(tracker.id);
      if (!change || !isChanged(change.old, change.now) || (ignored && !tracker.always)) continue;
      const result = tracker.report(change.old, change.now, { doc, changes });
      if (result?.group) emit.group(result.group, result.sign, result.ref);
      else if (result) emit.line(result);
    }
  }
}

/** Shared by the actor, item and effect hooks, so changes of one actor and its items are reported together. */
export const collector = new ChangeCollector(reportChanges);
