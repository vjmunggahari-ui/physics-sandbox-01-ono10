// world.js — physics world for SKYFORGE: engine, materials, part factories,
// stress + snapping, particles, screen shake. Built on vendored matter-js.
import { clamp, mulberry32 } from './util.js';
import * as Snd from './audio.js';

const M = window.Matter;
export const W = 1280;          // playfield width (canvas px = world px)
export const H = 720;           // playfield height
export const GROUND_Y = 660;    // top surface of the ground
export const GRID = 20;         // placement grid snap

// Part catalogue: cost, size, material. Costs feed the challenge budgets.
export const PARTS = {
  beam:     { name: 'Beam',    cost: 1, w: 120, h: 14, kind: 'wood',   key: '1' },
  plank:    { name: 'Plank',   cost: 2, w: 120, h: 14, kind: 'metal',  key: '2' },
  wheel:    { name: 'Wheel',   cost: 2, w: 36, h: 36, kind: 'wheel',  key: '3' },
  rope:     { name: 'Rope',    cost: 1, w: 10, h: 10, kind: 'rope',   key: '4' },
  balloon:  { name: 'Balloon', cost: 3, w: 52, h: 52, kind: 'balloon',key: '5' },
  thruster: { name: 'Thruster',cost: 3, w: 46, h: 26, kind: 'thrust', key: '6' },
  anchor:   { name: 'Anchor',  cost: 1, w: 12, h: 12, kind: 'anchor', key: '7' },
  bomb:     { name: 'Bomb',    cost: 0, w: 0,  h: 0,  kind: 'bomb',   key: '8' },
  eraser:   { name: 'Eraser',  cost: 0, w: 0,  h: 0,  kind: 'erase',  key: '9' },
  grab:     { name: 'Grab',    cost: 0, w: 0,  h: 0,  kind: 'grab',   key: '0' },
};

export function createWorld(seed) {
  const engine = M.Engine.create({ enableSleeping: true });
  engine.gravity.y = 1;
  engine.positionIterations = 8;
  engine.velocityIterations = 6;
  const world = engine.world;
  const state = {
    engine, world, seed,
    rng: mulberry32(seed || 1),
    parts: [],        // every player-placed body (and level bodies flagged player=true)
    joints: [],       // constraints created by placement / auto-joint
    particles: [],
    shake: 0,
    time: 0,          // sim seconds elapsed while playing
    steps: 0,
    statics: [],      // level statics (ground, ledges, flags)
    onEvent: null,    // (type, data) hook for challenges / HUD
  };
  // Ground + side walls, as level statics.
  const ground = M.Bodies.rectangle(W / 2, GROUND_Y + 30, W + 200, 60, {
    isStatic: true, friction: 0.9, label: 'ground',
  });
  const wallL = M.Bodies.rectangle(-30, H / 2, 60, H * 2, { isStatic: true, label: 'wall' });
  const wallR = M.Bodies.rectangle(W + 30, H / 2, 60, H * 2, { isStatic: true, label: 'wall' });
  M.Composite.add(world, [ground, wallL, wallR]);
  state.statics.push(ground, wallL, wallR);
  state.ground = ground;

  M.Events.on(engine, 'collisionStart', (ev) => onCollisions(state, ev));
  M.Events.on(engine, 'beforeUpdate', () => beforeUpdate(state));
  return state;
}

export function addStatic(state, body) {
  M.Composite.add(state.world, body);
  state.statics.push(body);
  return body;
}
export function staticRect(state, x, y, w, h, opts = {}) {
  const b = M.Bodies.rectangle(x, y, w, h, { isStatic: true, friction: 0.9, ...opts });
  return addStatic(state, b);
}

