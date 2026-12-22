import { MOD_ID } from "../constants.mjs";
import { settingText } from "../i18n.mjs";

// Coin keys with a translated label (lang/en.json "NTCL.Coin")
const COIN_LABELS = {
  pp: "Platinum", gp: "Gold", ep: "Electrum", sp: "Silver", cp: "Copper", silver: "Silver",
  gc: "GoldCrowns", ss: "SilverShillings", bits: "Bits"
};

/**
 * System adapter: everything the trackers need to know about a game system's data.
 * The defaults fit systems with D&D-like data; each supported system overrides what differs.
 *
 * A system-specific value is tracked by adding a tracker (see trackers/values.mjs) to `getActorTrackers` or
 * `getItemTrackers`.
 */
export default class BaseSystemAdapter {
  // -------------------------------------------------------------------------
  // Configuration
  // -------------------------------------------------------------------------

  /**
   * Register system-specific settings in Foundry.
   */
  registerSettings() {}

  /**
   * Register an on/off setting named after its key.
   * @param {string} key
   * @param {boolean} initial
   */
  registerToggle(key, initial) {
    game.settings.register(MOD_ID, key, { ...settingText(key), scope: "world", config: true, type: Boolean, default: initial });
  }

  /**
   * Register system hooks the adapter needs (e.g. to learn about rests). Called once during init.
   */
  registerHooks() {}

  // -------------------------------------------------------------------------
  // Actor Types
  // -------------------------------------------------------------------------

  /**
   * Whether changes on this actor (and its items and effects) are tracked at all.
   * @param {Actor} actor
   * @returns {boolean}
   */
  isTrackedActor(actor) {
    return true;
  }

  /**
   * Whether the actor counts as an NPC for the NPC Message Audience setting. Systems should count everything but
   * player characters, so hazards or vehicles aren't revealed. For unknown systems, an actor without a player owner
   * counts as one.
   * @param {Actor} actor
   * @returns {boolean}
   */
  isNpc(actor) {
    return actor?.type === "npc" || !actor?.hasPlayerOwner;
  }

  /**
   * Whether changes of this Active Effect are tracked (with Track Active Effects on). Lets a system leave out
   * effects it applies automatically.
   * @param {ActiveEffect} effect
   * @returns {boolean}
   */
  isTrackedEffect(effect) {
    return true;
  }

  /**
   * For Active Effects a system uses to store a value of the actor (e.g. dnd5e's exhaustion): the ID of the actor
   * tracker and the value. Changes of such an effect are reported as changes of that value.
   * @param {ActiveEffect} effect
   * @returns {{id: string, value: number}|null}
   */
  getEffectValue(effect) {
    return null;
  }

  // -------------------------------------------------------------------------
  // Health
  // -------------------------------------------------------------------------

  /**
   * Determine the health data paths for the given actor.
   * An optional `tempMaxLabel` overrides the "Temp Max" label used for changes at `tempMaxPath`.
   * With `damageSystem`, the value counts damage taken, so an increase is a loss.
   * @param {Actor} actor
   * @returns {{hpPath: string|null, tempPath: string|null, tempMaxPath: string|null, damageSystem: boolean, tempMaxLabel?: string}}
   */
  getHealthPaths(actor) {
    return { hpPath: null, tempPath: null, tempMaxPath: null, damageSystem: false };
  }

  // -------------------------------------------------------------------------
  // Currency
  // -------------------------------------------------------------------------

  /**
   * Data paths that can hold a currency object on this actor or item, in order of preference.
   * @param {Actor|Item} doc
   * @param {string|null} manualBase  The Currency Base Path setting
   * @returns {string[]}
   */
  getCurrencyPaths(doc, manualBase) {
    if (doc instanceof Item) return manualBase ? [manualBase, "system.currency", "system.currencies"] : ["system.currency", "system.currencies"];
    return manualBase ? [manualBase] : ["system.currency"];
  }

  /**
   * Known coin keys, in display order.
   * @returns {string[]}
   */
  getCoinKeys() {
    return ["pp", "gp", "ep", "sp", "cp"];
  }

