# Nik's Tiny Change Logs

![Foundry v14.371+](https://img.shields.io/badge/Foundry-v14.371%2B-orange)
[![Latest Downloads](https://img.shields.io/github/downloads/nschoenwald/niks-tiny-changelogs/latest/module.zip?label=latest%20downloads)](https://github.com/nschoenwald/niks-tiny-changelogs/releases/latest)
[![Total Downloads](https://img.shields.io/github/downloads/nschoenwald/niks-tiny-changelogs/module.zip?label=total%20downloads)](https://github.com/nschoenwald/niks-tiny-changelogs/releases)

**Nik's Tiny Change Logs** is a lightweight Foundry VTT module that monitors changes to your actors and tokens, posting clean, concise, one-line chat messages to keep everyone informed without cluttering the chat log. 

It keeps track of health changes, currency adjustments, item inventory updates, monitors deleted chat messages, and includes specialized tracking for DnD5e mechanics like inspiration, death saves, and spell usage, as well as Mörk Borg mechanics like Omens, Powers, and Silver.

---

## Compatibility

- **Foundry VTT**: V14 (14.371 or newer)
- **System**: System-agnostic (Dedicated tracking for DnD5e 6.1.2+, PF2e, Shadowdark, Mörk Borg, Demonlord)
- **Optional**: [libWrapper](https://github.com/ruipin/fvtt-lib-wrapper) is used when active
- **Languages**: English, German and French, see [Languages](#languages).
---

## Features

### 🫀 Core Health Tracking
Automatically monitors and logs changes to:
- **HP (Health Points)**: Shows damage taken and healing received.
- **Temporary HP**: Tracks gains and losses of temp health.
- **Temp Max HP**: Logs adjustments to temporary maximum health (shown as **Max Health** in Demonlord).

The module features **Auto-Detection** for health data paths, working out of the box with `dnd5e`, `pf2e`, `shadowdark`, `demonlord`, and `morkborg`. For other systems, disable auto-detection and specify the data paths manually in the settings.

### 💰 Currency Tracking
Logs whenever an actor or container gains or loses currency (e.g., Gold, Silver, Copper). It tracks character wallet changes as well as container currency (backpacks, chests, pouches, bags of holding), including direct sheet edits, conversions, and transfers. It automatically detects the correct currency paths for `dnd5e`, `shadowdark`, `demonlord` (Gold Crowns, Silver Shillings, Copper Pennies, Bits) and `morkborg`, but can be manually configured for other systems. In `pf2e`, where coins are items, gaining, spending or removing a coin stack is reported as currency.

### 📜 How Changelog Messages Look
Every line has the same layout: an icon for what kind of thing changed and the actor on the left; on the right, what changed, its old and new value and the change itself (`HP 10 → 4 −6`). The changes of messages below each other line up, so you can scan down one column. Hovering a line shows its time to the left of the chat log (with the date for messages from an earlier day). Actor and item names are links; item previews (e.g. D&D 5e's item cards) open to the left of the sidebar.

The colour says what the change means, with five colours: green for gains, red for losses, purple for spent resources (spell slots, Hit Dice, uses), gold for currency and grey-blue for neutral changes (renames, equipping, preparing spells). Custom tracked values use their own colour.

Changes that happen together are combined: adding and removing several items, preparing several spells or gaining several effects at once (e.g. on a level-up) posts one message per actor, such as "Items +3 −4" with the added and removed items below.

### 🎒 Item & Inventory Tracking
Keep an eye on what your players pick up or consume!
- **Quantity Adjustments**: Logs when items are consumed, bought, or given away.
- **Limited Uses**: Logs when an item with limited uses spends or regains uses (D&D 5e: also the uses of an item's activities; Shadowdark: class abilities; PF2e: consumables; Demonlord: talent uses and spell castings). When using up the last charge of one of several items (e.g. one of three wands that crumble to dust) lowers the quantity, only the quantity change is shown.
- **Additions & Deletions**: Logs when an item is added to an actor or removed entirely.
- **Renaming**: Logs when an item's name is changed.

Actors that aren't characters or creatures are not tracked: dropped light sources in Shadowdark, vehicles in Demonlord, and containers and the misery tracker in Mörk Borg.

### 🗑️ Chat Moderation
When a player deletes a chat message, the module whispers a compact one-line summary to the GM(s) (who deleted what, from whom). Click it to expand the original speaker, audience, time and full content. This is perfect for keeping an eye on accidentally (or purposely) deleted rolls!

Changelog messages about a player's changes are created by the GM, so players don't own them: they can't edit or delete them, and messages meant for the GM only never reach the player's game at all. When no GM is online, players create their own changelog messages instead; **Protect Changelog Messages** (enabled by default) then still stops them from deleting or editing those entries. GMs can always delete them.

### 👕 Equip / Unequip Tracking *(disabled by default)*
Optionally logs when an item is equipped or unequipped on an actor (in Demonlord: worn or taken off). Enable this via the **Track Equip / Unequip** setting. Not available in PF2e, which tracks how an item is carried rather than whether it is equipped.

### ✨ Active Effect Tracking *(disabled by default)*
Optionally logs when Active Effects are added, removed, enabled, or disabled on an actor. Only effects that actually apply to the actor are reported, including effects transferred from its items; effects that live on an item for other purposes (e.g. a spell's effect meant for its targets, or enchantments) are ignored. Enable this via the **Track Active Effects** setting.

In D&D 5e, the Bloodied condition the system applies and removes by itself is left out unless you enable **Track Bloodied**: it changes with nearly every hit and could tell players how hurt an enemy is.

### 🛠️ Custom Tracked Values
Have a homebrew mechanic or playing a system that isn't fully supported out of the box? You can now define **Custom Tracked Values** via a dedicated submenu in the module settings.

#### How to Configure Custom Tracked Values
1. Go to the module settings and click the **Configure** button under the "Custom Tracked Values" setting to open the configuration window.
2. Click the **+** icon to add a new tracked resource.
3. Configure the following fields:
   - **Name**: The display name of the resource (e.g., `Wounds` or `Fatigue`).
   - **Path**: The exact data path on the actor (e.g., `system.attributes.fatigue.value`).
   - **Gain Msg**: The message to show when the value increases (e.g., `gained {name}`).
   - **Loss Msg**: The message to show when the value decreases (e.g., `healed {name}`).
   - **Icon**: A FontAwesome class name (e.g., `fa-solid fa-droplet`) OR use the file picker button to select an image/svg from your Foundry server!
   - **Color**: Select a custom background color for the chat message using the color picker.
4. Click **Save Changes**.

**Path check:** each path is checked against an actor while you type: a selected token's actor, otherwise your own character or a player character. The icon next to the path field shows the result; hover over it for details:
- ✅ found, with the actor's current value;
- ⚠️ not found on that actor (it may be a value only other kinds of actors have);
- ❌ a mistake that keeps the tracker from ever posting: the value isn't a number, the path is missing `system.` in front, or the value is one the system calculates (e.g. armor class) rather than stores. Calculated values never change through an update, so track the stored value they are calculated from.

You can also use the **Export Trackers** and **Import Trackers** buttons at the bottom of the window to export or import your custom tracker configurations directly without affecting other module settings.

**Formatting Placeholders:**
Your gain and loss messages can use the following placeholders to make them dynamic:
- `{name}` - The name you gave the resource.
- `{old}` - The value before the update.
- `{new}` - The new value after the update.
- `{diff}` - The absolute difference between the old and new values.

*Note: The module evaluates changes numerically. If you track a boolean property (true/false), it will be treated as `1` (true) or `0` (false). A change from false to true triggers a gain of +1.*

### 🐉 DnD5e Specific Features
The module includes deep integration with the DnD5e system (6.1.2 or newer):
- **Heroic Inspiration**: Logs when a player gains or spends Inspiration.
- **Death Saves**: Separately tracks successes and failures during tense death saving throws.
- **Spell Preparation**: Logs when a spell is prepared or unprepared from a character's spell list.
- **Spell Slots**: Tracks the expenditure and regaining of spell slots across all spell levels (1–9) and Warlock Pact Magic.
- **Hit Dice**: Logs when Hit Dice are expended or regained, displaying specific dice denominations (e.g. `d8`).
- **Experience Points**: Logs when a character gains or loses XP.
- **Class Levels**: Logs when a character gains or loses a level in a class (`Fighter level 4 → 5 +1`).
- **Exhaustion**: Logs when an actor's exhaustion level rises or falls.
- **Rest Summary**: Everything a short or long rest restores (HP, Hit Dice, spell slots, uses, …) is posted as one message per actor, e.g. "Long Rest", instead of a message per change. With Compact Messages, hover over it to see each change. A rest that changes only one thing posts that one line. Disable **Summarize Rests** for separate messages. (Nik's DnD5e Tweaks still sums up the Hit Dice rolled during a short rest in its own message.)

### 💀 Mörk Borg Specific Features
The module includes integration with the Mörk Borg system:
- **Attributes**: Logs when a characters increases or decreases an Attribute score.
- **Omens**: Logs when a character gains or spends Omens.
- **Powers**: Logs when a character uses or recovers Powers.
- **Silver**: Tracked automatically via the Currency Tracking setting.

## Configuration & Settings

You can customize the module's behavior in the settings to perfectly match your table's needs:

- **Import / Export Settings**: Back up or transfer your entire module configuration (including all feature toggles, visibility options, blacklist rules, system trackers, and custom tracker definitions) using portable JSON files.
  - Access via the **Import / Export** button in the Module Settings menu.
  - When importing, choose whether to **Replace** or **Merge** custom tracker definitions.
  - Provides a confirmation preview dialog detailing found settings before applying changes.
- **Message Style**: How changelog messages are coloured:
  - *Tinted* (default): your system's chat card with a light tint and a coloured stripe, so e.g. D&D 5e's paper texture still shows.
  - *Solid*: the line is filled with its colour, with white text.
  - *System card*: your system's chat card unchanged apart from a coloured stripe.
- **Simplified Output**: Show only the change (`+5`) instead of also showing the old and new value (`10 → 15`). Applies to new messages; Message Style and Compact Messages also change the messages already in the chat.
- **Compact Messages**: Keep each changelog message to one line; it expands on hover, keyboard focus or tap.
- **Ignored Names / Blacklist**: A flexible, free-text blacklist to prevent specific items, Active Effects, or custom resources from being reported (e.g., spammy paladin auras or utility items).
  - Supports comma-separated or newline-separated names (case-insensitive, e.g. `Aura of Protection, Torch`).
  - Supports wildcards (e.g. `Aura of *` to catch *Aura of Protection*, *Aura of Courage*, etc., or `*Aura*`).
  - Supports regular expressions (e.g. `/^aura of/i` or `/(torch|candle|lantern)/i`). Regular expressions may contain commas (e.g. `/^a{1,3}/`).
- **Message Visibility**: Control who can see changelog messages globally:
  - *GM + Owners* (Whispered strictly to GMs and the owning player(s) of the character, default)
  - *Everyone* (Public chat messages visible to all players and GMs)
  - *GM only* (Private whispers exclusively to GMs; player clients will not see logs even for actions they perform)
  - *Player only* (Whispered exclusively to non-GM players; hidden from GMs)
- **NPC Message Audience**: When Message Visibility is set to 'GM + Owners' or 'Everyone', this further refines who receives NPC changelog messages (NPCs are the system's NPC actor types: `npc` in dnd5e and pf2e, `NPC` in Shadowdark, creatures in Demonlord, creatures and followers in Mörk Borg):
  - *GM + Owners* (Whispered to GMs and any owning player(s) of the NPC, default)
  - *GM only* (Private whispers exclusively to GMs)
  - *Everyone* (Public chat messages visible to all players and GMs)
- **Feature Toggles**: You can individually enable or disable Currency Tracking, Item Changes, Deleted Message Tracking, Equip/Unequip Tracking, Active Effect Tracking, and all DnD5e-specific trackers.

### Performance
The module is built to stay out of the way during busy sessions:
- Bulk changes (level-ups, rests, dragging in many items or applying several effects at once) are posted together in a single batch instead of one chat message request per change.
- Updates that cannot affect anything tracked (for example flag-only updates written by other modules) are skipped right away.
- Module settings are cached, so they aren't looked up again on every update or chat message.

### Advanced Data Paths
If the module fails to detect your system's data structure automatically, disable **Auto-Detect HP Paths** and provide the exact system data paths for:
- HP Value Path (ex: `system.attributes.hp.value`)
- Temp HP Path (ex: `system.attributes.hp.temp`)
- Temp HP Max Path (ex: `system.attributes.hp.tempmax`)
- Currency Base Path (ex: `system.currency`)

## Compatibility
- **Foundry VTT**: V14, build 14.371 or newer.
- **Systems**: Fully supports `dnd5e` (6.1.2 or newer), `pf2e`, `shadowdark`, `demonlord`, and `morkborg` out of the box. Other systems are supported dynamically or via manual configuration.
- **[Nik's Give & Take](https://github.com/nschoenwald/niks-give-and-take)**: Items and money handed over with Give & Take aren't logged here, since Give & Take posts its own message for each transfer.

### For Module Developers
To keep a document change out of the changelog, pass `niksTinyChangelogs: { skip: true }` in the operation options, e.g. `item.update(changes, { niksTinyChangelogs: { skip: true } })` or `Item.createDocuments(data, { parent, niksTinyChangelogs: { skip: true } })`. This works for creating, updating and deleting items and Active Effects and for updating actors.

---

## Languages

🇬🇧 English · 🇩🇪 Deutsch · 🇫🇷 Français (thanks Kameleau)

Translations into other languages by native speakers are welcome as an issue or pull request.

---

## Modules by Nik

### 🧩 Nik's Tweaks
* **[Nik's Foundry Tweaks](https://github.com/nschoenwald/niks-foundry-tweaks)** – System-independent quality-of-life tweaks and the shared settings dashboard of Nik's Tweaks modules.

### 🎲 D&D 5e Specific
* **[Nik's DnD5e Tweaks](https://github.com/nschoenwald/niks-dnd5e-tweaks)** – Consolidated collection of quality-of-life enhancements and combat automation tweaks for DnD5e.
* **[Nik's Give & Take](https://github.com/nschoenwald/niks-give-and-take)** – Players hand items and money to other characters and the party, and take them from the party's stash.

### ⚔️ Combat & Token Tools
* **[Nik's Action HUD](https://github.com/nschoenwald/niks-action-hud)** – Sleek, modern canvas-docked Action HUD for quick access to attacks, spells, inventory, and utility rolls.
* **[Nik's Effects Panel](https://github.com/nschoenwald/niks-effects-panel)** – Floating panel next to the sidebar that shows the selected token's active effects, to check, disable or remove them without opening the character sheet.
* **[Nik's Token Tags](https://github.com/nschoenwald/niks-token-tags)** – Automatically numbers duplicate combatant NPCs (A, B, C…) with color-coded letter overlays.
* **[Nik's Shared NPC Initiative](https://github.com/nschoenwald/niks-shared-npc-initiative)** – Groups NPCs of the same type in combat so they share a single initiative roll.
* **[Nik's Movement Control](https://github.com/nschoenwald/niks-movement-control)** – GM controls to toggle player movement and automatically restrict/allow movement on combat start and end.
* **[Nik's Token Motion](https://github.com/nschoenwald/niks-token-motion)** – Tokens hop square by square like miniatures, lift and set down like chess pieces, or glide smoothly, and long moves no longer crawl across the map.
* **[Nik's Tiny Change Logs](https://github.com/nschoenwald/niks-tiny-changelogs)** – Compact, single-line chat messages logging token HP and Temp HP changes.

### 🎨 Visuals & Display
* **[Nik's Dynamic Roll Area](https://github.com/nschoenwald/niks-dynamic-roll-area)** – Dynamically restricts Dice So Nice 3D dice rolling area to exclude the sidebar / chat log across all screen resolutions and window sizes.

### ⚙️ Utilities & System Management
* **[Nik's Settings Locks](https://github.com/nschoenwald/niks-settings-locks)** – Soft-lock and hard-lock client settings and keybindings across all connected players.
* **[Nik's Compendium Search Tweaks](https://github.com/nschoenwald/niks-compendium-search-tweaks)** – Configure which compendium packs are included or excluded from native sidebar search.
* **[Nik's Copy Environment](https://github.com/nschoenwald/niks-copy-environment)** – Copy the list of systems, modules, and versions, and export/import game and player settings.
* **[Nik's Show & Tell](https://github.com/nschoenwald/niks-show-and-tell)** – Share popout images to chat and paste image files directly into chat messages.
* **[Nik's Zoom / Pan Options](https://github.com/nschoenwald/niks-zoom-pan-options)** – Touchpad and scroll wheel pan/zoom controls and canvas navigation enhancements.
* **[Nik's Scene Transformations](https://github.com/nschoenwald/niks-scene-transformations)** – Rotate scenes or add playable space around them, with tokens, walls, lights, tiles and regions moved along so everything stays in place.
* **[Nik's Wall Height](https://github.com/nschoenwald/niks-wall-height)** – Give walls a bottom and top elevation, so tokens, lights and sounds above or below a wall ignore it.
* **[Nik's Scene Defaults](https://github.com/nschoenwald/niks-scene-defaults)** – Set your own defaults for new scenes (grid, vision, fog, lighting, background and more), so you don't have to change them on every scene.
