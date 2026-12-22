// Changelog chat messages: audience, batching, merging and creation. See entries.mjs for their content.

import { MOD_ID, FLUSH_MAX_MS, FLUSH_MS, MERGE_ACTORS_MIN, QUERY_TIMEOUT_MS } from "./constants.mjs";
import { adapter } from "./systems/index.mjs";
import { getCustomResources, getSetting, getWorldBool } from "./settings.mjs";
import { cleanEntry, describeEntry, renderEntry } from "./entries.mjs";
import { actorRef } from "./utils.mjs";

// Players ask the active GM to create their changelog messages (see createMessages)
const CREATE_QUERY = `${MOD_ID}.createMessages`;

// Lines and group items waiting to be created in a single batch
const QUEUE = [];
let flushTimer = null;
let queuedSince = 0;

/** User IDs to whisper a changelog message about this actor to. An empty list means a public message. */
export function buildRecipients(actor) {
  const gmIds = game.users.filter(u => u.isGM).map(u => u.id);
  const visibility = getSetting("messageVisibility", "gm-player") ?? "gm-player";

  if (visibility === "gm") {
    // GM only: whispered exclusively to GMs
    return gmIds;
  }

  if (visibility === "player") {
    // Player only: whispered to all non-GM players; GMs won't see it
    const nonGmIds = game.users.filter(u => !u.isGM).map(u => u.id);
    return nonGmIds.length > 0 ? nonGmIds : gmIds;
  }

  // GM + owning players
  const gmAndOwners = () => {
    const ids = new Set(gmIds);
    if (actor.testUserPermission) {
      for (const u of game.users) {
        if (!u.isGM && actor.testUserPermission(u, CONST.DOCUMENT_OWNERSHIP_LEVELS.OWNER)) ids.add(u.id);
      }
    }
    return [...ids];
  };

  // For NPCs, the NPC Message Audience setting further refines the audience.
  if (adapter.isNpc(actor)) {
    const npcMode = getSetting("npcAudience", "gm-owners") ?? "gm-owners";
    if (npcMode === "gm") return gmIds;
    // "gm-players" is the pre-14.13.6 value, until migrateSettings has run
    if (npcMode === "everyone" || npcMode === "gm-players") return [];
    return gmAndOwners();
  }

  // PC actors:
  // "everyone": public message visible to all players and GMs
  if (visibility === "everyone") {
    return [];
  }

  // "gm-player" (GM + Owners, default): whisper to GM and the player(s) owning the PC actor
  return gmAndOwners();
}

/** Chat message data for an entry. */
function buildMessageData(entry, whisper) {
  const { tone, kind, color } = describeEntry(entry);
  const flags = { isMonitorMsg: true, kind, tone, entry };
  if (color) flags.customColor = color;
  // The content is for clients without this module, exports and modules reading it; see patchMessageContent
  const data = { content: renderEntry(entry), flags: { [MOD_ID]: flags } };
  if (whisper.length) data.whisper = whisper;
  return data;
}

/**
 * Merge HP lines of several actors with the same audience and direction (e.g. a fireball) into one entry, in place
 * of the first of them.
 * @param {{entry: import("./entries.mjs").Entry, whisper: string[]}[]} items
 */
function mergeActors(items) {
  if (!getWorldBool("mergeHpChanges", true)) return items;
  const buckets = new Map();
  for (const item of items) {
    const [line] = item.entry.type === "line" ? item.entry.lines : [];
    if (line?.kind !== "hp") continue;
    const key = `${line.tone}|${JSON.stringify(line.text)}|${item.whisper.join(",")}`;
    if (!buckets.has(key)) buckets.set(key, []);
    buckets.get(key).push(item);
  }
  const merged = new Set();
  for (const bucket of buckets.values()) {
    if (new Set(bucket.map(i => i.entry.lines[0].actor.u)).size < MERGE_ACTORS_MIN) continue;
    const [first, ...others] = bucket;
    first.entry = { type: "actors", lines: bucket.map(i => i.entry.lines[0]) };
    for (const item of others) merged.add(item);
  }
  return items.filter(item => !merged.has(item));
}

/** Message data for everything queued, with the parts of groups and rests merged per actor and audience. */
function buildBatch(queue) {
  const items = [];
  const open = new Map();
  /** The entry the queued part belongs to; it takes the place of its first part. */
  const collect = (part, key, create) => {
    key = `${key}|${part.actor.u}|${part.whisper.join(",")}`;
    if (!open.has(key)) {
      const item = { entry: create(), whisper: part.whisper };
      open.set(key, item);
      items.push(item);
    }
    return open.get(key).entry;
  };

  for (const part of queue) {
    if (part.group) {
      const entry = collect(part, part.group, () => ({ type: "group", group: part.group, actor: part.actor, added: [], removed: [] }));
      entry[part.sign === "+" ? "added" : "removed"].push(part.ref);
    }
    else if (part.rest) {
      collect(part, "rest", () => ({ type: "rest", rest: part.rest, actor: part.actor, lines: [] })).lines.push(part.line);
    }
    else items.push({ entry: { type: "line", lines: [part.line] }, whisper: part.whisper });
  }

  // A rest that changed a single thing posts that line
  for (const item of items) {
    if (item.entry.type === "rest" && item.entry.lines.length === 1) item.entry = { type: "line", lines: item.entry.lines };
  }
  return mergeActors(items).map(({ entry, whisper }) => buildMessageData(entry, whisper));
}

