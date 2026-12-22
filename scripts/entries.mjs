// The content of changelog messages as plain data ("entries"), stored in the message flags. Every client turns the
// entry into markup itself (renderEntry), in its own language and with the current settings.

import { MAX_NAME_CHARS } from "./constants.mjs";
import { adapter } from "./systems/index.mjs";
import { getWorldBool } from "./settings.mjs";
import { escapeHTML, getDelta, round } from "./utils.mjs";
import { t } from "./i18n.mjs";

/**
 * What a changelog line means; it decides the colour. "custom" lines carry their own colour.
 * @typedef {"gain"|"loss"|"spend"|"currency"|"neutral"|"custom"} Tone
 */
export const TONES = new Set(["gain", "loss", "spend", "currency", "neutral", "custom"]);

/**
 * A piece of text, localized when it is shown:
 * a plain string or number, `{k, d}` a key of this module (below "NTCL.") with values, `{l}` any localization key or
 * label, or `{n, u, q}` the name of a document, linked when it has a UUID, with a quantity.
 * @typedef {string|number|{k: string, d?: Record<string, Text>}|{l: string}|{n: string, u?: string, q?: number}} Text
 */

/**
 * One change.
 * @typedef {object} Line
 * @property {{n: string, u: string}} actor
 * @property {string} [icon]    Font Awesome icon name
 * @property {string} [custom]  Icon of a custom tracked value instead: Font Awesome classes or an image path
 * @property {Text} text        What changed
 * @property {number} [old]     Old and new value
 * @property {number} [now]
 * @property {number} [max]     Shown after the new value ("2 → 1 / 3")
 * @property {Tone} tone
 * @property {string} kind      What changed (also stored as a flag, read by other modules)
 * @property {string} [color]   Colour of a "custom" line
 */

/**
 * The content of one message: a single line, all changes of a rest, the same change of several actors, or
 * documents added to and removed from one actor.
 * @typedef {{type: "line", lines: Line[]}
 *   | {type: "rest", rest: string, actor: {n: string, u: string}, lines: Line[]}
 *   | {type: "actors", lines: Line[]}
 *   | {type: "group", group: string, actor: {n: string, u: string}, added: Text[], removed: Text[]}} Entry
 */

/**
 * Changes that are merged into one message per actor and audience when they happen together (e.g. swapping spells
 * on a level-up). With only one direction the message is one line ("added Alert, Suggestion"); with both, a summary
 * line ("Items +2 −1") and one row per direction.
 */
export const GROUPS = {
  items: { icon: "backpack", kind: "item", label: "Line.Items", added: "Line.ItemAdded", removed: "Line.ItemDeleted" },
  spells: {
    icon: "book-open", kind: "spellprep", label: "Line.Spells", added: "Line.SpellsPrepared", removed: "Line.SpellsUnprepared",
    // "+ Suggestion" would not say whether it was prepared, so the rows keep the verb
    neutral: true, rowText: true
  },
  effects: { icon: "sparkles", kind: "effect", label: "Line.Effects", added: "Line.EffectGained", removed: "Line.EffectLost" }
};

const UUID_PATTERN = /^[\w.-]+$/;
const ICON_PATTERN = /^[\w-]+$/;
const KEY_PATTERN = /^[\w.-]+$/;
const COLOR_PATTERN = /^#[0-9a-f]{3,8}$/i;

/** Tone, kind and colour of the message for an entry. */
export function describeEntry(entry) {
  const [line] = entry.lines ?? [];
  switch (entry.type) {
    case "line": return { tone: line.tone, kind: line.kind, color: line.color ?? null };
    case "rest": return { tone: "neutral", kind: "rest", color: null };
    // Not "hp": modules that hide one actor's HP lines by kind must not hide the other actors with it
    case "actors": return { tone: line.tone, kind: `${line.kind}-group`, color: null };
    default: {
      const def = GROUPS[entry.group];
      const oneWay = !entry.added.length || !entry.removed.length;
      const tone = def.neutral || !oneWay ? "neutral" : (entry.added.length ? "gain" : "loss");
      return { tone, kind: def.kind, color: null };
    }
  }
}

// -------------------------------
// Rendering
// -------------------------------

function clipName(name) {
  const chars = Array.from(String(name ?? ""));
  return chars.length <= MAX_NAME_CHARS ? chars.join("") : `${chars.slice(0, MAX_NAME_CHARS).join("")}…`;
}

