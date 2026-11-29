// challenges.js — the three goals + free play for SKYFORGE.
// Each challenge: budget, setup (builds the level statics + props), win/fail
// checks read every tick while playing, and a score formula.
import { PARTS, addStatic, staticRect, spawnBurst } from './world.js';
import * as Snd from './audio.js';

const M = window.Matter;

export const CHALLENGES = {
  sandbox: {
    id: 'sandbox', name: 'Free Play', budget: Infinity,
    blurb: 'No budget, no timer. Build anything — towers, vehicles, flying machines — then press Play and watch it move, break, or fly.',
    setup() {},
  },
  bridge: {
    id: 'bridge', name: 'Bridge the Gap', budget: 12,
    blurb: 'Span the gap with 12 parts or fewer and get the load cart across. Wood is cheap, metal is strong — a sagging bridge snaps.',
    setup(state) {
      // Cut a 600 px gap in the ground: two ledges, road surface at y=660.
      const g = state.ground;
      M.Composite.remove(state.world, g);
      state.statics.splice(state.statics.indexOf(g), 1);
      const left = staticRect(state, 175, 690, 350, 60, { label: 'ground' });
      const right = staticRect(state, 1115, 690, 330, 60, { label: 'ground' });
      left.plugin.sky = { type: 'ledge', w: 350, h: 60 };
      right.plugin.sky = { type: 'ledge', w: 330, h: 60 };
      // Fixed anchor points at the gap edges: beam ends joint to these.
      // Anchors sit exactly at the beam ends (600 px apart = the chain's
      // length), so the bridge hangs nearly flat instead of sagging deep.
      // They are SENSORS (no collision): a solid anchor dot would wedge the
      // cart's wheel at the ledge seam and stall it.
      for (const ax of [350, 950]) {
        const a = M.Bodies.circle(ax, 670, 6, { isStatic: true, isSensor: true, label: 'anchor' });
        a.plugin.sky = { type: 'anchor', stress: 0, peak: 0 };
        M.Composite.add(state.world, a);
        state.parts.push(a);
      }
      // The load cart on the left ledge (wheels resting on the ledge top, y=660).
      state.cart = makeCart(state, 170, 635);
      state.gap = { leftX: 350, rightX: 950 };
    },
    win(state) { return state.cart && state.cart.chassis.position.x > 1000; },
    fail(state) {
      if (!state.cart) return false;
      const c = state.cart.chassis;
      return c.position.y > 700 || (state.time > 25 && c.position.x < 400);
    },
    score(state) {
      const used = state.spent || 0;
      return Math.max(100, 1000 - used * 40 - Math.floor(state.time) * 5);
    },
  },
  launch: {
    id: 'launch', name: 'Sky Launch', budget: 14,
    blurb: 'Build a vehicle — wheels, balloons, thrusters, any mix — and reach the flag on the high ledge. 14 parts. If it flies, it counts.',
    setup(state) {
      // High ledge on the right with a flag. The ledge is HIGH (top y=280):
      // the staged vehicle cruises up to it on a shallow climb, so the flag
      // sits where a flying vehicle naturally arrives.
      const ledge = staticRect(state, 1080, 287, 260, 26, { label: 'ledge' });
      ledge.plugin.sky = { type: 'ledge', w: 260, h: 26 };
      const support = staticRect(state, 1150, 473, 26, 360, { label: 'post' });
      support.plugin.sky = { type: 'ledge', w: 26, h: 360 };
      const flag = M.Bodies.rectangle(1000, 274, 4, 4, { isStatic: true, isSensor: true, label: 'flag' });
      flag.plugin.sky = { type: 'flag', w: 4, h: 4 };
      addStatic(state, flag);
      state.flagZone = { x: 960, y: 180, w: 220, h: 160 };
      // Launch pad marker on the ground.
      const pad = staticRect(state, 200, 652, 220, 16, { label: 'pad' });
      pad.plugin.sky = { type: 'ledge', w: 220, h: 16 };
    },
    win(state) {
      if (!state.flagZone) return false;
      const z = state.flagZone;
      return state.parts.some((b) => {
        const p = b.position;
        return p.x > z.x && p.x < z.x + z.w && p.y > z.y && p.y < z.y + z.h;
      });
    },
    fail(state) { return state.time > 30; },
    score(state) {
      const used = state.spent || 0;
      return Math.max(100, 1200 - used * 50 - Math.floor(state.time) * 8);
    },
  },
  tower: {
    id: 'tower', name: 'Quake Tower', budget: 16,
    blurb: 'Build the tallest tower you can on the pad — then survive a 10-second quake. Brace it with diagonal beams: an unbraced tower topples. When the shaking stops, at least three of your parts must still stand above the red line and over the pad.',
    setup(state) {
      const pad = staticRect(state, 640, 652, 300, 16, { label: 'pad' });
      pad.plugin.sky = { type: 'ledge', w: 300, h: 16 };
      state.quakePad = pad;
      state.quake = { t: 0, duration: 10, active: false, done: false };
      // Dashed survival zone above the pad; the red line marks the minimum height.
      const zone = M.Bodies.rectangle(640, 560, 320, 200, { isStatic: true, isSensor: true, label: 'zone' });
      zone.plugin.sky = { type: 'crown-zone', w: 320, h: 200 };
      addStatic(state, zone);
      const line = M.Bodies.rectangle(640, 530, 320, 4, { isStatic: true, isSensor: true, label: 'line' });
      line.plugin.sky = { type: 'redline', w: 320, h: 4 };
      addStatic(state, line);
    },
    // Player parts still standing above the red line, over the pad.
    standing(state) {
      return state.parts.filter((b) => {
        const s = b.plugin.sky;
        return s?.player && b.position.y < 530 && Math.abs(b.position.x - 640) < 170;
      }).length;
    },
    tallest(state) {
      let top = 660;
      for (const b of state.parts) {
        if (b.plugin.sky?.player) top = Math.min(top, b.position.y);
      }
      return top;
    },
    win(state) {
      const q = state.quake;
      if (!q || !q.done) return false;
      return CHALLENGES.tower.standing(state) >= 3;
    },
    fail(state) {
      const q = state.quake;
      if (!q || !q.done) return false;
      return !CHALLENGES.tower.win(state);
    },
    score(state) {
      const top = CHALLENGES.tower.tallest(state);
      const height = Math.max(0, 660 - top);
      return Math.round(200 + height * 4 - (state.spent || 0) * 10);
    },
  },
};

