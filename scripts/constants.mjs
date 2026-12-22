// Shared constants.

export const MOD_ID = "niks-tiny-changelogs";
export const TRACKER_CONFIG_ID = `${MOD_ID}-custom-tracker-config`;

/** Longer actor names are clipped in changelog lines. */
export const MAX_NAME_CHARS = 25;

/** Changes to one actor (and its items) that follow each other within this window are reported together. */
export const COLLECT_MS = 350;

/** Changes are reported after this time at the latest, even while more keep coming in. */
export const COLLECT_MAX_MS = 1500;

/** Messages are created once no new line was queued for this long ... */
export const FLUSH_MS = 150;

/** ... or this long after the first one. */
export const FLUSH_MAX_MS = 1000;

/** HP changes of at least this many actors at once are merged into one message. */
export const MERGE_ACTORS_MIN = 3;

/** How long a player waits for the GM's client to create messages before creating them itself. */
export const QUERY_TIMEOUT_MS = 10000;