// ---- part factories (all return the created body, or bodies for rope) ----
function tag(body, type, extra = {}) {
  body.plugin.sky = { type, stress: 0, peak: 0, ...extra };
  return body;
}
function woodBody(state, x, y, w, h, angle) {
  const b = M.Bodies.rectangle(x, y, w, h, {
    angle, friction: 0.6, frictionStatic: 0.8, restitution: 0.05,
    density: 0.0012, chamfer: { radius: 2 }, label: 'beam',
  });
  return tag(b, 'beam');
}
function metalBody(state, x, y, w, h, angle) {
  const b = M.Bodies.rectangle(x, y, w, h, {
    angle, friction: 0.35, frictionStatic: 0.5, restitution: 0.08,
    density: 0.0026, chamfer: { radius: 2 }, label: 'plank',
  });
  return tag(b, 'plank');
}
function wheelBody(state, x, y) {
  const b = M.Bodies.circle(x, y, 18, {
    friction: 0.9, frictionStatic: 1.0, restitution: 0.15,
    density: 0.002, label: 'wheel',
  });
  return tag(b, 'wheel');
}
function balloonBody(state, x, y) {
  const b = M.Bodies.circle(x, y, 26, {
    friction: 0.05, frictionAir: 0.15, restitution: 0.4,
    density: 0.002, label: 'balloon',
  });
  return tag(b, 'balloon');
}
function thrusterBody(state, x, y, angle) {
  const b = M.Bodies.rectangle(x, y, 46, 26, {
    angle, friction: 0.5, restitution: 0.1, density: 0.0008,
    chamfer: { radius: 4 }, label: 'thruster',
  });
  return tag(b, 'thruster', { thrustAngle: angle });
}
function anchorBody(state, x, y) {
  const b = M.Bodies.circle(x, y, 6, { isStatic: true, label: 'anchor' });
  return tag(b, 'anchor');
}

// Place one part at (x, y) with rotation angle (radians). Auto-joints beams/planks
// to nearby beam ends and anchors. Returns the bodies added.
export function placePart(state, type, x, y, angle = 0) {
  const bodies = [];
  let body = null;
  if (type === 'beam') body = woodBody(state, x, y, PARTS.beam.w, PARTS.beam.h, angle);
  else if (type === 'plank') body = metalBody(state, x, y, PARTS.plank.w, PARTS.plank.h, angle);
  else if (type === 'wheel') body = wheelBody(state, x, y);
  else if (type === 'balloon') body = balloonBody(state, x, y);
  else if (type === 'thruster') body = thrusterBody(state, x, y, angle);
  else if (type === 'anchor') body = anchorBody(state, x, y);
  else if (type === 'rope') return placeRope(state, x, y);
  if (!body) return [];
  body.plugin.sky.player = true;
  M.Composite.add(state.world, body);
  state.parts.push(body);
  bodies.push(body);
  autoJoint(state, body);
  return bodies;
}

// Rope: a chain of small links hanging from (x, y); top link pinned in the air
// (or to a body underneath when placed overlapping one).
export function placeRope(state, x, y) {
  const bodies = [];
  const group = M.Body.nextGroup(true);
  const gid = `rope-${state.parts.length}-${state.steps}`;
  let prev = null;
  const links = 7;
  for (let i = 0; i < links; i++) {
    const link = M.Bodies.circle(x, y + 8 + i * 13, 4.5, {
      collisionFilter: { group }, friction: 0.2, density: 0.0006, label: 'rope',
    });
    tag(link, 'rope', { group: gid });
    link.plugin.sky.player = true;
    M.Composite.add(state.world, link);
    state.parts.push(link);
    bodies.push(link);
    if (prev) {
      const c = M.Constraint.create({
        bodyA: prev, bodyB: link, length: 12, stiffness: 1, damping: 0.05,
      });
      M.Composite.add(state.world, c);
      state.joints.push(c);
    } else {
      // Pin the top link: to a body below the click, else to a fixed point.
      const under = pickBodyAt(state, x, y + 4, bodies);
      if (under) {
        const c = M.Constraint.create({ bodyA: under, bodyB: link, pointA: { x: 0, y: 0 }, length: 10, stiffness: 1 });
        M.Composite.add(state.world, c);
        state.joints.push(c);
      } else {
        const c = M.Constraint.create({ pointA: { x, y }, bodyB: link, length: 8, stiffness: 1 });
        M.Composite.add(state.world, c);
        state.joints.push(c);
      }
    }
    prev = link;
  }
  return bodies;
}

