import test from "node:test";
import assert from "node:assert/strict";
import { makeActor, posted, start, update } from "./helpers/foundry.mjs";

await start("shadowdark");

test("shadowdark: luck, XP, coins and lost spells", async () => {
  const bob = makeActor({ type: "Player", system: { luck: { available: true, remaining: 0 }, level: { value: 1, xp: 3 }, coins: { gp: 5, sp: 0, cp: 0 } } });
  update(bob, { system: { luck: { available: false }, level: { xp: 5 }, coins: { gp: 4 } } });
  assert.deepEqual(await posted(), ["Bob Gold 5 → 4 −1", "Bob spent a luck token", "Bob XP 3 → 5 +2"]);
  const spell = new Item({ id: "s", name: "Light", type: "Spell", parent: bob, system: { lost: false } });
  update(spell, { system: { lost: true } });
  assert.deepEqual(await posted(), ["Bob lost Light until rest"]);
});
