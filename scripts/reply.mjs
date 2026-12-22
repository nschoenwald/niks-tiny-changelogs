// Keeps "/reply" working: core answers the last whisper received, which would usually be a changelog message.

import { MOD_ID } from "./constants.mjs";

const REPLY_PATTERN = /^\/reply\s+([\s\S]+)$/i;

/** The last whisper this user received that is not from this module. */
let lastWhisper = null;
/** Whether core's reply target is one of this module's messages. */
let coreTargetIsOurs = false;

function onCreateChatMessage(message) {
  // The same conditions as core's ChatLog##postOne
  if (!message.whisper?.includes(game.user.id) || message.isRoll) return;
  coreTargetIsOurs = Boolean(message.flags?.[MOD_ID]);
  if (!coreTargetIsOurs) lastWhisper = message;
}

/** Send a reply to the last real whisper, like core's reply command does. Leaves it to core when core has it right. */
function onChatInput(log, input, chatData) {
  const text = coreTargetIsOurs ? input.match(REPLY_PATTERN)?.[1] : null;
  if (!text) return;

  const ids = new Set(lastWhisper ? [...lastWhisper.whisper, lastWhisper.author?.id] : []);
  ids.delete(game.user.id);
  // Whispering oneself: core replies to the author even then
  if (!ids.size && lastWhisper?.author?.id === game.user.id) ids.add(game.user.id);
  const users = [...ids].map(id => game.users.get(id)).filter(Boolean);
  if (!users.length) {
    ui.notifications.error("ERROR.NoTargetUsersForWhisper", { localize: true });
    return false;
  }
  if (users.some(u => !u.isGM) && !game.user.can("MESSAGE_WHISPER")) {
    ui.notifications.error("ERROR.CantWhisper", { localize: true });
    return false;
  }

  const { speaker: _speaker, ...data } = chatData;
  ChatMessage.implementation.create({
    ...data,
    whisper: users.map(u => u.id),
    content: text.replace(/\n/g, "<br>"),
    sound: CONFIG.sounds.notification
  });
  return false;
}

export function registerReply() {
  Hooks.on("createChatMessage", onCreateChatMessage);
  Hooks.on("chatMessage", onChatInput);
}
