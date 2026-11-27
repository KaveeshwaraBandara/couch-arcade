// Every gameplay number lives in this file, so the game is easy to tune in one place.
// No DOM code in sim/, so it also runs in Node tests.

export const WORLD_W = 1600;
export const WORLD_H = 900;
export const LAPS = 3;
export const HALF_WIDTH = 62; // default half road width (each track sets its own roadWidth)

// Player colours: the Okabe–Ito set, which stays apart for most kinds of colour blindness, made a
// little brighter for dark screens (and white instead of its black). Each colour also has a player
// number (its index + 1), shown on cars, cards and phones, for anyone who can't tell two apart.
export const COLORS = ["#e8632b", "#3a8ee0", "#f0e442", "#14b386", "#d683b2", "#e69f00", "#63c3f2", "#f2f2f2"];
export const playerNumber = (color) => (color % COLORS.length) + 1;
export const CAR_MODELS = 5; // car shapes players can pick from (assets/cars/car_1…5.png)
export const AUTO_START_SECONDS = 3; // lobby: start this long after every phone player is ready

export const MAX_SPEED = 330;
export const OFFROAD_SPEED = 140;
export const ACCEL = 260;
export const TURN_RATE = 2.8; // radians per second at full steer
export const BOOST_SPEED = 520;
export const BOOST_TIME = 1.2;
export const BOOST_COOLDOWN = 4;
export const CAR_R = 16;

// ---------- Pedals (phones with the gamepad layout send them; bots and keyboards use auto gas) ----------
// A car with no throttle value (null) drives with automatic throttle, as before.
export const BRAKE_DECEL = 620; // world units per second², at full brake
export const COAST_DECEL = 90; // slowing down with no throttle and no brake
export const REVERSE_SPEED = 90; // holding brake while stopped backs up this fast (to get off a wall)

// ---------- Rain (chosen by the host): less grip and a little less top speed ----------
export const WET_GRIP = 0.85;
export const WET_SPEED = 0.95;

// ---------- Walls: a barrier a little way outside the road on both sides ----------
// Cars can run wide onto the grass, but not drive away from the track. (The 3D view draws its
// barriers at the same distance, except where they would cross another part of the road.)
export const WALL_MARGIN = 46; // world units beyond the road edge
export const WALL_SLOW = 0.75; // a car that hits the wall keeps this much of its speed

// "Sliding" is a visual flag (tyre smoke, skid marks): steering hard while going fast.
export const SLIDE_STEER = 0.7;
export const SLIDE_SPEED = 200;
// After a bump is reported, the same car doesn't report another for this long (stops a
// scrape from sending 60 buzzes a second to the phones).
export const BUMP_COOLDOWN = 0.3;
export const BUMP_MIN_PUSH = 3; // overlap (world units) that counts as a real knock

// ---------- Drifting: hold BOOST while steering hard at speed ----------
export const DRIFT_STEER = 0.7; // steering past this (of full lock) starts a drift
export const DRIFT_MIN_SPEED = 220;
export const DRIFT_TURN = 1.2; // the car's nose turns this much faster than normal…
export const DRIFT_GRIP = 2.2; // …while its direction of travel catches up this slowly (per second)
export const DRIFT_SPEED_FACTOR = 0.95; // a little slower while sliding
export const DRIFT_LEVELS = [1, 2, 3]; // seconds of drifting for a level 1, 2, 3 mini-boost
export const DRIFT_BOOST_TIME = [0.5, 0.85, 1.25]; // how long each level's mini-boost lasts

// ---------- Slipstream: tuck in close behind another car for extra top speed ----------
export const SLIP_RANGE = 120; // how far behind the car in front you can be
export const SLIP_WIDTH = 34; // how far to the side of its line you can be
export const SLIP_ANGLE = 0.45; // radians (~25°): you must be pointing roughly the same way
export const SLIP_DELAY = 0.7; // seconds in the slipstream before the bonus starts
export const SLIP_RAMP = 0.6; // seconds for the bonus to build to its full size
export const SLIP_BONUS = 0.08; // +8% top speed at most

// ---------- Power-ups ----------
export const ITEMS = ["shield", "oil", "rocket", "magnet"];
// Chance of each item, by race position: [leader, middle of the pack, last]. Cars behind get
// more of the items that help them catch up.
export const ITEM_WEIGHTS = {
  shield: [3, 2, 1],
  oil: [4, 2, 1],
  rocket: [0, 3, 4],
  magnet: [1, 2, 3],
};
export const ITEM_PICKUP = 30; // how close a car has to get to an item box
export const ITEM_RESPAWN = 4; // seconds before a collected box comes back
export const SHIELD_TIME = 8; // seconds a shield lasts (it also breaks after blocking one hit)
export const OIL_LIFE = 15; // seconds an oil slick stays on the track
export const OIL_RADIUS = 30; // how close counts as driving over it
export const OIL_BEHIND = 36; // dropped this far behind the car
export const OIL_SAFE = 0.8; // seconds the car that dropped it can't hit its own oil
export const SPIN_TIME = 0.9; // a hit car spins all the way round in this long…
export const SPIN_SLOW = 0.45; // …and keeps this fraction of its speed
export const ROCKET_SPEED = 480; // faster than a car (330), slower than a boost (520)
export const ROCKET_TURN = 1.8; // radians per second: swerve hard ~0.7 s before it hits and it misses
export const ROCKET_LIFE = 4;
export const ROCKET_HIT = 24;
export const MAGNET_TIME = 1.6;
export const MAGNET_RANGE = 650; // the car ahead has to be this close to be pulled toward
export const MAGNET_PULL = 150; // world units per second toward that car
export const MAGNET_BONUS = 0.12; // and +12% top speed while it pulls

// ---------- Catch-up: a little extra top speed for cars far behind the leader ----------
export const CATCH_UP = { off: 0, low: 0.05, high: 0.12 }; // most extra top speed, per setting
export const CATCH_UP_FULL_GAP = 0.5; // laps behind the leader for the full bonus

// ---------- AI drivers (bots fill empty grid slots; they run on the host only) ----------
export const BOT_NAMES = ["Dash", "Volt", "Nova", "Zippy", "Comet", "Pip", "Turbo", "Blip"];
export const MAX_CARS = 8;
export const BOT_SKILLS = {
  //        top speed  look ahead  wobble  reaction (s)  drifts  item delay (s)   boosts per s on straights
  easy: { speed: 0.88, lookahead: 14, wobble: 0.22, reaction: 0.22, drifts: false, itemDelay: [2.5, 6], boostRate: 0.15 },
  medium: { speed: 0.95, lookahead: 18, wobble: 0.1, reaction: 0.12, drifts: false, itemDelay: [1.2, 3], boostRate: 0.35 },
  hard: { speed: 1.0, lookahead: 22, wobble: 0.03, reaction: 0.06, drifts: true, itemDelay: [0.4, 1.2], boostRate: 0.8 },
};

export const COUNTDOWN_SECONDS = 3.5;
export const FINISHED_SPEED = 120; // cars that finished cruise slowly
export const END_AFTER_WINNER = 20; // seconds after the winner before the race ends anyway
