import test from "node:test";
import assert from "node:assert/strict";
import { makeActor, posted, start, update } from "./helpers/foundry.mjs";

await start("demonlord");

test("demonlord: damage, insanity, fortune and wealth", async () => {
  const bob = makeActor({ system: { characteristics: { health: { value: 0, max: 12 }, insanity: { value: 0 }, fortune: 1 }, wealth: { gc: 1, cp: 2, lifestyle: "poor" } } });
  update(bob, { system: { characteristics: { health: { value: 4 }, insanity: { value: 1 }, fortune: 0 }, wealth: { cp: 5 } } });
  assert.deepEqual(await posted(), ["Bob Damage 0 → 4 +4", "Bob Copper Pennies 2 → 5 +3", "Bob Insanity 0 → 1 +1", "Bob Fortune 1 → 0 −1"]);
});
