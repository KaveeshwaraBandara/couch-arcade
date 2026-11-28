// Every Lagoon Links number in one place: tune the game here. Distances are in tiles (a lane is
// one tile wide, about a metre on a real course), times in seconds, speeds in tiles a second.

// ---------- The course ----------
export const LEVEL_H = 0.2; // how much higher one level is (a ramp climbs one level over one tile)
export const HILL_H = 0.12; // height of the bump on a hill tile
export const WALL_H = 0.16; // the wooden borders, above the felt
export const CUP_RADIUS = 0.2;
export const PIN_RADIUS = 0.025; // the flagstick in the cup
export const PIPE_RADIUS = 0.24; // a pipe's mouth

// ---------- The ball ----------
export const BALL_RADIUS = 0.1; // bigger than a real ball (5% of a lane) so it reads on a TV
export const MAX_PUTT = 7.4; // tiles a second at full power: rolls about 19 tiles on flat felt
export const MIN_POWER = 0.02; // the gentlest tap the phone sends
export const ROLL_DECEL = 1.3; // tiles/s² the felt slows the ball by (rolling resistance)
export const SAND_DECEL = 6.5; // …and a sand trap
export const DRAG = 0.03; // per second, on top (a fast ball slows a little quicker)
export const SLOPE_G = 7.0; // 5/7 of gravity: a rolling ball's pull down a slope (tiles/s² per unit of slope)
export const STOP_SPEED = 0.06; // slower than this, on a gentle enough slope, the ball stops
export const WALL_BOUNCE = 0.72; // how much speed a wooden border gives back
export const WALL_GRIP = 0.94; // and how much it keeps along the wall
export const BUMPER_BOUNCE = 1.15; // rubber bumpers kick a little
export const ROCK_BOUNCE = 0.55;
export const SUBSTEPS = 8; // physics steps per game step: a full-power ball moves 1/65 of a tile each

// ---------- The cup ----------
export const CAPTURE_SPEED = 2.0; // a ball over the middle of the cup slower than this drops in (slower across its edge)…
export const LIP_SLOW = 0.72; // …a faster one rattles over the edge and keeps this much speed
export const DROP_TIME = 0.35; // seconds for a holed ball to drop out of sight (drawing only)

// ---------- Hazards ----------
export const WATER_PENALTY = 1; // strokes added for a ball in the water
export const WATER_BACK = 1.4; // seconds before a ball in the water comes back to where it was hit from
export const PIPE_TIME = 0.7; // seconds a ball takes through a pipe

// ---------- A hole ----------
export const MAX_STROKES = 6; // not in after six putts: the ball is picked up…
export const PICKUP_SCORE = 7; // …and the hole scores seven
export const HOLE_TIME_CHOICES = [90, 60, 0]; // seconds everyone gets for a hole (0 = no limit); first is the default
export const HURRY_AT = 15; // the clock turns red with this long to go
export const INTRO_TIME = 4.2; // the fly-over before a hole ("Hole 3 · Par 3")
export const SCORECARD_TIME = 6; // the scorecard after a hole
export const HOLES_CHOICES = [9, 6, 3]; // holes in a game (lobby setting, first is the default)

// ---------- Computer players ----------
export const BOT_CHOICES = [1, 0, 2, 3, 4, 5, 7]; // first is the default
export const BOT_SKILLS = ["easy", "normal", "hard"];
export const MAX_PLAYERS = 8;

// ---------- Keyboard players ----------
// ← → (A D) turn the aim, Shift (Q) or ↓ (S) fine-tunes it; hold ↑ (W) while the power swings
// and let go to putt.
export const KEY_AIM_SPEED = 1.4; // radians a second while an aim key is held
export const KEY_FINE = 0.18; // …times this with the fine key held
export const METER_PERIOD = 1.6; // seconds for the power meter to go up and down once
