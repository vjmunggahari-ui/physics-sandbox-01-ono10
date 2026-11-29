// tools.js — build tools + toolbar + pointer input for SKYFORGE.
// The toolbar is real HTML (readable in screenshots); the canvas handles
// placement with grid snap, rotation, drag-grab, undo and budgets.
import { PARTS, placePart, removeBody, pickBodyAt, detonate, GRID } from './world.js';
import { CHALLENGES, partCost } from './challenges.js';
import * as Snd from './audio.js';

const M = window.Matter;
const TOOL_ORDER = ['beam', 'plank', 'wheel', 'rope', 'balloon', 'thruster', 'anchor', 'bomb', 'eraser', 'grab'];

export function createTools(app, state) {
  const tools = {
    current: 'beam',
    angle: 0,
    mouse: { x: 0, y: 0, inside: false },
    dragBody: null,
    dragConstraint: null,
    undoStack: [],
    ghost: 'beam',
  };
  buildToolbar(app, state, tools);
  bindPointer(app, state, tools);
  bindKeys(app, state, tools);
  return tools;
}

function buildToolbar(app, state, tools) {
  const bar = document.getElementById('toolbar');
  bar.innerHTML = '';
  for (const id of TOOL_ORDER) {
    const p = PARTS[id];
    const btn = document.createElement('button');
    btn.className = 'tool';
    btn.dataset.tool = id;
    btn.title = `${p.name} — ${p.cost ? `cost ${p.cost}` : 'free'} (key ${p.key})`;
    btn.innerHTML = `<span class="tname">${p.name}</span>` +
      (p.cost ? `<span class="tcost">${p.cost}◆</span>` : '<span class="tcost">free</span>');
    btn.addEventListener('click', () => selectTool(app, tools, id));
    bar.appendChild(btn);
  }
  // Mode + transport buttons live in the top bar too.
  const modes = document.getElementById('modes');
  modes.innerHTML = '';
  for (const [id, ch] of Object.entries(CHALLENGES)) {
    const btn = document.createElement('button');
    btn.className = 'mode';
    btn.dataset.mode = id;
    btn.textContent = ch.name;
    btn.addEventListener('click', () => app.setMode(id));
    modes.appendChild(btn);
  }
  const playBtn = document.getElementById('play-btn');
  playBtn.addEventListener('click', () => app.togglePlay());
  const resetBtn = document.getElementById('reset-btn');
  resetBtn.addEventListener('click', () => app.resetLevel());
  const gravBtn = document.getElementById('grav-btn');
  gravBtn.addEventListener('click', () => app.toggleGravity());
  const soundBtn = document.getElementById('sound-btn');
  soundBtn.addEventListener('click', () => {
    const muted = !app.muted;
    app.setMuted(muted);
    soundBtn.textContent = muted ? '🔇 Sound off' : '🔊 Sound on';
  });
  selectTool(app, tools, 'beam');
}

export function selectTool(app, tools, id) {
  tools.current = id;
  tools.ghost = (id === 'bomb' || id === 'eraser' || id === 'grab') ? null : id;
  document.querySelectorAll('#toolbar .tool').forEach((b) => {
    b.classList.toggle('active', b.dataset.tool === id);
  });
}

function snap(v) { return Math.round(v / GRID) * GRID; }

