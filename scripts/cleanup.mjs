// Deletes old changelog messages, so they don't pile up in the world's chat.

import { MOD_ID } from "./constants.mjs";
import { getSetting } from "./settings.mjs";

const DAY_MS = 24 * 60 * 60 * 1000;
const CHUNK_SIZE = 250;

/** IDs of changelog messages older than the given number of days. Deleted message notices are kept. */
export function getExpiredMessageIds(messages, days, now = Date.now()) {
  if (!(days > 0)) return [];
  const limit = now - (days * DAY_MS);
  return messages.filter(m => m.flags?.[MOD_ID]?.isMonitorMsg === true && m.timestamp < limit).map(m => m.id);
}

/** Runs when the world loads, on the active GM's client. */
export async function deleteOldMessages() {
  if (!game.user.isActiveGM) return;
  const ids = getExpiredMessageIds(game.messages.contents, Number(getSetting("deleteAfterDays", 0)));
  for (let i = 0; i < ids.length; i += CHUNK_SIZE) {
    await ChatMessage.implementation.deleteDocuments(ids.slice(i, i + CHUNK_SIZE));
  }
  if (ids.length) console.log(`[${MOD_ID}] Deleted ${ids.length} old changelog messages.`);
}
