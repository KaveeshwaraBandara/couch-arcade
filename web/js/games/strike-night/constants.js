// Every Strike Night gameplay number lives here: tune the game in this file.
// Distances are in centimetres, like a real lane; speeds in cm per second; times in seconds.
//
// The lane, seen from above:   x runs across (0 = the middle, + = right as the bowler sees it),
//                              z runs down the lane (0 = the foul line, where the ball is let go).

// ---------- Players and game length ----------
export const MAX_BOWLERS = 6; // more players than this watch the game and bowl in the next one
export const FRAME_CHOICES = [10, 5]; // a standard game, or a quick one (the last frame has the 10th-frame bonus balls)

// ---------- The lane ----------
export const LANE_HALF = 53; // a real lane is about 105 cm wide
export const GUTTER_WIDTH = 24; // each side; past it is the kickback wall the pins bounce off
export const HEAD_PIN_Z = 1830; // foul line to the head pin: 18.3 m, like a real lane
export const PIN_SPACING = 30.5; // centre to centre (12 inches)
export const DECK_Z = HEAD_PIN_Z - 40; // the pin deck starts here: a ball past it can't fall in the gutter
export const PIT_Z = HEAD_PIN_Z + 150; // past the back row: anything here drops into the pit

// ---------- Ball ----------
export const BALL_RADIUS = 11;
export const BALL_MASS = 7; // kg; pins are much lighter, so the ball ploughs through them
export const AIM_RANGE = 40; // aim -1…1 is where the ball starts across the lane (cm from the middle)
export const MIN_SPEED = 560; // the gentlest throw (cm/s) …
export const MAX_SPEED = 980; // … and the hardest (about 35 km/h)
export const MIN_THROW = 0.15; // a throw's speed (0…1) is never less than this
export const BALL_SLOWDOWN = 18; // cm/s² of rolling friction
// Nobody lets go perfectly: each throw leaves at a slightly random angle (degrees, typical size),
// and harder throws are less accurate. That keeps a fixed throw from striking every time.
export const RELEASE_WOBBLE_SOFT = 0.25;
export const RELEASE_WOBBLE_HARD = 0.5;
// Curve ("hook"): the ball slides straight at first, then grips the drier back end of the lane
// and curves. Slower balls have longer to grip, so they curve more.
export const HOOK = 58; // cm/s² sideways at full curve, once fully gripping, at HOOK_REF_SPEED
export const HOOK_REF_SPEED = 750;
export const HOOK_START_Z = 550; // where the ball starts to grip …
export const HOOK_FULL_Z = 1350; // … and where it grips fully

// ---------- Pins ----------
export const PIN_RADIUS = 6; // a standing pin is 12 cm across at its widest
// A pin that is falling over or lying down sweeps a much wider circle (a pin is 38 cm tall):
// that's what makes one pin take out its neighbours.
export const FALLEN_PIN_RADIUS = 9;
export const PIN_MASS = 1.5;
export const TOPPLE_SPEED = 40; // a standing pin knocked faster than this falls over; slower, it just wobbles
export const PIN_FALL_TIME = 0.35; // how long a pin takes to tip over
export const PIN_FRICTION = 700; // cm/s² for a standing pin sliding on the deck
export const FALLEN_PIN_FRICTION = 230; // pins lying down skid and tumble a long way
export const BALL_PIN_BOUNCE = 0.7; // restitution: 1 = perfectly bouncy, 0 = dead
export const PIN_PIN_BOUNCE = 0.8;
export const WALL_BOUNCE = 0.55; // pins coming back off the side walls (kickbacks)
export const COLLISION_JITTER = 0.12; // radians of random wobble on each hit, so no two strikes look alike

// ---------- Simulation and pacing ----------
export const SUBSTEPS = 10; // physics sub-steps per 1/60 s: a fast ball moves ~1.6 cm each, less than a pin
export const SETTLED_SPEED = 5; // cm/s: pins slower than this count as still
export const AFTER_PIT_MIN = 0.7; // after the ball drops into the pit, wait at least this long …
export const AFTER_PIT_MAX = 2.5; // … and at most this long for the pins to settle
export const MAX_ROLL_TIME = 9; // a safety net: no throw lasts longer
export const INTRO_TIME = 1.6; // "Sam's turn" before the ball can be thrown (it can be thrown early)
export const RESULT_TIME = 2.2; // how long STRIKE! / SPARE! / 7 pins stays up
export const SKIP_AWAY_AFTER = 8; // a bowler whose phone dropped loses this frame after this long
export const KEY_AIM_SPEED = 1.1; // aim units per second while a keyboard player holds ← or →
export const KEY_METER_PERIOD = 1.4; // seconds for a keyboard player's power meter to go up and down
export const KEY_CURVE = 0.6; // curve from holding ← or → as a keyboard player lets go
