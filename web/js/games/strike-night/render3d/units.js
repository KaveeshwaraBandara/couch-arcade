// From the game's lane coordinates to the 3D world, and the alley's layout in metres.
//
// The game works in centimetres with x across the lane (+ = the bowler's right), y up and z down
// the lane from the foul line. three.js cameras look along −Z, so the 3D world uses metres with
// X = x, Y = y and Z = −z: the pins are at Z ≈ −18.3 and the bowler stands at Z > 0.
import * as THREE from "three";
import { LANE_HALF, GUTTER_WIDTH, HEAD_PIN_Z, DECK_END_Z, KICKBACK_FROM_Z, PIT_LENGTH } from "../constants.js";

export const M = 0.01;
export const LH = LANE_HALF * M; // half the lane's width
export const OUTER = (LANE_HALF + GUTTER_WIDTH) * M; // outer edge of a gutter
export const CAP = 0.15; // the capping between two lanes' gutters
export const PITCH = OUTER * 2 + CAP; // lane centre to lane centre
export const HEAD = -HEAD_PIN_Z * M;
export const DECK_END = -DECK_END_Z * M;
export const KICK_FROM = -KICKBACK_FROM_Z * M;
export const PIT_END = DECK_END - PIT_LENGTH * M;
export const APPROACH = 4.6; // the run-up behind the foul line (15 ft)
export const LANES = [-2, -1, 0, 1, 2]; // ours is 0; two more on each side make it a real centre
export const MASK_Z = HEAD + 1.25; // the front of the masking unit over the pins
export const MASK_BOTTOM = 0.95;
export const MASK_TOP = 2.75;

// A point on the lane (cm) → a THREE.Vector3 (m).
export const toWorld = (x, y, z, out = new THREE.Vector3()) => out.set(x * M, y * M, -z * M);

// The physics engine's rotations are in the game's coordinates. Flipping z mirrors the world, so
// a rotation's x and y parts change sign (the axis is reflected, the angle stays).
export const toQuat = (q, out = new THREE.Quaternion()) => out.set(-q[0], -q[1], q[2], q[3]);
