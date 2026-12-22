import test from "node:test";
import assert from "node:assert/strict";
import { makeActor, posted, set, start, update } from "./helpers/foundry.mjs";

const adapter = await start("pf2e");

test("pf2e: coins follow Track Currency", async () => {
  const bob = makeActor();
  const coins = new Item({ id: "c", name: "Gold Pieces", type: "treasure", isCoinage: true, unit: "gp", parent: bob, system: { quantity: 10 } });
  set("trackCurrency", false);
  update(coins, { system: { quantity: 15 } });
  assert.deepEqual(await posted(), []);
  set("trackCurrency", true);
  set("trackItemChanges", false);
  update(coins, { system: { quantity: 20 } });
  assert.deepEqual(await posted(), ["Bob Gold 15 → 20 +5"]);
  set("trackItemChanges", true);
});

test("pf2e: conditions read as effects, with their value", async () => {
  const frightened = new Item({ id: "f", name: "Frightened", type: "condition", parent: makeActor(), system: { value: { value: 1 } } });
  Hooks.callAll("createItem", frightened, {}, "gm");
  assert.deepEqual(await posted(), ["Bob gained Frightened"]);
  update(frightened, { system: { value: { value: 2 } } });
  assert.deepEqual(await posted(), ["Bob Frightened 1 → 2 +1"]);
});

test("pf2e: spontaneous and prepared slots", async () => {
  const bob = makeActor();
  const spontaneous = new Item({ id: "s", name: "Sorcery", type: "spellcastingEntry", parent: bob, system: { prepared: { value: "spontaneous" }, slots: { slot0: { value: 5, max: 5 }, slot2: { value: 3, max: 3 } } } });
  update(spontaneous, { system: { slots: { slot2: { value: 2 } } } });
  assert.deepEqual(await posted(), ["Bob Rank 2 slots 3 → 2 / 3 −1"]);

  const spells = expended => [{ id: "a", expended }, { id: "b", expended: false }, { id: null, expended: false }];
  const prepared = new Item({ id: "p", name: "Wizardry", type: "spellcastingEntry", parent: bob, system: { prepared: { value: "prepared" }, slots: { slot1: { prepared: spells(false) } } } });
  update(prepared, { system: { slots: { slot1: { prepared: spells(true) } } } });
  assert.deepEqual(await posted(), ["Bob Rank 1 slots 2 → 1 / 2 −1"]);
});

test("pf2e: hero points, and hazards count as NPCs", async () => {
  update(makeActor({ system: { resources: { heroPoints: { value: 1 } } } }), { system: { resources: { heroPoints: { value: 0 } } } });
  assert.deepEqual(await posted(), ["Bob Hero Points 1 → 0 −1"]);
  assert.equal(adapter.isNpc({ type: "hazard" }), true);
  assert.equal(adapter.isNpc({ type: "familiar" }), false);
});
