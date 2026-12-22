import test from "node:test";
import assert from "node:assert/strict";
import { makeActor, messages, posted, set, start, update, wait } from "./helpers/foundry.mjs";
import { getExpiredMessageIds } from "../scripts/cleanup.mjs";

const adapter = await start("some-system");
const { checkTrackerPath } = await import("../scripts/custom-tracker-config.mjs");

test("custom tracked values and manual paths", async () => {
  set("autoDetectPaths", false);
  set("hpPath", "system.life");
  set("customTrackers", [{ name: "Wounds", path: "system.wounds", msgGain: "gained {diff} {name} ($&)", color: "#ff0000", icon: "icons/a.svg" }]);
  const bob = makeActor({ system: { life: 0.1, wounds: 1 } });
  update(bob, { system: { life: 0.1 + 0.2, wounds: 3 } });
  await wait(650);
  assert.deepEqual(messages.map(m => m.text), ["Bob HP 0.1 → 0.3 +0.2", "Bob gained 2 Wounds ($&amp;) 1 → 3 +2"]);
  assert.equal(messages[1].flags.customColor, "#ff0000");
  assert.match(messages[1].content, /src="icons\/a\.svg"/);
  messages.length = 0;
});

test("unowned actors of unknown systems count as NPCs", () => {
  assert.equal(adapter.isNpc({ type: "hero", hasPlayerOwner: true }), false);
  assert.equal(adapter.isNpc({ type: "monster", hasPlayerOwner: false }), true);
  assert.equal(adapter.isNpc({ type: "npc", hasPlayerOwner: true }), true);
});

test("the path check only warns about empty fields", () => {
  const bob = makeActor({ system: { empty: null, text: "abc", number: 2 } });
  assert.equal(checkTrackerPath("system.empty", bob).status, "warn");
  assert.equal(checkTrackerPath("system.text", bob).status, "error");
  assert.equal(checkTrackerPath("system.number", bob).status, "ok");
  assert.equal(checkTrackerPath("number", bob).status, "error");
});

test("only old changelog messages are cleaned up", () => {
  const day = 24 * 60 * 60 * 1000;
  const ours = { "niks-tiny-changelogs": { isMonitorMsg: true } };
  const list = [
    { id: "old", timestamp: 0, flags: ours },
    { id: "new", timestamp: 9 * day, flags: ours },
    { id: "other", timestamp: 0, flags: {} },
    { id: "notice", timestamp: 0, flags: { "niks-tiny-changelogs": { kind: "chat-delete" } } }
  ];
  assert.deepEqual(getExpiredMessageIds(list, 5, 10 * day), ["old"]);
  assert.deepEqual(getExpiredMessageIds(list, 0, 10 * day), []);
});

test("nothing is left to post", async () => assert.deepEqual(await posted(), []));
