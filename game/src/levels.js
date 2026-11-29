// levels.js — deterministic scene builders for SKYFORGE.
// Shot modes (?shot=cover|flight|bridge|build) stage a scene with the SAME
// placement calls a player uses, run the live sim a fixed number of steps,
// then freeze it for the screenshot. Nothing here is a static picture:
// every shot is real physics, mid-motion.
import { placePart } from './world.js';

function beamAt(state, x, y, angleDeg = 0, type = 'beam') {
  return placePart(state, type, x, y, (angleDeg * Math.PI) / 180);
}

// Fixed sim steps per shot (60 Hz): the scene is mid-motion when frozen.
export const SHOT_STEPS = { cover: 270, flight: 360, bridge: 150, build: 0 };

// --- cover: Quake Tower, tall tower mid-quake, leaning, beams stressed red ---
export function buildCoverScene(app) {
  app.setModeSilent('tower');
  const state = app.state;
  // A tall narrow tower on the pad (11 parts, budget 16).
  beamAt(state, 640, 636, 0);
  beamAt(state, 600, 576, 90);
  beamAt(state, 680, 576, 90);
  beamAt(state, 640, 510, 0);
  beamAt(state, 610, 450, 90);
  beamAt(state, 670, 450, 90);
  beamAt(state, 640, 384, 0);
  beamAt(state, 625, 324, 90);
  beamAt(state, 655, 324, 90);
  beamAt(state, 640, 258, 0);
  beamAt(state, 640, 240, 0, 'plank');
  app.startPlay();
}

// --- flight: Sky Launch, balloon + thruster vehicle mid-air by the flag ---
export function buildFlightScene(app) {
  app.setModeSilent('launch');
  const state = app.state;
  // Light vehicle (13 of 14 budget): one beam chassis, two balloons tied
  // close above its CENTRE (lift through the middle keeps it level), one
  // thruster jointed to each end of the beam.
  beamAt(state, 220, 628, 0);
  placePart(state, 'balloon', 200, 580, 0);
  placePart(state, 'balloon', 240, 580, 0);
  placePart(state, 'thruster', 140, 628, 0);
  placePart(state, 'thruster', 300, 628, 0);
  app.startPlay();
}

// --- bridge: Bridge the Gap, cart mid-crossing on a sagging bridge ---
export function buildBridgeScene(app) {
  app.setModeSilent('bridge');
  const state = app.state;
  // Five beams span the 600 px gap exactly (tops flush with the road at
  // y=660), pinned to the fixed anchors at both edges. 5 of 12 budget.
  // (No truss planks: a parallel chord jointed at the same points locks the
  // chain and fights the solver — the beams alone sag gently and hold.)
  beamAt(state, 410, 667, 0);
  beamAt(state, 530, 667, 0);
  beamAt(state, 650, 667, 0);
  beamAt(state, 770, 667, 0);
  beamAt(state, 890, 667, 0);
  app.startPlay();
}

// --- build: Sandbox build mode, ghost beam preview + a half-built crane ---
export function buildBuildScene(app) {
  app.setModeSilent('sandbox');
  const state = app.state;
  // A half-built crane: two vertical posts, a jib, a hanging rope + wheel.
  beamAt(state, 420, 600, 90);
  beamAt(state, 420, 480, 90);
  beamAt(state, 540, 420, 0);
  beamAt(state, 640, 420, 0);
  placePart(state, 'rope', 660, 430, 0);
  placePart(state, 'wheel', 760, 620, 0);
  beamAt(state, 880, 630, 0);
  // Ghost preview: the next beam the player is about to place.
  app.tools.mouse = { x: 760, y: 520, inside: true };
  app.tools.current = 'beam';
  app.tools.ghost = 'beam';
  app.tools.angle = 0;
}

export const SHOT_BUILDERS = {
  cover: buildCoverScene,
  flight: buildFlightScene,
  bridge: buildBridgeScene,
  build: buildBuildScene,
};