// The load cart: chassis + two wheels with axle constraints, motorised.
function makeCart(state, x, y) {
  const chassis = M.Bodies.rectangle(x, y, 56, 20, {
    friction: 0.4, density: 0.0015, label: 'cart', chamfer: { radius: 3 },
  });
  const w1 = M.Bodies.circle(x - 22, y + 14, 11, { friction: 0.9, label: 'cartwheel' });
  const w2 = M.Bodies.circle(x + 22, y + 14, 11, { friction: 0.9, label: 'cartwheel' });
  const c1 = M.Constraint.create({ bodyA: chassis, pointA: { x: -22, y: 8 }, bodyB: w1, stiffness: 1, length: 0 });
  const c2 = M.Constraint.create({ bodyA: chassis, pointA: { x: 22, y: 8 }, bodyB: w2, stiffness: 1, length: 0 });
  M.Composite.add(state.world, [chassis, w1, w2, c1, c2]);
  state.parts.push(chassis, w1, w2);
  state.joints.push(c1, c2);
  return { chassis, w1, w2 };
}

// Per-tick challenge logic while playing: cart motor, quake shaking, win/fail.
export function tickChallenge(state, mode) {
  const ch = CHALLENGES[mode];
  if (!ch) return null;
  if (mode === 'bridge' && state.cart) {
    const c = state.cart.chassis;
    // Wake the cart every tick: a slow-rolling cart falls asleep and the
    // motor force alone cannot wake it, so it would stall on the bridge.
    for (const b of [c, state.cart.w1, state.cart.w2]) {
      if (b.isSleeping) M.Sleeping.set(b, false);
    }
    // Keep the cart upright: damp any spin each tick.
    M.Body.setAngularVelocity(c, c.angularVelocity * 0.85);
    // Drive the WHEELS (not the chassis centre — pushing at ground level
    // keeps the cart from pitching) and cap the speed so it cannot launch.
    if (c.position.x < 1010 && c.position.y < 690 && c.velocity.x < 5) {
      for (const w of [state.cart.w1, state.cart.w2]) {
        M.Body.applyForce(w, w.position, { x: 0.002 * w.mass, y: 0 });
      }
    }
  }
  if (mode === 'tower' && state.quake) {
    const q = state.quake;
    if (!q.active && state.time > 0.5) { q.active = true; q.t = 0; }
    if (q.active && !q.done) {
      q.t += 1 / 60;
      // Shake the pad side to side under the tower; intensity ramps up.
      const amp = 1.5 + (q.t / q.duration) * 3.5;
      const px = 640 + Math.sin(q.t * 9) * amp;
      if (state.quakePad) M.Body.setPosition(state.quakePad, { x: px, y: state.quakePad.position.y });
      for (const b of state.parts) {
        if (b.isSleeping) M.Sleeping.set(b, false);
        M.Body.applyForce(b, b.position, {
          x: Math.sin(q.t * 9 + b.position.y * 0.01) * 0.00007 * b.mass,
          y: 0,
        });
      }
      if (q.t >= q.duration) {
        q.done = true;
        if (state.quakePad) M.Body.setPosition(state.quakePad, { x: 640, y: state.quakePad.position.y });
      }
    }
  }
  if (ch.win && ch.win(state)) return 'win';
  if (ch.fail && ch.fail(state)) return 'fail';
  return null;
}

export function partCost(type) { return PARTS[type]?.cost ?? 0; }
// Spend counted per placement group (a 7-link rope costs 1, not 7).
// Level fixtures (anchors with no player flag) are not charged.
export function spendFor(state) {
  const seen = new Set();
  let total = 0;
  for (const b of state.parts) {
    const t = b.plugin.sky?.type;
    if (!t || !PARTS[t] || !b.plugin.sky.player) continue;
    const key = t === 'rope' ? `rope:${b.plugin.sky.group}` : b.id;
    if (seen.has(key)) continue;
    seen.add(key);
    total += PARTS[t].cost;
  }
  return total;
}
