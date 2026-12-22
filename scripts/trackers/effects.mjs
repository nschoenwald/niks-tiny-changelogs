// Active Effects on actors: added, removed, enabled, disabled, expired. Only effects in action count: one that is
// disabled, expired or suppressed changes nothing for the actor when it is added or removed.

import { MOD_ID } from "../constants.mjs";
import { getWorldBool } from "../settings.mjs";
import { isNameBlacklisted } from "../blacklist.mjs";
import { createEmitter, snapshotTarget } from "../messages.mjs";
import { adapter } from "../systems/index.mjs";
import { isSkipped } from "../utils.mjs";
import { getTrackedActor } from "./filters.mjs";

const EFFECT_DELETE_STASH = new WeakMap();

function getEffectRef(effect) {
  return effect.name ? { n: effect.name } : { k: "Line.UnknownEffect" };
}

/**
 * The actor a logged effect applies to, or null when the effect is not logged. ActiveEffect#target is the parent
 * actor, or the owning actor for transferred item effects; non-transfer item effects (e.g. spell effects meant for
 * targets, enchantments) target their item and are ignored.
 */
function resolveEffectActor(effect) {
  if (!getWorldBool("trackActiveEffects") || !adapter.isTrackedEffect(effect) || isNameBlacklisted(effect.name)) return null;
  return getTrackedActor(effect.target);
}

/** The actor value an effect stands for (see adapter.getEffectValue), when it is tracked. */
function getActorValue(effect) {
  return getTrackedActor(effect.parent) ? adapter.getEffectValue(effect) : null;
}

/** @param {import("../collector.mjs").default} collector */
export function registerEffectTracking(collector) {
  Hooks.on("createActiveEffect", (effect, options, userId) => {
    if (userId !== game.userId || isSkipped(options)) return;
    const value = getActorValue(effect);
    if (value) {
      collector.push(effect.parent, effect.parent, [{ id: value.id, old: 0, now: value.value }], adapter.getRest(effect.parent, options));
      return;
    }
    const actor = effect.active ? resolveEffectActor(effect) : null;
    if (actor) createEmitter(actor).group("effects", "+", getEffectRef(effect));
  });

  Hooks.on("preDeleteActiveEffect", (effect, options) => {
    if (isSkipped(options)) return;
    const value = getActorValue(effect);
    if (value) {
      EFFECT_DELETE_STASH.set(effect, { value });
      return;
    }
    const actor = effect.active ? resolveEffectActor(effect) : null;
    if (actor) EFFECT_DELETE_STASH.set(effect, { target: snapshotTarget(actor), ref: getEffectRef(effect) });
  });

  Hooks.on("deleteActiveEffect", (effect, options, userId) => {
    const stash = EFFECT_DELETE_STASH.get(effect);
    EFFECT_DELETE_STASH.delete(effect);
    if (userId !== game.userId || !stash) return;
    if (!stash.value) createEmitter(stash.target).group("effects", "-", stash.ref);
    else if (effect.parent) {
      const { id, value } = stash.value;
      collector.push(effect.parent, effect.parent, [{ id, old: value, now: 0 }], adapter.getRest(effect.parent, options));
    }
  });

  Hooks.on("preUpdateActiveEffect", (effect, change, options) => {
    if (isSkipped(options)) return;
    const value = getActorValue(effect);
    if (!value) return;
    options[MOD_ID] ??= {};
    options[MOD_ID][effect.id] = value.value;
  });

  Hooks.on("updateActiveEffect", (effect, change, options, userId) => {
    if (userId !== game.userId || isSkipped(options)) return;
    const value = getActorValue(effect);
    if (value) {
      const old = options[MOD_ID]?.[effect.id];
      if (old !== undefined) collector.push(effect.parent, effect.parent, [{ id: value.id, old, now: value.value }], adapter.getRest(effect.parent, options));
      return;
    }

    const toggled = foundry.utils.hasProperty(change, "disabled");
    // Foundry marks effects whose duration is over as expired instead of deleting them
    const expiry = foundry.utils.getProperty(change, "duration.expired");
    if (!toggled && typeof expiry !== "boolean") return;
    const actor = resolveEffectActor(effect);
    if (!actor) return;

    if (toggled) {
      const disabled = Boolean(effect.disabled);
      createEmitter(actor).line({
        icon: disabled ? "toggle-off" : "toggle-on",
        text: { k: disabled ? "Line.EffectDisabled" : "Line.EffectEnabled", d: { effect: getEffectRef(effect) } },
        tone: disabled ? "loss" : "gain", kind: "effect"
      });
    }
    else if (expiry && !effect.disabled) createEmitter(actor).group("effects", "-", getEffectRef(effect));
    else if (!expiry && effect.active) createEmitter(actor).group("effects", "+", getEffectRef(effect));
  });
}
