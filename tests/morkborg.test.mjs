import test from "node:test";
import assert from "node:assert/strict";
import { makeActor, posted, set, start, update } from "./helpers/foundry.mjs";

await start("morkborg");

test("morkborg: silver, omens, powers and abilities", async () => {
  set("trackMorkBorgAbilities", true);
  const bob = makeActor({ system: { hp: { value: 5 }, silver: 10, omens: { value: 2 }, powerUses: { value: 1 }, abilities: { agility: { value: 1 } } } });
  update(bob, { system: { silver: 7, omens: { value: 1 }, powerUses: { value: 0 }, abilities: { agility: { value: 2 } } } });
  assert.deepEqual(await posted(), ["Bob Silver 10 → 7 −3", "Bob Agility 1 → 2 +1", "Bob Omens 2 → 1 −1", "Bob Powers 1 → 0 −1"]);
});