// Auto-joint: connect a new beam/plank end to any nearby beam/plank end or anchor.
function autoJoint(state, body) {
  const kind = body.plugin.sky.type;
  if (kind !== 'beam' && kind !== 'plank' && kind !== 'balloon' && kind !== 'thruster') return;
  const ends = beamEnds(body);
  for (const end of ends) {
    for (const other of state.parts) {
      if (other === body) continue;
      const os = other.plugin.sky;
      if (!os || os.type === 'rope') continue;
      const oEnds = beamEnds(other);
      for (const oEnd of oEnds) {
        const dx = end.x - oEnd.x, dy = end.y - oEnd.y;
        if (dx * dx + dy * dy < 28 * 28) {
          const c = M.Constraint.create({
            bodyA: body, pointA: end.local,
            bodyB: other, pointB: oEnd.local,
            stiffness: 0.9, damping: 0.08, length: 0,
          });
          c.plugin = { sky: { joint: true, broken: false } };
          M.Composite.add(state.world, c);
          state.joints.push(c);
        }
      }
    }
    // Anchor within reach pins this end.
    for (const other of state.parts) {
      if (other.plugin.sky?.type !== 'anchor') continue;
      const dx = end.x - other.position.x, dy = end.y - other.position.y;
      if (dx * dx + dy * dy < 30 * 30) {
        const c = M.Constraint.create({
          bodyA: body, pointA: end.local, bodyB: other, pointB: { x: 0, y: 0 },
          stiffness: 1, damping: 0.05, length: 0,
        });
        c.plugin = { sky: { joint: true, broken: false } };
        M.Composite.add(state.world, c);
        state.joints.push(c);
      }
    }
  }
  // Balloon strings: tie the balloon to the nearest body below it.
  if (kind === 'balloon') {
    let best = null, bestD = 70 * 70;
    for (const other of state.parts) {
      if (other === body) continue;
      const os = other.plugin.sky;
      if (!os || os.type === 'balloon') continue;
      const dx = other.position.x - body.position.x, dy = other.position.y - body.position.y;
      const d = dx * dx + dy * dy;
      if (dy > -10 && d < bestD) { best = other; bestD = d; }
    }
    if (best) {
      const c = M.Constraint.create({
        bodyA: body, pointA: { x: 0, y: 20 }, bodyB: best, pointB: { x: 0, y: -6 },
        stiffness: 0.9, damping: 0.05, length: 46,
      });
      c.plugin = { sky: { joint: true, broken: false, string: true } };
      M.Composite.add(state.world, c);
      state.joints.push(c);
    }
  }
}
function beamEnds(body) {
  const t = body.plugin.sky.type;
  if (t !== 'beam' && t !== 'plank' && t !== 'thruster') {
    return [{ x: body.position.x, y: body.position.y, local: { x: 0, y: 0 } }];
  }
  const w = (body.plugin.sky.type === 'thruster' ? 46 : 120) / 2;
  const cos = Math.cos(body.angle), sin = Math.sin(body.angle);
  const mk = (lx) => ({
    x: body.position.x + lx * cos, y: body.position.y + lx * sin,
    local: { x: lx, y: 0 },
  });
  return [mk(-w), mk(w)];
}

// Remove a body and every joint touching it.
export function removeBody(state, body) {
  for (const c of [...state.joints]) {
    if (c.bodyA === body || c.bodyB === body) {
      M.Composite.remove(state.world, c);
      state.joints.splice(state.joints.indexOf(c), 1);
    }
  }
  M.Composite.remove(state.world, body);
  const i = state.parts.indexOf(body);
  if (i >= 0) state.parts.splice(i, 1);
}
export function pickBodyAt(state, x, y, exclude = []) {
  const found = M.Query.point(M.Composite.allBodies(state.world), { x, y });
  for (const b of found) {
    if (b.isStatic && b.label !== 'anchor' && !b.plugin.sky) continue;
    if (exclude.includes(b)) continue;
    if (b.plugin.sky || b.label === 'anchor') return b;
  }
  return null;
}
export function bodiesNear(state, x, y, r) {
  return M.Query.region(
    M.Composite.allBodies(state.world),
    { min: { x: x - r, y: y - r }, max: { x: x + r, y: y + r } },
  ).filter((b) => b.plugin.sky || b.label === 'cart');
}