/**
 * Queue a line or group item. Everything queued in quick succession is created in a single createDocuments call, so
 * bulk changes (level-ups, rests, area damage, dragging in many items) cost one server round-trip and can be merged.
 */
function queuePart(part) {
  if (!QUEUE.length) queuedSince = Date.now();
  QUEUE.push(part);
  clearTimeout(flushTimer);
  flushTimer = setTimeout(flushQueue, Math.min(FLUSH_MS, Math.max(queuedSince + FLUSH_MAX_MS - Date.now(), 0)));
}

async function flushQueue() {
  if (!QUEUE.length) return;
  try {
    await createMessages(buildBatch(QUEUE.splice(0, QUEUE.length)));
  } catch (err) {
    console.error(`[${MOD_ID}] Failed to create changelog messages:`, err);
  }
}

/**
 * Run this client's preCreateChatMessage hooks for a message the GM will create. Modules that hide changelog
 * messages in that hook (e.g. while summarizing a rest) keep their state on the client where the change happens,
 * which no longer creates the message itself.
 */
function passesLocalHooks(data) {
  const doc = new ChatMessage.implementation(data);
  return Hooks.call("preCreateChatMessage", doc, data, {}, game.user.id) !== false;
}

/**
 * Create changelog messages. A player's messages are created by the active GM (through a user query), so players
 * don't own them: they can't edit or delete them, and whispers to GMs only never reach the player's client.
 * Without an active GM, without the permission to query users, or when the query fails (e.g. the GM disconnects or
 * doesn't answer in time), the player creates them.
 * @param {object[]} batch
 */
async function createMessages(batch) {
  const gm = game.users.activeGM;
  if (!game.user.isGM && gm?.active && game.user.hasPermission("QUERY_USER")) {
    const messages = batch.filter(passesLocalHooks);
    if (!messages.length) return;
    try {
      const entries = messages.map(m => m.flags[MOD_ID].entry);
      await gm.query(CREATE_QUERY, { entries, sentAt: game.time.serverTime }, { timeout: QUERY_TIMEOUT_MS });
      return;
    } catch (err) {
      console.warn(`[${MOD_ID}] The GM could not create changelog messages, creating them here:`, err);
    }
    await ChatMessage.createDocuments(messages);
    return;
  }
  await ChatMessage.createDocuments(batch);
}

/**
 * Message data for an entry a player requested, or null when it is malformed or about an actor the player doesn't
 * own. Names and recipients are worked out here rather than taken from the request.
 */
function buildRequested(data, user) {
  const actors = new Map();
  const resolveActor = ({ u }) => {
    const actor = fromUuidSync(u, { strict: false });
    if (!(actor instanceof Actor) || !actor.testUserPermission(user, "OWNER")) return null;
    actors.set(u, actor);
    return actorRef(actor);
  };
  const isKnownIcon = icon => getCustomResources().some(res => res.icon === icon);
  try {
    const entry = cleanEntry(data, resolveActor, isKnownIcon);
    const audiences = [...actors.values()].map(buildRecipients);
    if (new Set(audiences.map(ids => ids.join(","))).size !== 1) throw new Error("Its actors have different audiences");
    const message = buildMessageData(entry, audiences[0]);
    message.flags[MOD_ID].requestedBy = user.id;
    return message;
  } catch (err) {
    console.warn(`[${MOD_ID}] Ignored a changelog entry sent by ${user.name}:`, err);
    return null;
  }
}

/** Query handler on the active GM: create the changelog messages a player requested. */
async function onCreateQuery({ entries, sentAt } = {}, { user }) {
  if (!game.user.isActiveGM) throw new Error("Only the active GM creates changelog messages");
  // The player has stopped waiting and created them by now
  if (game.time.serverTime - sentAt > QUERY_TIMEOUT_MS) throw new Error("The request is too old");
  const messages = (Array.isArray(entries) ? entries : []).map(data => buildRequested(data, user)).filter(Boolean);
  if (messages.length) await ChatMessage.createDocuments(messages);
  return messages.length;
}

/**
 * Posts changes of one actor.
 * @typedef {object} Emitter
 * @property {(line: Omit<import("./entries.mjs").Line, "actor">) => void} line  Post a line
 * @property {(group: string, sign: "+"|"-", ref: import("./entries.mjs").Text) => void} group  Post something added or
 *   removed, merged with others of the same group (see GROUPS)
 */

/**
 * Recipients are worked out once, on the first line.
 * @param {Actor|{actor: {n: string, u: string}, whisper: string[]}} target  The actor, or what snapshotTarget returned
 *                                                                           for it before a document was deleted
 * @param {object} [options]
 * @param {string|null} [options.rest]  The rest the changes belong to (adapter.getRest): its lines are merged into one
 *                                      message per actor
 * @returns {Emitter}
 */
export function createEmitter(target, { rest = null } = {}) {
  let snapshot = target instanceof Actor ? null : target;
  const base = () => (snapshot ??= snapshotTarget(target));
  return {
    line: line => queuePart({ ...base(), rest, line: { actor: base().actor, ...line } }),
    group: (group, sign, ref) => queuePart({ ...base(), group, sign, ref })
  };
}

/** What is needed to post about an actor that may be gone by then. */
export function snapshotTarget(actor) {
  return { actor: actorRef(actor), whisper: buildRecipients(actor) };
}

export function registerMessages() {
  CONFIG.queries[CREATE_QUERY] = onCreateQuery;
}
