// Numbers that define the world and how cars handle. No DOM code in sim/, so it also runs in Node tests.

export const WORLD_W = 1600;
export const WORLD_H = 900;
export const LAPS = 3;
export const HALF_WIDTH = 62; // half the road width, in world units

export const COLORS = ["#ff5d5d", "#3fa7ff", "#ffd23f", "#3ddc84", "#c77dff", "#ff9f43", "#5ef2e6", "#ff7ac6"];

export const MAX_SPEED = 330;
export const OFFROAD_SPEED = 140;
export const ACCEL = 260;
export const TURN_RATE = 2.8; // radians per second at full steer
export const BOOST_SPEED = 520;
export const BOOST_TIME = 1.2;
export const BOOST_COOLDOWN = 4;
export const CAR_R = 16;

export const COUNTDOWN_SECONDS = 3.5;
export const FINISHED_SPEED = 120; // cars that finished cruise slowly
export const END_AFTER_WINNER = 20; // seconds after the winner before the race ends anyway