function bindPointer(app, state, tools) {
  // NOTE: modes replace app.state, so handlers always read the CURRENT
  // state from the app — never the state captured at boot.
  const canvas = document.getElementById('game');
  const rect = () => canvas.getBoundingClientRect();
  const toWorld = (e) => {
    const r = rect();
    return {
      x: (e.clientX - r.left) * (canvas.width / r.width),
      y: (e.clientY - r.top) * (canvas.height / r.height),
    };
  };
  canvas.addEventListener('pointermove', (e) => {
    tools.mouse = { ...toWorld(e), inside: true };
    if (tools.dragConstraint && tools.dragBody) {
      const p = toWorld(e);
      tools.dragConstraint.pointA = { x: p.x, y: p.y };
    }
  });
  canvas.addEventListener('pointerleave', () => { tools.mouse.inside = false; });
  canvas.addEventListener('pointerdown', (e) => {
    Snd.ensureAudio();
    const state = app.state;
    const p = toWorld(e);
    const tool = tools.current;
    if (app.playing) {
      // While playing only Grab / Bomb / Eraser work.
      if (tool === 'grab') startGrab(state, tools, p);
      else if (tool === 'bomb') detonate(state, p.x, p.y);
      else if (tool === 'eraser') {
        const b = pickBodyAt(state, p.x, p.y);
        if (b && b.plugin.sky?.player) { removeBody(state, b); app.onEdit(); }
      }
      return;
    }
    if (tool === 'bomb') { detonate(state, p.x, p.y); return; }
    if (tool === 'eraser') {
      const b = pickBodyAt(state, p.x, p.y);
      if (b && b.plugin.sky?.player) { removeBody(state, b); app.onEdit(); }
      return;
    }
    if (tool === 'grab') { startGrab(state, tools, p); return; }
    // Placement tools.
    const ch = CHALLENGES[app.mode];
    const cost = partCost(tool);
    if (ch.budget !== Infinity && (state.spent || 0) + cost > ch.budget) {
      app.flashBudget();
      return;
    }
    const x = snap(p.x), y = snap(p.y);
    const bodies = placePart(state, tool, x, y, tools.angle);
    if (bodies.length) {
      tools.undoStack.push(bodies);
      state.spent = (state.spent || 0) + cost;
      Snd.thud(0.15);
      app.onEdit();
    }
  });
  window.addEventListener('pointerup', () => endGrab(app.state, tools));
  canvas.addEventListener('contextmenu', (e) => e.preventDefault());
}

function startGrab(state, tools, p) {
  const b = pickBodyAt(state, p.x, p.y);
  if (!b || b.isStatic) return;
  tools.dragBody = b;
  const c = M.Constraint.create({
    pointA: { x: p.x, y: p.y }, bodyB: b, pointB: { x: 0, y: 0 },
    stiffness: 0.1, damping: 0.08, length: 0,
  });
  M.Composite.add(state.world, c);
  tools.dragConstraint = c;
  M.Sleeping.set(b, false);
}
function endGrab(state, tools) {
  if (tools.dragConstraint) {
    M.Composite.remove(state.world, tools.dragConstraint);
    tools.dragConstraint = null;
    tools.dragBody = null;
  }
}

function bindKeys(app, state, tools) {
  // As in bindPointer: always use the CURRENT app.state.
  window.addEventListener('keydown', (e) => {
    if (e.repeat) return;
    const state = app.state;
    const k = e.key.toLowerCase();
    if (k === ' ') { e.preventDefault(); app.togglePlay(); return; }
    if (k === 'r') { tools.angle += Math.PI / 12; return; }
    if (k === 'z') { undo(app, state, tools); return; }
    if (k === 'g') { app.toggleGravity(); return; }
    if (k === 'delete' || k === 'backspace') {
      const b = pickBodyAt(state, tools.mouse.x, tools.mouse.y);
      if (b && b.plugin.sky?.player) { removeBody(state, b); app.onEdit(); }
      return;
    }
    for (const id of TOOL_ORDER) {
      if (PARTS[id].key === k) { selectTool(app, tools, id); return; }
    }
  });
}

export function undo(app, state, tools) {
  const bodies = tools.undoStack.pop();
  if (!bodies) return;
  // One placement = one charge, even for a 7-link rope.
  const t = bodies[0]?.plugin.sky?.type;
  if (t) state.spent = Math.max(0, (state.spent || 0) - partCost(t));
  for (const b of bodies) {
    if (state.parts.includes(b)) removeBody(state, b);
  }
  app.onEdit();
}
