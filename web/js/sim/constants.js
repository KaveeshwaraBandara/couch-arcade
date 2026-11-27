// Every gameplay number lives in this file, so the game is easy to tune in one place.
// No DOM code in sim/, so it also runs in Node tests.

export const WORLD_W = 1600;
export const WORLD_H = 900;
export const LAPS = 3;
export const HALF_WIDTH = 62; // default half road width (each track sets its own roadWidth)

export const COLORS = ["#ff5d5d", "#3fa7ff", "#ffd23f", "#3ddc84", "#c77dff", "#ff9f43", "#5ef2e6", "#ff7ac6"];
export const COLOR_NAMES = ["Red", "Blue", "Yellow", "Green", "Purple", "Orange", "Cyan", "Pink"];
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

export const COUNTDOWN_SECONDS = 3.5;
export const FINISHED_SPEED = 120; // cars that finished cruise slowly
export const END_AFTER_WINNER = 20; // seconds after the winner before the race ends anyway
