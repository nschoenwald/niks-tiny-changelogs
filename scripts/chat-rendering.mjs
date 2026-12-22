// How changelog messages look in the chat log: markup from the stored entry, styling, scrolling and tooltips.

import { MOD_ID } from "./constants.mjs";
import { TONES, renderEntry } from "./entries.mjs";
import { getSetting, getWorldBool } from "./settings.mjs";

// Messages from before 14.17.0 stored a CSS class per kind of change instead of a tone
const LEGACY_TONES = {
  "tiny-monitor-gain": "gain", "tiny-monitor-loss": "loss",
  "tiny-monitor-temp": "neutral", "tiny-monitor-tempmax": "neutral",
  "tiny-monitor-currency-gain": "currency", "tiny-monitor-currency-loss": "currency",
  "tiny-monitor-spellslot-expend": "spend", "tiny-monitor-spellslot-regain": "gain",
  "tiny-monitor-spellprep": "neutral", "tiny-monitor-inspiration": "gain",
  "tiny-monitor-hitdice-expend": "spend", "tiny-monitor-hitdice-regain": "gain",
  "tiny-monitor-item-inc": "gain", "tiny-monitor-item-dec": "loss", "tiny-monitor-item": "neutral",
  "tiny-monitor-equip": "neutral", "tiny-monitor-unequip": "neutral",
  "tiny-monitor-effect-add": "gain", "tiny-monitor-effect-remove": "loss",
  "tiny-monitor-effect-enable": "gain", "tiny-monitor-effect-disable": "loss",
  "tiny-monitor-xp-gain": "gain", "tiny-monitor-xp-loss": "loss",
  "tiny-monitor-ability-gain": "gain", "tiny-monitor-ability-loss": "loss",
  "tiny-monitor-omens-gain": "gain", "tiny-monitor-omens-loss": "spend",
  "tiny-monitor-custom": "custom"
};

/** Whether a changelog message is kept from this user although their client received it. */
function shouldHideMessage(message) {
  const whisper = message.whisper ?? [];

  if (whisper.length > 0 && !whisper.includes(game.user.id)) {
    // Non-GMs who are not in the whisper list should never see the message. Only reaches a player who created
    // it themselves (no GM online, or messages from before 14.16.0).
    if (!game.user.isGM) return true;

    // GMs shouldn't see it if visibility is strictly "Player only"
    const visibility = getSetting("messageVisibility", "gm-player") ?? "gm-player";
    if (visibility === "player") return true;
  }

  return false;
}

/**
 * Give a line from before 14.17.0 the current structure, so it lays out like new lines (icon gap).
 * Old lines are either `<i> <span.tm-actor> <span.tm-text>` or, for items and effects, `<i> link text` without spans.
 */
function upgradeLegacyLine(line) {
  if (line.querySelector(":scope > .tm-icon")) return;
  line.classList.remove("tm-multiline");
  const wrap = (cls, nodes) => {
    const span = document.createElement("span");
    span.className = cls;
    span.append(...nodes);
    return span;
  };
  const icon = line.querySelector(":scope > i");
  if (icon) icon.replaceWith(wrap("tm-icon", [icon.cloneNode(true)]));
  if (line.querySelector(":scope > .tm-text")) return;

  // Unstructured line: the first link is the actor, everything after it is the text
  const nodes = [...line.childNodes].filter(n => !(n instanceof Element && n.classList.contains("tm-icon")));
  const actorIndex = nodes.findIndex(n => n instanceof Element && n.matches("a.content-link"));
  const actor = actorIndex >= 0 ? nodes[actorIndex] : null;
  const rest = actor ? nodes.slice(actorIndex + 1) : nodes;
  if (actor) line.append(" ", wrap("tm-actor", [actor]));
  line.append(" ", wrap("tm-text", rest));
  for (const node of nodes.slice(0, Math.max(actorIndex, 0))) node.remove();
}

/** A message's time ("08:19"), with the date for messages from an earlier day. */
function formatTime(timestamp) {
  const date = new Date(timestamp);
  const time = date.toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" });
  if (date.toDateString() === new Date().toDateString()) return time;
  return `${date.toLocaleDateString()} ${time}`;
}

const MESSAGE_STYLES = new Set(["tinted", "solid", "accent"]);

/** The Message Style setting; how changelog lines are coloured. */
function getMessageStyle() {
  const style = getSetting("messageStyle", "tinted");
  return MESSAGE_STYLES.has(style) ? style : "tinted";
}

function applyMonitorStyling(message, html) {
  const li = html.closest(".chat-message") ?? html;
  if (message.getFlag(MOD_ID, "kind") === "chat-delete") {
    li.classList.add("tm-deleted");
    return;
  }
  if (!message.getFlag(MOD_ID, "isMonitorMsg")) return;

  if (shouldHideMessage(message)) {
    li.classList.add("tm-hidden");
    return;
  }

  li.classList.add("tiny-monitor-msg", `tm-style-${getMessageStyle()}`);
  const tone = message.getFlag(MOD_ID, "tone");
  li.dataset.tone = TONES.has(tone) ? tone : (LEGACY_TONES[message.getFlag(MOD_ID, "cls")] ?? "neutral");
  const customColor = message.getFlag(MOD_ID, "customColor");
  if (customColor) li.style.setProperty("--tm-tone", customColor);
  if (getWorldBool("compactMessages", true)) li.classList.add("tm-compact");

  const line = li.querySelector(".tiny-monitor-line");
  if (line) upgradeLegacyLine(line);

  // Time as a tooltip left of the chat log (see patchTooltipAnchor), so it takes no room in the line. Links without a
  // direction of their own open their tooltips to the left as well.
  if (message.timestamp) {
    li.dataset.tooltipText = formatTime(message.timestamp);
    li.dataset.tooltipDirection = "LEFT";
  }

  // Merged messages open on keyboard focus as well as on hover
  if (li.querySelector(".tm-rows")) li.tabIndex = 0;

  // Actor links would only show their type ("Character Actor") as a tooltip, which dnd5e restyles into unreadable
  // dark-on-dark text. Without data-tooltip core shows none; the aria-label stays for screen readers. Item links keep
  // theirs (dnd5e shows an item preview).
  for (const link of li.querySelectorAll('a.content-link[data-type="Actor"]')) delete link.dataset.tooltip;
}

