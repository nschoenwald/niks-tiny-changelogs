import test from "node:test";
import assert from "node:assert/strict";
import { makeActor, messages, posted, set, start, update, wait } from "./helpers/foundry.mjs";

await start("dnd5e");
const hp = value => ({ system: { attributes: { hp: { value } } } });
const actor = (data = {}) => makeActor({ ...hp(20), ...data });

test("a change is posted with its old and new value", async () => {
  const bob = actor();
  update(bob, hp(15));
  assert.deepEqual(await posted(), ["Bob HP 20 → 15 −5"]);
});

test("quick changes are added up, unchanged values stay silent", async () => {
  const bob = actor();
  update(bob, hp(15));
  update(bob, hp(12));
  assert.deepEqual(await posted(), ["Bob HP 20 → 12 −8"]);
  update(bob, hp(12));
  assert.deepEqual(await posted(), []);
});

test("another user's change is not counted as ours", async () => {
  const bob = actor();
  update(bob, hp(15));
  update(bob, hp(5), { by: "player" });
  assert.deepEqual(await posted(), ["Bob HP 20 → 15 −5"]);

  update(bob, hp(4));
  update(bob, hp(2), { by: "player" });
  update(bob, hp(1));
  assert.deepEqual(await posted(), ["Bob HP 5 → 4 −1", "Bob HP 2 → 1 −1"]);
});

test("ongoing changes are reported after a while", async () => {
  const bob = actor();
  for (let i = 1; i <= 8; i++) {
    update(bob, hp(20 - i));
    await wait(250);
  }
  assert.ok(messages.length >= 1, "nothing posted within 2 seconds");
  await posted();
});

test("the same HP change of several actors is one message", async () => {
  const goblins = ["A", "B", "C"].map(id => actor({ id, name: `Goblin ${id}`, type: "npc", owners: [] }));
  for (const goblin of goblins) update(goblin, hp(10));
  await wait(650);
  assert.equal(messages.length, 1);
  assert.equal(messages[0].text, "3 actors HP : Goblin A, Goblin B, Goblin C Goblin A HP 20 → 10 −10 Goblin B HP 20 → 10 −10 Goblin C HP 20 → 10 −10");
  assert.equal(messages[0].flags.kind, "hp-group");
  messages.length = 0;

  // Different audiences stay apart
  update(goblins[0], hp(5));
  update(goblins[1], hp(5));
  update(actor(), hp(5));
  assert.equal((await posted()).length, 3);

  set("mergeHpChanges", false);
  for (const goblin of goblins) update(goblin, hp(1));
  assert.equal((await posted()).length, 3);
  set("mergeHpChanges", true);
});

test("compendium actors and skipped updates are left out", async () => {
  update(actor({ inCompendium: true, uuid: "Compendium.world.x.Actor.bob" }), hp(1));
  update(actor(), hp(1), { options: { niksTinyChangelogs: { skip: true } } });
  assert.deepEqual(await posted(), []);
});
