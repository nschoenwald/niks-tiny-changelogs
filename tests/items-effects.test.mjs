import test from "node:test";
import assert from "node:assert/strict";
import { makeActor, messages, posted, remove, set, start, update, wait } from "./helpers/foundry.mjs";

await start("dnd5e");
const hp = value => ({ system: { attributes: { hp: { value } } } });
const actor = (data = {}) => makeActor({ ...hp(20), ...data });

test("items: added, removed, quantity, renamed", async () => {
  const bob = actor();
  const torch = new Item({ id: "t", name: "Torch", type: "loot", parent: bob, system: { quantity: 3 } });
  const rope = new Item({ id: "r", name: "<b>Rope</b>", type: "loot", parent: bob, system: { quantity: 1 } });
  Hooks.callAll("createItem", torch, {}, "gm");
  remove(rope);
  await wait(650);
  assert.match(messages[0].text, /^Bob Items \+1 −1 \+ Torch ×3 − &lt;b&gt;Rope&lt;\/b&gt;$/);
  messages.length = 0;

  update(torch, { system: { quantity: 2 } });
  update(torch, { name: "Lantern" });
  assert.deepEqual(await posted(), ["Bob Lantern 3 → 2 −1", "Bob Torch → Lantern"]);
});

test("items can be ignored by name and by type", async () => {
  const bob = actor();
  set("ignoredItemTypes", new Set(["loot"]));
  set("nameBlacklist", "Tor*");
  Hooks.callAll("createItem", new Item({ id: "a", name: "Rope", type: "loot", parent: bob }), {}, "gm");
  Hooks.callAll("createItem", new Item({ id: "b", name: "Torch", type: "feat", parent: bob }), {}, "gm");
  Hooks.callAll("createItem", new Item({ id: "c", name: "Sword", type: "weapon", parent: bob }), {}, "gm");
  assert.deepEqual(await posted(), ["Bob added Sword"]);
  set("ignoredItemTypes", new Set());
  set("nameBlacklist", "");
});

test("effects: only effects in action count, and expiry is a loss", async () => {
  set("trackActiveEffects", true);
  const bob = actor();
  const effect = data => ({ id: "e", type: "base", name: "Bless", active: true, disabled: false, target: bob, parent: bob, duration: {}, ...data });
  Hooks.callAll("createActiveEffect", effect({ active: false, disabled: true }), {}, "gm");
  assert.deepEqual(await posted(), []);
  const bless = effect();
  Hooks.callAll("createActiveEffect", bless, {}, "gm");
  assert.deepEqual(await posted(), ["Bob gained Bless"]);
  bless.active = false;
  update(bless, { duration: { expired: true } });
  remove(bless);
  assert.deepEqual(await posted(), ["Bob lost Bless"]);
  update(effect(), { disabled: true });
  assert.deepEqual(await posted(), ["Bob disabled Bless"]);
  set("trackActiveEffects", false);
});

test("Simplified Output leaves out the old and new value", async () => {
  set("simpleOutput", true);
  update(actor(), hp(15));
  assert.deepEqual(await posted(), ["Bob HP −5"]);
  set("simpleOutput", false);
});

test("audience: everything but player characters is an NPC", async () => {
  set("messageVisibility", "everyone");
  update(actor(), hp(15));
  update(actor({ id: "cart", name: "Cart", type: "vehicle", owners: [] }), hp(15));
  await wait(650);
  assert.deepEqual(messages.map(m => m.whisper), [[], ["gm"]]);
  messages.length = 0;
  set("messageVisibility", "gm-player");
});