/** Changelog messages currently shown in the main window and detached chat windows. */
function getShownMessages() {
  return foundry.applications.detached.querySelectorAll("li.chat-message.tiny-monitor-msg");
}

/** Apply the Message Style and Compact Messages settings to changelog messages already shown. */
function restyleShownMessages() {
  const style = getMessageStyle();
  const compact = getWorldBool("compactMessages", true);
  for (const li of getShownMessages()) {
    li.classList.remove(...[...li.classList].filter(cls => cls.startsWith("tm-style-")));
    li.classList.add(`tm-style-${style}`);
    li.classList.toggle("tm-compact", compact);
  }
}

/** Render the changelog messages already shown again, for a setting that changes their content. */
function rerenderShownMessages() {
  const ids = new Set([...getShownMessages()].map(li => li.dataset.messageId));
  for (const id of ids) {
    const message = game.messages.get(id);
    if (message?.getFlag(MOD_ID, "entry")) ui.chat.updateMessage(message);
  }
}

/** Update shown messages when a setting that changes their look is saved (world settings: on every client). */
function onStyleSettingChange(setting) {
  if ([`${MOD_ID}.messageStyle`, `${MOD_ID}.compactMessages`].includes(setting?.key)) restyleShownMessages();
  else if (setting?.key === `${MOD_ID}.simpleOutput`) rerenderShownMessages();
}

/**
 * Render changelog messages from their stored entry, in this client's language and with the current settings. The
 * stored content is only used without this module, and for messages from before 14.24.0.
 */
function patchMessageContent() {
  wrapMethod("CONFIG.ChatMessage.documentClass.prototype.renderHTML", function (wrapped, ...args) {
    const entry = this.flags?.[MOD_ID]?.entry;
    if (entry) {
      try {
        this.content = renderEntry(entry);
      } catch (err) {
        console.warn(`[${MOD_ID}] Could not render changelog message ${this.id}, showing its stored text:`, err);
      }
    }
    return wrapped(...args);
  });
}

/**
 * Wrap a core method: through libWrapper when it is active, otherwise directly. The wrappers only adjust arguments or
 * the result for changelog messages and call the original, so other wrappers of the same method keep working.
 * @param {string} path  Dotted path of the method from globalThis
 * @param {(wrapped: Function, ...args) => *} wrapper
 */
function wrapMethod(path, wrapper) {
  if (game.modules.get("lib-wrapper")?.active && globalThis.libWrapper) {
    globalThis.libWrapper.register(MOD_ID, path, wrapper, "WRAPPER");
    return;
  }
  const split = path.lastIndexOf(".");
  const owner = foundry.utils.getProperty(globalThis, path.slice(0, split));
  const name = path.slice(split + 1);
  const original = owner?.[name];
  if (typeof original !== "function") return;
  owner[name] = function (...args) {
    return wrapper.call(this, original.bind(this), ...args);
  };
}

/**
 * Core always scrolls to the bottom for messages authored by the current user, which yanks the chat down
 * when someone scrolled up to click a damage button. For changelog messages, only scroll if already at the bottom.
 */
function patchChatScroll() {
  wrapMethod("foundry.applications.sidebar.tabs.ChatLog.prototype.postOne", function (wrapped, message, options = {}) {
    if (options.scroll === undefined && message?.flags?.[MOD_ID] && !this.isAtBottom) {
      options = { ...options, scroll: false };
    }
    return wrapped(message, options);
  });
}

/**
 * Tooltips that open to the left of a link (e.g. dnd5e's item previews) or of a changelog message (its time) cover the
 * chat log. For those, anchor them to the left edge of the sidebar (or chat popout) instead; the vertical position
 * still follows the link or message.
 */
function patchTooltipAnchor() {
  wrapMethod("foundry.helpers.interaction.TooltipManager.prototype._setAnchor", function (wrapped, direction) {
    const container = this.element?.closest?.(".tiny-monitor-msg")?.closest("#sidebar, .chat-popout, #chat-notifications");
    const result = wrapped(direction);
    if (!container || direction !== this.constructor.TOOLTIP_DIRECTIONS.LEFT) return result;
    const pad = this.constructor.TOOLTIP_MARGIN_PX;
    const link = this.element.getBoundingClientRect();
    const { innerWidth } = this.tooltip.ownerDocument.defaultView;
    return this._setStyle({
      textAlign: "left",
      right: innerWidth - container.getBoundingClientRect().left + pad,
      top: link.top + (link.height / 2) - (this.tooltip.offsetHeight / 2)
    });
  });
}

export function registerChatRendering() {
  Hooks.on("renderChatMessageHTML", applyMonitorStyling);
  // Registered after the settings cache hooks (settings.mjs, at import), so the cache is already cleared here
  Hooks.on("createSetting", onStyleSettingChange);
  Hooks.on("updateSetting", onStyleSettingChange);
  patchChatScroll();
  patchTooltipAnchor();
  // The system has set its message class by then, and no message is rendered yet
  Hooks.once("setup", patchMessageContent);
}
