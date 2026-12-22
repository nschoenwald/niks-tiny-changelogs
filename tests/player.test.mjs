import test from "node:test";
import assert from "node:assert/strict";
import { makeActor, messages, posted, queries, start, update, wait } from "./helpers/foundry.mjs";
import { registerReply } from "../scripts/reply.mjs";

const QUERY = "niks-tiny-changelogs.createMessages";
await start("dnd5e", "player");
registerReply();
const hp = value => ({ system: { attributes: { hp: { value } } } });
const [gm, player] = game.users;

/** Answer a query as the GM's client would. */
async function asGM(data) {
  Object.assign(game, { user: { ...gm, isActiveGM: true }, userId: "gm" });
  try {
    return await CONFIG.queries[QUERY](data, { user: player });
  } finally {
    Object.assign(game, { user: player, userId: "player" });
  }
}

test("a player's changes are sent to the GM as data", async () => {
  update(makeActor(hp(20)), hp(15));
  await wait(650);
  assert.equal(messages.length, 0);
  const [{ data, options }] = queries.splice(0);
  assert.equal(options.timeout, 10000);
  assert.equal(await asGM(JSON.parse(JSON.stringify(data))), 1);
  assert.equal(messages[0].text, "Bob HP 20 → 15 −5");
  assert.deepEqual(messages[0].whisper, ["gm", "player"]);
  assert.equal(messages[0].flags.requestedBy, "player");
  messages.length = 0;
});

test("a hook on the player's client can hide a message", async () => {
  Hooks.on("preCreateChatMessage", message => (message.flags["niks-tiny-changelogs"]?.kind === "hp" && message.content.includes("Actor.hidden") ? false : undefined));
  update(makeActor({ id: "hidden", ...hp(20) }), hp(15));
  await wait(650);
  assert.equal(queries.length, 0);
});

test("the player creates the messages when the GM doesn't answer", async () => {
  const { query } = gm;
  gm.query = async () => { throw new Error("timeout"); };
  update(makeActor(hp(20)), hp(15));
  assert.deepEqual(await posted(), ["Bob HP 20 → 15 −5"]);
  gm.query = query;
});

test("the GM rejects forged entries", async () => {
  makeActor(hp(20));
  makeActor({ id: "boss", name: "Boss", owners: [] });
  const line = { actor: { n: "Faked", u: "Actor.bob" }, icon: "heart", text: "x", tone: "gain", kind: "hp" };
  const send = entry => asGM({ entries: [entry], sentAt: Date.now() });
  const one = changes => ({ type: "line", lines: [{ ...line, ...changes }] });

  assert.equal(await send(one({ actor: { u: "Actor.boss" } })), 0, "an actor the player doesn't own");
  assert.equal(await send(one({ custom: "https://evil.example/a.png" })), 0, "an unknown image");
  assert.equal(await send(one({ tone: "\"><script>" })), 0);
  assert.equal(await send(one({ color: "red;background:url(x)" })), 0);
  assert.equal(await send({ type: "group", group: "constructor", added: [], removed: [] }), 0);
  assert.equal(await send(null), 0);
  assert.equal(messages.length, 0);

  assert.equal(await send(one({ text: "<img src=x>", extra: 1 })), 1);
  assert.match(messages[0].content, /Bob/);
  assert.doesNotMatch(messages[0].content, /<img|Faked/);
  assert.equal(messages[0].flags.entry.lines[0].extra, undefined);
  messages.length = 0;
  await assert.rejects(asGM({ entries: [one({})], sentAt: Date.now() - 20000 }), /too old/);
});

test("/reply answers the last real whisper", () => {
  const whisper = (author, ids, flags = {}) => Hooks.callAll("createChatMessage", { author: { id: author }, whisper: ids, flags, isRoll: false });
  const ours = { "niks-tiny-changelogs": { isMonitorMsg: true } };
  const reply = () => Hooks.call("chatMessage", {}, "/reply hi\nthere", { user: "player", speaker: {} });

  whisper("gm", ["player"], ours);
  assert.equal(reply(), false);
  assert.equal(globalThis.lastError, "ERROR.NoTargetUsersForWhisper");

  whisper("gm", ["player"]);
  assert.equal(reply(), true, "core handles it");
  whisper("gm", ["player", "gm"], ours);
  assert.equal(reply(), false);
  const { whisper: to, content, speaker } = messages.pop();
  assert.deepEqual(to, ["gm"]);
  assert.equal(content, "hi<br>there");
  assert.equal(speaker, undefined);
  assert.equal(Hooks.call("chatMessage", {}, "hello", {}), true);
});