/** A document's name as a content link, or plain when it can't be linked. */
function renderRef({ n, u, q }, name = n) {
  // Braces would end the link label early, and HTML in names must stay text
  const label = escapeHTML(String(name ?? "").replace(/{/g, "(").replace(/}/g, ")"));
  const html = u && UUID_PATTERN.test(u) ? `@UUID[${u}]{${label}}` : escapeHTML(name);
  return q > 1 ? `${html} ×${q}` : html;
}

function renderActor(ref) {
  return renderRef(ref, clipName(ref.n));
}

/** @param {Text} text */
export function renderText(text) {
  if (text === null || text === undefined) return "";
  if (typeof text !== "object") return escapeHTML(text);
  if (text.k) {
    const data = Object.fromEntries(Object.entries(text.d ?? {}).map(([key, value]) => [key, renderText(value)]));
    return t(text.k, data);
  }
  if (text.l) return escapeHTML(game.i18n.localize(text.l));
  return renderRef(text);
}

function renderIcon({ icon, custom }) {
  if (!custom) return `<i class="fa-solid fa-${ICON_PATTERN.test(icon) ? icon : "circle-info"}"></i>`;
  return (custom.includes("/") || custom.includes("."))
    ? `<img class="tm-custom-icon" src="${escapeHTML(custom)}" alt="" />`
    : `<i class="${escapeHTML(custom)}"></i>`;
}

function formatNumber(n) {
  return Math.abs(n) >= 1000 ? round(n).toLocaleString() : String(round(n));
}

/**
 * The markup of one line: icon, actor, what changed, then the old and new value ("10 → 15") and the change ("+5").
 * The old and new value are left out with Simplified Output.
 */
function renderLine({ icon, custom, actorHtml, text, old, now, max, deltaHtml = "" }) {
  const parts = [
    `<span class="tm-icon">${renderIcon({ icon, custom })}</span>`,
    `<span class="tm-actor">${actorHtml}</span>`,
    `<span class="tm-text">${text}</span>`
  ];
  // Old and new value, then the change: two right-aligned columns that wrap together (see Line Layout in the CSS)
  const values = [];
  if (Number.isFinite(old) && Number.isFinite(now)) {
    const delta = getDelta(old, now);
    if (!getWorldBool("simpleOutput")) {
      const limit = Number.isFinite(max) ? ` / ${formatNumber(max)}` : "";
      values.push(`<span class="tm-detail">${formatNumber(old)} → ${formatNumber(now)}${limit}</span>`);
    }
    values.push(`<span class="tm-delta">${delta > 0 ? "+" : "−"}${formatNumber(Math.abs(delta))}</span>`);
  }
  else if (deltaHtml) values.push(`<span class="tm-delta">${deltaHtml}</span>`);
  if (values.length) parts.push(`<span class="tm-values">${values.join(" ")}</span>`);
  return `<div class="tiny-monitor-line">${parts.join(" ")}</div>`;
}

function renderChange(line) {
  return renderLine({ ...line, actorHtml: renderActor(line.actor), text: renderText(line.text) });
}

function wrap(line, rows = "") {
  return `<div class="tm-entry">${line}${rows ? `<div class="tm-rows">${rows}</div>` : ""}</div>`;
}

/** Full lines as rows of a merged message, each in its own tone. */
function renderRows(lines, cls) {
  return lines.map(line => {
    const color = COLOR_PATTERN.test(line.color ?? "") ? ` style="--tm-tone: ${line.color}"` : "";
    return `<div class="tm-row ${cls}" data-tone="${escapeHTML(line.tone)}"${color}>${renderChange(line)}</div>`;
  }).join("");
}

function renderGroup(entry) {
  const def = GROUPS[entry.group];
  const actorHtml = renderActor(entry.actor);
  const describe = (key, refs) => t(key, { items: refs.map(renderText).join(", ") });
  const { added, removed } = entry;

  // One direction only: a single line
  if (!added.length || !removed.length) {
    const text = added.length ? describe(def.added, added) : describe(def.removed, removed);
    return wrap(renderLine({ icon: def.icon, actorHtml, text }));
  }

  // Both: a summary line and a row per direction
  const row = (cls, sign, key, refs) => `<div class="tm-row tm-${cls}"><span class="tm-sign">${sign}</span>`
    + `${def.rowText ? describe(key, refs) : refs.map(renderText).join(", ")}</div>`;
  const deltaHtml = `<span class="tm-gain">+${added.length}</span> <span class="tm-loss">−${removed.length}</span>`;
  return wrap(
    renderLine({ icon: def.icon, actorHtml, text: t(def.label), deltaHtml }),
    row("gain", "+", def.added, added) + row("loss", "−", def.removed, removed)
  );
}

/**
 * The message content for an entry. The links in it are still to be enriched.
 * @param {Entry} entry
 * @returns {string}
 */
