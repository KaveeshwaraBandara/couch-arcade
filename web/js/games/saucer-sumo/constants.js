// Every Saucer Sumo number in one place: tune the game here. Distances are metres, times seconds.

// ---------- The arena: hexagonal tiles in rings around the middle ----------
export const TILE = 1.0; // a tile's size: middle to corner
export const RINGS = 6; // rings 0 (the middle tile) to 5: 91 tiles, about 9 m from the middle to the edge
export const SAFE_RING = 1; // rings this far in never fall
export const COLLAPSE_START = 24; // seconds into a round before the outer ring starts to go
export const COLLAPSE_EVERY = 9; // seconds between rings
export const COLLAPSE_SPREAD = 2.2; // seconds for one ring to crumble all the way round
export const WARN_TIME = 2.4; // a tile shakes and glows red this long before it drops
export const TILE_FALL_TIME = 2.5; // seconds a dropped tile takes to fall out of sight (drawing only)

// ---------- Saucers ----------
export const SAUCER_RADIUS = 0.72;
export const ACCEL = 24; // m/s² at full stick
export const DRAG = 3.2; // per second: top speed is ACCEL / DRAG (7.5 m/s); a shove glides speed / DRAG metres
export const MASS = 1;
export const RESTITUTION = 0.75; // how bouncy saucer-on-saucer hits are…
export const POP = 0.1; // …plus a little kick so every bump feels lively
export const DASH_SPEED = 7; // m/s added in one go
export const DASH_TIME = 0.32; // seconds a dash counts as a dash (heavier, hits harder)
export const DASH_MASS = 1.4;
export const DASH_HIT = 1.1; // extra kick when a dashing saucer hits
export const DASH_COOLDOWN = 2.0;
export const BRACE_MASS = 3.2; // bracing: heavy and hard to move…
export const BRACE_ACCEL = 0.3; // …but slow
export const BRACE_MAX = 2.5; // seconds of brace in a full bar
export const BRACE_REFILL = 0.6; // bars a second while not bracing (a full bar in 1.7 s)
export const STICK_DEADZONE = 0.12;

// ---------- Falling and knock-outs ----------
export const FALL_GRAVITY = 22;
export const OUT_AFTER = 1.1; // seconds of falling before a saucer is out (and drawn far below)
export const CREDIT_TIME = 3; // a knock-out counts for whoever last hit the saucer this long ago

// ---------- Rounds ----------
export const COUNTDOWN = 3;
export const ROUND_OVER_TIME = 3.2; // the "Mia wins the round!" banner
export const MAX_ROUND = 95; // a round that's still going after this ends in a draw
export const WINS_CHOICES = [3, 2, 5]; // round wins needed to win the game (lobby setting, first is the default)
export const BOT_CHOICES = [3, 0, 1, 2, 4, 5, 7]; // computer players (lobby setting, first is the default)
export const BOT_SKILLS = ["easy", "normal", "hard"];
export const MAX_SAUCERS = 8;
export const START_RING = 4.2; // metres from the middle where saucers start, spread round a circle

// ---------- Keyboard players: extra keys beside the arrows / WASD ----------
export const KEY_EXTRA = {
  kb1: { dash: ["ShiftRight", "Slash"], brace: ["Period", "ControlRight"] },
  kb2: { dash: ["ShiftLeft", "KeyQ"], brace: ["KeyE", "KeyZ"] },
};
