// Minimal stand-ins for the parts of Foundry the module uses, enough to run its hooks in Node.
// Run all tests from the repo root with: node --test

import { readFileSync } from "node:fs";

const MOD_ID = "niks-tiny-changelogs";
const lang = JSON.parse(readFileSync(new URL("../../lang/en.json", import.meta.url)));

function getProperty(object, key) {
  if (!key || !object) return undefined;
  if (key in object) return object[key];
  let target = object;
  for (const part of key.split(".")) {
    if (target === null || typeof target !== "object" || !(part in target)) return undefined;
    target = target[part];
  }
  return target;
}

function merge(target, source) {
  for (const [key, value] of Object.entries(source)) {
    if (value && typeof value === "object" && !Array.isArray(value) && target[key] && typeof target[key] === "object") merge(target[key], value);
    else target[key] = value;
  }
}

/** A Foundry collection: a Map that iterates over its values. */
export class Collection extends Map {
  [Symbol.iterator]() { return this.values(); }
}

const hooks = {};
class Doc {
  constructor(data) {
    Object.assign(this, data);
    this._source = data;
  }
}
class FakeActor extends Doc {
  constructor(data) {
    super({ type: "character", hasPlayerOwner: true, owners: ["player"], ...data });
    this.uuid ??= `Actor.${this.id}`;
    this.items = new Map();
  }
  testUserPermission(user) { return user.isGM || this.owners.includes(user.id); }
}
class FakeItem extends Doc {
  constructor(data) {
    super({ system: {}, flags: {}, ...data });
    this.uuid ??= `${this.parent.uuid}.Item.${this.id}`;
    this.parent.items.set(this.id, this);
  }
}

/** Every message created, as {text, whisper, flags, data}. */
export const messages = [];
/** Queries sent to the GM. */
export const queries = [];

const settings = new Map();
const actors = new Map();
const users = [
  { id: "gm", name: "GM", isGM: true, active: true },
  { id: "player", name: "Player", isGM: false, active: true }
];
users.get = id => users.find(u => u.id === id);
users.has = id => users.some(u => u.id === id);
users.activeGM = users[0];
users[0].query = async (name, data, options) => queries.push({ name, data, options });
for (const user of users) Object.assign(user, { hasPermission: () => true, can: () => true });

class App {}
const fields = Object.fromEntries(["ArrayField", "ObjectField", "NumberField", "SetField", "StringField"].map(name => [name, class {}]));

Object.assign(globalThis, {
  Hooks: {
    events: hooks,
    on: (name, fn) => (hooks[name] ??= []).push(fn),
    once: (name, fn) => (hooks[name] ??= []).push(fn),
    call: (name, ...args) => (hooks[name] ?? []).every(fn => fn(...args) !== false),
    callAll: (name, ...args) => { for (const fn of hooks[name] ?? []) fn(...args); }
  },
  foundry: {
    utils: {
      getProperty,
      hasProperty: (object, key) => getProperty(object, key) !== undefined,
      escapeHTML: s => String(s).replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;")
    },
    applications: { api: { ApplicationV2: App, HandlebarsApplicationMixin: Base => Base, DialogV2: App } },
    data: { fields }
  },
  CONST: { DOCUMENT_OWNERSHIP_LEVELS: { OWNER: 3 }, BASE_DOCUMENT_TYPE: "base" },
  CONFIG: { queries: {}, sounds: { notification: "ping" }, DND5E: {}, PF2E: {} },
  Actor: FakeActor,
  Item: FakeItem,
  ChatMessage: class {
    constructor(data) { Object.assign(this, data); }
    static get implementation() { return this; }
    static async create(data) { messages.push({ text: "", ...data, data }); }
    static async createDocuments(batch) {
      for (const data of batch) {
        messages.push({ text: toText(data.content), whisper: data.whisper ?? [], flags: data.flags[MOD_ID], content: data.content, data });
      }
    }
  },
  ui: { notifications: { error: message => { globalThis.lastError = message; } } },
  fromUuidSync: uuid => actors.get(uuid) ?? null
});

/** The visible text of a message, with links as their label. */
export function toText(html) {
  return html.replace(/@UUID\[[^\]]*\]{([^}]*)}/g, "$1").replace(/<[^>]+>/g, " ").replace(/\s+/g, " ").trim();
}

/** Load the module as the given user in a world with the given system. */
export async function start(systemId, userId = "gm") {
  const user = users.get(userId);
  user.isActiveGM = user.isGM;
  globalThis.game = {
    system: { id: systemId }, userId, user, users, modules: new Map(), time: { get serverTime() { return Date.now(); } },
    i18n: {
      localize: key => getProperty(lang, key) ?? key,
      format: (key, data) => (getProperty(lang, key) ?? key).replace(/{(\w+)}/g, (_, name) => data[name])
    },
    settings: {
      register: (_, key, config) => settings.set(key, config.default instanceof Array ? new Set(config.default) : config.default),
      registerMenu: () => {},
      get: (_, key) => settings.get(key)
    }
  };
  const load = path => import(`../../scripts/${path}`);
  const { initAdapter } = await load("systems/index.mjs");
  const { registerSettings } = await load("settings.mjs");
  const { registerMessages } = await load("messages.mjs");
  const { collector } = await load("trackers/report.mjs");
  const adapter = initAdapter(systemId);
  registerSettings(adapter);
  adapter.registerHooks();
  registerMessages();
  (await load("trackers/actor.mjs")).registerActorTracking(collector);
  (await load("trackers/item.mjs")).registerItemTracking(collector);
  (await load("trackers/effects.mjs")).registerEffectTracking(collector);
  return adapter;
}

export function set(key, value) {
  settings.set(key, value);
  Hooks.callAll("updateSetting", { key: `${MOD_ID}.${key}` });
}

export function makeActor(data = {}) {
  const actor = new FakeActor({ id: "bob", name: "Bob", system: {}, ...data });
  actors.set(actor.uuid, actor);
  return actor;
}

/** Update an actor or item the way Foundry does. Hooks before the update only run for the user who makes it. */
export function update(doc, change, { by = game.userId, options = {} } = {}) {
  const type = doc instanceof FakeActor ? "Actor" : (doc instanceof FakeItem ? "Item" : "ActiveEffect");
  if (by === game.userId) Hooks.call(`preUpdate${type}`, doc, change, options, by);
  // The options travel to the server and back
  options = JSON.parse(JSON.stringify(options));
  merge(doc, change);
  Hooks.callAll(`update${type}`, doc, change, options, by);
}

export function remove(doc, options = {}) {
  const type = doc instanceof FakeItem ? "Item" : "ActiveEffect";
  Hooks.call(`preDelete${type}`, doc, options, game.userId);
  if (type === "Item") doc.parent.items.delete(doc.id);
  Hooks.callAll(`delete${type}`, doc, options, game.userId);
}

export const wait = ms => new Promise(resolve => { setTimeout(resolve, ms); });

/** Wait until everything is posted, and return the new messages' texts. */
export async function posted() {
  await wait(650);
  return messages.splice(0).map(m => m.text);
}