// Bomb: radial blast — breaks joints, shoves bodies, debris + shake + boom.
export function detonate(state, x, y) {
  const R = 110;
  spawnBurst(state, x, y, 26, ['#ff9d00', '#ff5a1f', '#ffd23f', '#7a7a7a']);
  state.shake = Math.min(26, state.shake + 18);
  Snd.boom();
  for (const b of bodiesNear(state, x, y, R)) {
    if (b.isStatic) continue;
    const dx = b.position.x - x, dy = b.position.y - y;
    const d = Math.max(20, Math.hypot(dx, dy));
    const f = (1 - d / (R + 40)) * 0.09;
    M.Body.setVelocity(b, {
      x: b.velocity.x + (dx / d) * f * 60,
      y: b.velocity.y + (dy / d) * f * 60 - 2,
    });
    M.Body.setAngularVelocity(b, b.angularVelocity + (state.rng() - 0.5) * 0.3);
  }
  for (const c of [...state.joints]) {
    const p = c.bodyA ? c.bodyA.position : c.pointA;
    const q = c.bodyB ? c.bodyB.position : c.pointB;
    const mx = ((p?.x ?? x) + (q?.x ?? x)) / 2, my = ((p?.y ?? y) + (q?.y ?? y)) / 2;
    if (Math.hypot(mx - x, my - y) < R) {
      M.Composite.remove(state.world, c);
      state.joints.splice(state.joints.indexOf(c), 1);
    }
  }
  if (state.onEvent) state.onEvent('bomb', { x, y });
}

// ---- particles + shake ----
export function spawnBurst(state, x, y, n, colors) {
  for (let i = 0; i < n; i++) {
    const a = state.rng() * Math.PI * 2, sp = 1 + state.rng() * 5;
    state.particles.push({
      x, y, vx: Math.cos(a) * sp, vy: Math.sin(a) * sp - 1.5,
      life: 0.5 + state.rng() * 0.7, max: 1.2,
      size: 2 + state.rng() * 4,
      color: colors[Math.floor(state.rng() * colors.length)],
    });
  }
}
export function spawnDust(state, x, y, n) {
  for (let i = 0; i < n; i++) {
    state.particles.push({
      x: x + (state.rng() - 0.5) * 24, y: y + (state.rng() - 0.5) * 6,
      vx: (state.rng() - 0.5) * 1.6, vy: -state.rng() * 1.2,
      life: 0.4 + state.rng() * 0.5, max: 0.9,
      size: 2 + state.rng() * 3, color: '#cbb98f',
    });
  }
}
function stepParticles(state) {
  for (const p of state.particles) {
    p.x += p.vx; p.y += p.vy; p.vy += 0.12; p.vx *= 0.985; p.life -= 1 / 60;
  }
  state.particles = state.particles.filter((p) => p.life > 0);
  state.shake *= 0.88;
  if (state.shake < 0.2) state.shake = 0;
}

