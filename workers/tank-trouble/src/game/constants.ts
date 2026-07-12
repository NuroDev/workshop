/**
 * Single tuning surface for the tank-trouble game core. Values are reasonable
 * approximations of the Flash-era original; see the request's "inspiration
 * only" note and `plans/decisions.md`.
 */

/** World units */
export const BULLET_RADIUS = 3.5;

/** Units/s */
export const BULLET_SPEED = 190;

/** Integration substeps per tick (anti-tunneling) */
export const BULLET_SUBSTEPS = 2;

/** Shell lifetime, ms */
export const BULLET_TTL_MS = 6000;

/** World units per maze cell */
export const CELL_SIZE = 64;

/** Round-start freeze, ms */
export const COUNTDOWN_MS = 3000;

/** Fraction of interior walls removed after carving */
export const EXTRA_WALL_REMOVAL_RATIO = 0.15;

/** Client ping cadence, ms */
export const HEARTBEAT_INTERVAL_MS = 30000;

/** Round-end pause, ms */
export const INTERMISSION_MS = 3000;

/** Live shells per tank */
export const MAX_LIVE_BULLETS = 5;

/** Players per room */
export const MAX_PLAYERS = 4;

export const MAZE_COLS = 9;

export const MAZE_ROWS = 7;

/** Assigned by join order */
export const PLAYER_COLORS = ['#d64541', '#2e8b57', '#3b6bd6', '#d4a017'];

/** Empty-room janitor alarm, ms */
export const ROOM_IDLE_TTL_MS = 600000;

/** Force-draw budget per round (countdown included), ms */
export const ROUND_MAX_MS = 180000;

/** Units/s forward */
export const TANK_MOVE_SPEED = 110;

/** Collision circle */
export const TANK_RADIUS = 14;

/** Units/s */
export const TANK_REVERSE_SPEED = 80;

/** Rad/s */
export const TANK_ROT_SPEED = 3.4;

/** 20 Hz fixed dt, ms */
export const TICK_MS = 50;

/** Collision + render */
export const WALL_THICKNESS = 6;
