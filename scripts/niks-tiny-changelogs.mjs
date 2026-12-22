// Nik's Tiny Change Logs for Foundry VTT
// Posts one-line chat messages for actor, item and effect changes.
// System-specific data is read through the active system's adapter (scripts/systems/).

import { MOD_ID } from "./constants.mjs";
import { registerSettings, migrateSettings } from "./settings.mjs";
import { initAdapter } from "./systems/index.mjs";
import { registerMessages } from "./messages.mjs";
import { registerChatRendering } from "./chat-rendering.mjs";
import { registerActorTracking } from "./trackers/actor.mjs";
import { registerItemTracking } from "./trackers/item.mjs";
import { registerEffectTracking } from "./trackers/effects.mjs";
import { collector } from "./trackers/report.mjs";
import { registerChatModeration } from "./chat-moderation.mjs";
import { registerReply } from "./reply.mjs";
import { deleteOldMessages } from "./cleanup.mjs";

Hooks.once("init", () => {
  const adapter = initAdapter(game.system.id);
  registerSettings(adapter);
  adapter.registerHooks();
  registerMessages();
  registerChatRendering();
  registerActorTracking(collector);
  registerItemTracking(collector);
  registerEffectTracking(collector);
  registerChatModeration();
  registerReply();
  console.log(`[${MOD_ID}] Initialized.`);
});

Hooks.once("ready", async () => {
  if (game.user.isGM) await migrateSettings();
  try {
    await deleteOldMessages();
  } catch (err) {
    console.error(`[${MOD_ID}] Failed to delete old changelog messages:`, err);
  }
});