// ---- per-tick physics: stress, balloons, thrusters, snapping ----
function beforeUpdate(state) {
  // Balloons lift; thrusters push along their facing angle.
  // Active devices are woken every tick so sleeping never stalls them.
  for (const b of state.parts) {
    const t = b.plugin.sky?.type;
    if (t === 'balloon') {
      if (b.isSleeping) M.Sleeping.set(b, false);
      // Lift is strong enough for two balloons to carry a beam + thrusters.
      // frictionAir caps a lone balloon's rise to a gentle float.
      M.Body.applyForce(b, b.position, { x: 0, y: -0.0018 * b.mass });
    } else if (t === 'thruster') {
      if (b.isSleeping) M.Sleeping.set(b, false);
      const ang = b.angle;
      M.Body.applyForce(b, b.position, {
        x: Math.cos(ang) * 0.004 * b.mass,
        y: Math.sin(ang) * 0.004 * b.mass,
      });
      // Flame particles at the tail.
      if (state.steps % 2 === 0) {
        const tx = b.position.x - Math.cos(ang) * 26, ty = b.position.y - Math.sin(ang) * 26;
        state.particles.push({
          x: tx + (state.rng() - 0.5) * 8, y: ty + (state.rng() - 0.5) * 8,
          vx: -Math.cos(ang) * (2 + state.rng() * 2), vy: -Math.sin(ang) * (2 + state.rng() * 2),
          life: 0.3, max: 0.3, size: 3 + state.rng() * 3,
          color: ['#ffb020', '#ff6a00', '#ffe9a8'][Math.floor(state.rng() * 3)],
        });
      }
    }
  }
  // Stress decay + peak memory; snap joints of over-stressed beams.
  for (const b of state.parts) {
    const s = b.plugin.sky;
    if (!s) continue;
    s.stress *= 0.985;
    if (s.stress > s.peak) s.peak = s.stress;
    s.peak *= 0.9995;
    if ((s.type === 'beam' || s.type === 'plank') && s.stress > 1.6) {
      snapJointsOf(state, b);
      s.stress = 0.4;
    }
  }
}
function snapJointsOf(state, body) {
  let snapped = false;
  for (const c of [...state.joints]) {
    if (c.bodyA === body || c.bodyB === body) {
      M.Composite.remove(state.world, c);
      state.joints.splice(state.joints.indexOf(c), 1);
      snapped = true;
    }
  }
  if (snapped) {
    Snd.snap();
    spawnBurst(state, body.position.x, body.position.y, 10, ['#b08954', '#8a6a3b', '#ffd23f']);
    state.shake = Math.min(20, state.shake + 6);
    if (state.onEvent) state.onEvent('snap', { body });
  }
}
function onCollisions(state, ev) {
  for (const pair of ev.pairs) {
    const { bodyA, bodyB } = pair;
    const rel = Math.hypot(
      bodyA.velocity.x - bodyB.velocity.x,
      bodyA.velocity.y - bodyB.velocity.y,
    );
    const mass = Math.min(bodyA.mass, bodyB.mass);
    const impact = rel * mass;
    if (impact < 0.6) continue;
    // Dust + sound scaled to the hit; stress on wood/metal parts.
    const cx = (bodyA.position.x + bodyB.position.x) / 2;
    const cy = (bodyA.position.y + bodyB.position.y) / 2;
    if (impact > 4) {
      spawnDust(state, cx, cy, Math.min(6, Math.floor(impact / 2)));
      state.shake = Math.min(22, state.shake + impact * 0.35);
    }
    Snd.thud(clamp(impact / 14, 0.08, 1));
    // Stress: only real hits strain a part — rolling contact does not.
    // Resting on the ground or a ledge is not strain; a hard hit against
    // another player part is.
    const involvesStatic = bodyA.isStatic || bodyB.isStatic;
    for (const b of [bodyA, bodyB]) {
      const s = b.plugin.sky;
      if (s && (s.type === 'beam' || s.type === 'plank')) {
        if (impact > 3 && (!involvesStatic || impact > 10)) {
          s.stress = Math.min(1.6, s.stress + impact * 0.004);
        }
        if (s.stress > 0.55 && state.rng() < 0.25) Snd.creak();
      }
    }
  }
}

// Advance the engine by a fixed number of 60 Hz steps (used by shot modes).
export function stepFixed(state, steps) {
  for (let i = 0; i < steps; i++) {
    M.Engine.update(state.engine, 1000 / 60);
    state.steps++;
    state.time += 1 / 60;
    stepParticles(state);
  }
}
// One real-time frame step (called from the rAF loop).
export function stepFrame(state, dtMs) {
  const steps = Math.max(1, Math.min(3, Math.round(dtMs / (1000 / 60))));
  for (let i = 0; i < steps; i++) {
    M.Engine.update(state.engine, 1000 / 60);
    state.steps++;
    state.time += 1 / 60;
  }
  stepParticles(state);
}
