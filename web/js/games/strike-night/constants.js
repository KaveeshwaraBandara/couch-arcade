// Every Strike Night gameplay number lives here: tune the game in this file.
// Distances are in centimetres, like a real lane; speeds in cm per second; times in seconds;
// masses in kg. (The physics engine works in metres: sim/lane-physics.js converts.)
//
// The lane:   x runs across (0 = the middle, + = right as the bowler sees it),
//             y is height above the lane, z runs down the lane (0 = the foul line).

// ---------- Players and game length ----------
export const MAX_BOWLERS = 6; // more players than this watch the game and bowl in the next one
export const FRAME_CHOICES = [10, 5]; // a standard game, or a quick one (the last frame has the 10th-frame bonus balls)

// ---------- The lane (real measurements) ----------
export const LANE_HALF = 53; // a lane is 41.5 in (105.4 cm) wide
export const GUTTER_WIDTH = 24; // each side (9.25 in)
export const GUTTER_DEPTH = 6; // how far the bottom of the gutter is below the lane
export const HEAD_PIN_Z = 1829; // foul line to the head pin: 60 ft
export const PIN_SPACING = 30.48; // centre to centre (12 in)
export const DECK_Z = HEAD_PIN_Z - 40; // where the pin deck starts (a ball past it can't drop into the gutter early)
export const DECK_END_Z = HEAD_PIN_Z + 86.8; // the back edge of the pin deck (34 3/16 in behind the head pin)
export const PIT_DEPTH = 40; // the pit floor, below the lane
export const PIT_LENGTH = 110; // from the deck edge to the cushion at the back
export const KICKBACK_FROM_Z = HEAD_PIN_Z - 230; // the tall side boards beside the pins start here
export const KICKBACK_HEIGHT = 62;
export const DIVIDER_HEIGHT = 6; // the low capping between lanes, before the kickbacks
export const MASKING_HEIGHT = 92; // the bottom edge of the masking unit over the pins (stops flying pins)

// ---------- Ball ----------
export const BALL_RADIUS = 10.9; // 8.6 in across
export const BALL_MASS = 6.8; // kg (a 15 lb ball)
export const AIM_RANGE = 40; // aim -1…1 is where the ball is let go across the lane (cm from the middle)
export const MIN_SPEED = 560; // the gentlest throw (cm/s, about 20 km/h) …
export const MAX_SPEED = 960; // … and the hardest (about 35 km/h)
export const MIN_THROW = 0.15; // a throw's speed (0…1) is never less than this
export const BALL_SLOWDOWN = 0.05; // linear damping: lane friction and air slow a rolling ball a little
// Nobody lets go perfectly: each throw leaves at a slightly random angle (degrees, typical size),
// and harder throws are less accurate. That keeps a fixed throw from striking every time.
export const RELEASE_WOBBLE_SOFT = 0.22;
export const RELEASE_WOBBLE_HARD = 0.45;
// Curve ("hook"): the ball skids straight on the oiled front of the lane, then grips the drier
// back end and curves. Slower balls have longer to grip, so they curve more.
export const HOOK = 62; // cm/s² sideways at full curve, once fully gripping, at HOOK_REF_SPEED
export const HOOK_REF_SPEED = 750;
export const HOOK_START_Z = 600; // where the ball starts to grip (the oil pattern ends around here) …
export const HOOK_FULL_Z = 1350; // … and where it grips fully

// ---------- Pins (a regulation pin) ----------
export const PIN_HEIGHT = 38.1; // 15 in
export const PIN_MASS = 1.53; // kg (3 lb 6 oz)
// The pin's outline: [height, radius] in cm from its base up. Used for both its collision shape
// and its 3D model, so what you see is what the ball hits.
export const PIN_PROFILE = [
  [0, 2.58], [0.6, 3.05], [2.5, 4.35], [5.7, 5.45], [8.6, 5.98], [11.43, 6.05], [14.5, 5.8],
  [17.5, 5.0], [20.5, 3.92], [23.5, 2.88], [25.5, 2.42], [27.6, 2.28], [30.0, 2.55], [32.5, 3.05],
  [34.3, 3.22], [35.8, 3.0], [37.0, 2.3], [37.8, 1.3], [38.1, 0],
];
export const PIN_NECK = 25.5; // the collision shape is two convex parts that meet here
export const STANDING_TILT = 12; // degrees: a pin leaning more than this (or off the deck) counts as down
export const KNOCKED_TILT = 20; // degrees: the moment a pin counts as hit, for sounds and buzzes

// ---------- Contact (how bouncy and grippy things are) ----------
// (Two things touching use the average of their numbers.)
export const FRICTION = { lane: 0.5, gutter: 0.2, pin: 0.45, ball: 0.12, wall: 0.25, pit: 0.8 };
export const BOUNCE = { lane: 0.15, gutter: 0.1, pin: 0.5, ball: 0.38, wall: 0.15, pit: 0.05 };
// Energy a tumbling pin loses (scuffing on the deck and other pins): more means shorter pin action.
export const PIN_DAMPING = { move: 0.4, turn: 0.6 };

// ---------- Simulation and pacing ----------
export const PHYSICS_STEPS = 4; // physics steps per 1/60 s game step (240 Hz: a fast ball moves 4 cm a step)
export const SETTLED_SPEED = 3; // cm/s: pins slower than this (and barely turning) count as still
export const AFTER_PIT_MIN = 0.9; // after the ball drops into the pit, wait at least this long …
export const AFTER_PIT_MAX = 3.2; // … and at most this long for the pins to settle
export const MAX_ROLL_TIME = 10; // a safety net: no throw lasts longer
export const INTRO_TIME = 1.6; // "Sam's turn" before the ball can be thrown (it can be thrown early)
export const RESULT_TIME = 2.4; // how long STRIKE! / SPARE! / 7 pins stays up
export const SKIP_AWAY_AFTER = 8; // a bowler whose phone dropped loses this frame after this long
export const SLOW_MO = 0.4; // game speed for a moment as the ball hits the pins (host only, for drama)
export const SLOW_MO_TIME = 0.55; // seconds of that (real time)
export const KEY_AIM_SPEED = 1.1; // aim units per second while a keyboard player holds ← or →
export const KEY_METER_PERIOD = 1.4; // seconds for a keyboard player's power meter to go up and down
export const KEY_CURVE = 0.6; // curve from holding ← or → as a keyboard player lets go