export function renderEntry(entry) {
  switch (entry.type) {
    case "line": return wrap(renderChange(entry.lines[0]));
    case "rest": {
      const text = renderText(adapter.getRestLabel(entry.rest));
      const line = renderLine({ icon: adapter.getRestIcon(entry.rest), actorHtml: renderActor(entry.actor), text });
      return wrap(line, renderRows(entry.lines, "tm-rest-row"));
    }
    case "actors": {
      const { icon, text } = entry.lines[0];
      const actorHtml = t("Line.Actors", { count: entry.lines.length });
      // Only shown while the rows are hidden (compact mode)
      const names = `<span class="tm-names">: ${entry.lines.map(line => escapeHTML(clipName(line.actor.n))).join(", ")}</span>`;
      return wrap(renderLine({ icon, actorHtml, text: renderText(text) + names }), renderRows(entry.lines, "tm-actor-row"));
    }
    default: return renderGroup(entry);
  }
}

// -------------------------------
// Validation
// -------------------------------

const MAX_TEXT = 500;
const MAX_ROWS = 500;

function invalid(reason) {
  throw new Error(`Invalid changelog entry: ${reason}`);
}

function cleanString(value, pattern = null) {
  if (typeof value !== "string" || value.length > MAX_TEXT || (pattern && !pattern.test(value))) invalid("text");
  return value;
}

function cleanNumber(value) {
  if (!Number.isFinite(value)) invalid("number");
  return value;
}

function cleanText(text, depth = 0) {
  if (depth > 3) invalid("nesting");
  if (typeof text === "number") return cleanNumber(text);
  if (typeof text === "string") return cleanString(text);
  if (!text || typeof text !== "object") invalid("text");
  if (text.k !== undefined) {
    const out = { k: cleanString(text.k, KEY_PATTERN) };
    if (text.d) out.d = Object.fromEntries(Object.entries(text.d).map(([key, value]) => [cleanString(key, KEY_PATTERN), cleanText(value, depth + 1)]));
    return out;
  }
  if (text.l !== undefined) return { l: cleanString(text.l) };
  const out = { n: cleanString(text.n) };
  if (text.u !== undefined) out.u = cleanString(text.u, UUID_PATTERN);
  if (text.q !== undefined) out.q = cleanNumber(text.q);
  return out;
}

/**
 * Rebuild an entry received from another client from known fields only.
 * @param {Entry} entry
 * @param {(ref: {u: string}) => {n: string, u: string}|null} resolveActor  Looks up an actor the sender may report
 *                                                                          about; null rejects the entry
 * @param {(icon: string) => boolean} isKnownIcon  Whether an icon belongs to a custom tracked value of this world
 * @returns {Entry}
 * @throws {Error}  When the entry is malformed
 */
export function cleanEntry(entry, resolveActor, isKnownIcon) {
  const actor = ref => resolveActor({ u: cleanString(ref?.u, UUID_PATTERN) }) ?? invalid("actor");
  const list = (value, clean) => {
    if (!Array.isArray(value) || value.length > MAX_ROWS) invalid("list");
    return value.map(v => clean(v));
  };
  const line = data => {
    if (!data || !TONES.has(data.tone)) invalid("tone");
    const out = { actor: actor(data.actor), text: cleanText(data.text), tone: data.tone, kind: cleanString(data.kind, ICON_PATTERN) };
    if (data.custom === undefined) out.icon = cleanString(data.icon, ICON_PATTERN);
    else if (isKnownIcon(data.custom)) out.custom = data.custom;
    else invalid("icon");
    for (const key of ["old", "now", "max"]) if (data[key] !== undefined) out[key] = cleanNumber(data[key]);
    if (data.color !== undefined) out.color = cleanString(data.color, COLOR_PATTERN);
    return out;
  };
  const lines = () => {
    const cleaned = list(entry.lines, line);
    return cleaned.length ? cleaned : invalid("no lines");
  };

  switch (entry?.type) {
    case "line": return { type: "line", lines: lines().slice(0, 1) };
    case "rest": return { type: "rest", rest: cleanString(entry.rest, KEY_PATTERN), actor: actor(entry.actor), lines: lines() };
    case "actors": return { type: "actors", lines: lines() };
    case "group": {
      if (!Object.hasOwn(GROUPS, entry.group)) invalid("group");
      const added = list(entry.added, cleanText);
      const removed = list(entry.removed, cleanText);
      if (!added.length && !removed.length) invalid("empty group");
      return { type: "group", group: entry.group, actor: actor(entry.actor), added, removed };
    }
    default: return invalid("type");
  }
}