  /**
   * The coins of an actor or item, from the first currency object found at `getCurrencyPaths`.
   * Items (e.g. containers) without known coin keys fall back to every numeric field of that object.
   * @param {Actor|Item} doc
   * @param {string|null} manualBase
   * @returns {{key: string, path: string}[]}  Coin key (for getCoinLabel) and full data path
   */
  getCurrencyInfo(doc, manualBase) {
    for (const basePath of this.getCurrencyPaths(doc, manualBase)) {
      const obj = foundry.utils.getProperty(doc, basePath);
      if (!obj || typeof obj !== "object") continue;
      let keys = this.getCoinKeys().filter(k => Object.hasOwn(obj, k));
      if (!keys.length && doc instanceof Item) keys = Object.keys(obj).filter(k => Number.isFinite(Number(obj[k])));
      return keys.map(key => ({ key, path: `${basePath}.${key}` }));
    }
    return [];
  }

  /**
   * Determine the display label for a given coin key.
   * @param {string} key
   * @returns {import("../entries.mjs").Text}
   */
  getCoinLabel(key) {
    return COIN_LABELS[key] ? { k: `Coin.${COIN_LABELS[key]}` } : key.toUpperCase();
  }

  /**
   * For systems that keep coins as items: the coin label of an item whose quantity is an amount of money,
   * so its quantity changes are reported as currency. Null for any other item.
   * @param {Item} item
   * @returns {import("../entries.mjs").Text|null}
   */
  getCoinItemLabel(item) {
    return null;
  }

  // -------------------------------------------------------------------------
  // Items
  // -------------------------------------------------------------------------

  /**
   * Whether changes of this item are tracked. Lets a system leave out items it manages itself.
   * @param {Item} item
   * @returns {boolean}
   */
  isTrackedItem(item) {
    return true;
  }

  /**
   * The setting that decides whether adding and removing this item is logged.
   * @param {Item} item
   * @returns {string}
   */
  getItemSetting(item) {
    return "trackItemChanges";
  }

  /**
   * The group (see GROUPS in entries.mjs) an added or removed item is reported in.
   * @param {Item} item
   * @returns {string}
   */
  getItemGroup(item) {
    return "items";
  }

  /**
   * Data paths of the generic item values (quantity, limited uses, equipped). A null path is not tracked.
   * Limited uses are read either as spent uses (`usesSpent`) or as remaining uses (`usesValue`).
   * @param {Item} item
   * @returns {{quantity: string|null, usesMax: string|null, usesSpent: string|null, usesValue: string|null, equipped: string|null}}
   */
  getItemPaths(item) {
    return {
      quantity: "system.quantity",
      usesMax: "system.uses.max",
      usesSpent: "system.uses.spent",
      usesValue: null,
      equipped: "system.equipped"
    };
  }

  // -------------------------------------------------------------------------
  // Rests
  // -------------------------------------------------------------------------

  /**
   * The rest an update belongs to, if any. Changes made by one rest are posted as one summary message per actor.
   * @param {Actor|Item} doc   The updated actor, or an item on it
   * @param {object} options   The update operation options
   * @returns {string|null}    A rest type for getRestLabel and getRestIcon, or null for updates outside a rest
   */
  getRest(doc, options) {
    return null;
  }

  /**
   * The title of a rest summary.
   * @param {string} type  From getRest
   * @returns {import("../entries.mjs").Text}
   */
  getRestLabel(type) {
    return { k: "Line.Rest" };
  }

  /**
   * The Font Awesome icon of a rest summary.
   * @param {string} type  From getRest
   * @returns {string}
   */
  getRestIcon(type) {
    return "campground";
  }

  // -------------------------------------------------------------------------
  // System-specific Values
  // -------------------------------------------------------------------------

  /**
   * Trackers of system-specific actor values, in the order they are reported.
   * @param {Actor} actor
   * @returns {import("../trackers/values.mjs").Tracker[]}
   */
  getActorTrackers(actor) {
    return [];
  }

  /**
   * Trackers of system-specific item values. They are reported before the generic ones (quantity, uses, rename,
   * equip, currency).
   * @param {Item} item  An item owned by a tracked actor
   * @returns {import("../trackers/values.mjs").Tracker[]}
   */
  getItemTrackers(item) {
    return [];
  }
}
