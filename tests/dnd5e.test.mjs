import test from "node:test";
import assert from "node:assert/strict";
import { Collection, makeActor, messages, posted, remove, start, update, wait } from "./helpers/foundry.mjs";

const adapter = await start("dnd5e");
const actor = (data = {}) => makeActor({ system: { attributes: { hp: { value: 20 } } }, ...data });

test("dnd5e: exhaustion follows its condition effect", async () => {
  const bob = actor();
  const effect = { id: "x", type: "condition", name: "Exhaustion", active: true, system: { type: "exhaustion", level: 1 }, target: bob, parent: bob };
  Hooks.callAll("createActiveEffect", effect, {}, "gm");
  update(effect, { system: { level: 3 } });
  assert.deepEqual(await posted(), ["Bob Exhaustion 0 → 3 +3"]);
  remove(effect);
  assert.deepEqual(await posted(), ["Bob Exhaustion 3 → 0 −3"]);
});

test("dnd5e: hidden spells of magic items are left out", async () => {
  const spell = new Item({ id: "s", name: "Fireball", type: "spell", parent: actor(), flags: { dnd5e: { cachedFor: ".Item.w.Activity.a" } } });
  Hooks.callAll("createItem", spell, {}, "gm");
  remove(spell);
  assert.deepEqual(await posted(), []);
});

test("dnd5e: a rest is one message, with its item changes", async () => {
  const bob = actor({ system: { attributes: { hp: { value: 5 } }, spells: { spell1: { value: 0, max: 4 }, pact: { value: 0 }, spell0: {} } } });
  const activity = { id: "a", name: "Zap", uses: { spent: 2, max: 3 } };
  const fighter = new Item({
    id: "f", name: "Fighter", type: "class", parent: bob,
    system: { levels: 5, hd: { spent: 3, max: 5, denomination: "d10" }, activities: new Collection([["a", activity]]) }
  });
  Hooks.callAll("dnd5e.preRestCompleted", bob, {}, { type: "long" });
  update(fighter, { system: { hd: { spent: 0 } } }, { options: { isRest: true } });
  update(bob, { system: { attributes: { hp: { value: 30 } }, spells: { spell1: { value: 4 } } } }, { options: { isRest: true } });
  Hooks.callAll("dnd5e.restCompleted", bob);
  // Exhaustion follows a moment later, without the rest option
  const effect = { id: "x", type: "condition", system: { type: "exhaustion", level: 1 }, target: bob, parent: bob };
  await wait(100);
  remove(effect);
  await wait(650);
  assert.equal(messages.length, 1);
  assert.equal(messages[0].flags.kind, "rest");
  assert.equal(messages[0].text, "Bob Long Rest Bob HP 5 → 30 +25 Bob Level 1 slots 0 → 4 +4 Bob Exhaustion 1 → 0 −1 Bob Hit Dice (d10) 2 → 5 +3");
  messages.length = 0;
});

test("dnd5e: destroying an item with its last use only shows the quantity", async () => {
  const wand = new Item({ id: "w", name: "Wand", type: "consumable", parent: actor(), system: { quantity: 3, uses: { spent: 2, max: 3 } } });
  update(wand, { system: { quantity: 2, uses: { spent: 0 } } });
  assert.deepEqual(await posted(), ["Bob Wand 3 → 2 −1"]);
  update(wand, { system: { uses: { spent: 1 } } });
  assert.deepEqual(await posted(), ["Bob Wand uses 3 → 2 / 3 −1"]);
});

test("dnd5e: activity uses, spell preparation, inspiration, death saves", async () => {
  const bob = actor({ system: { attributes: { hp: { value: 1 }, inspiration: false, death: { success: 0, failure: 0 } } } });
  const uses = { spent: 0, max: 3 };
  const staff = new Item({ id: "s", name: "Staff", type: "weapon", parent: bob, system: { activities: new Collection([["a", { id: "a", name: "Zap", uses }]]) } });
  const options = {};
  const change = { system: { activities: { a: { uses: { spent: 1 } } } } };
  Hooks.call("preUpdateItem", staff, change, options, "gm");
  uses.spent = 1;
  Hooks.callAll("updateItem", staff, change, options, "gm");
  update(new Item({ id: "p", name: "Bane", type: "spell", parent: bob, system: { prepared: 0 } }), { system: { prepared: 1 } });
  update(bob, { system: { attributes: { inspiration: true, death: { failure: 2 } } } });
  assert.deepEqual(await posted(), [
    "Bob gained Heroic Inspiration", "Bob gained 2 Death Save Failures (2/3)", "Bob Staff: Zap uses 3 → 2 / 3 −1", "Bob prepared Bane"
  ]);
});

test("the adapter counts groups as player actors", () => {
  assert.equal(adapter.isNpc({ type: "group" }), false);
  assert.equal(adapter.isNpc({ type: "npc" }), true);
});
