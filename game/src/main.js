// main.js — boot + loop for SKYFORGE: Build, Break, Fly.
// Wires world, tools, challenges, render and audio together. The game runs
// offline from static files; ?shot=cover|flight|bridge|build stages a
// deterministic scene (same placement calls a player uses) and freezes it
// for screenshots.
import { createWorld, stepFrame, stepFixed, W, H, GRID } from './world.js';
import { createTools, selectTool } from './tools.js';
import { CHALLENGES, tickChallenge, spendFor } from './challenges.js';
import { draw } from './render.js';
import { SHOT_BUILDERS, SHOT_STEPS } from './levels.js';
import * as Snd from './audio.js';

const canvas = document.getElementById('game');
const ctx = canvas.getContext('2d');
const params = new URLSearchParams(location.search);
const shotName = params.get('shot');
const seed = Number(params.get('seed') || 1);

const app = {
  mode: 'sandbox',
  playing: false,
  gravityOn: true,
  muted: false,
  result: null,      // 'win' | 'fail' | null
  resultScore: 0,
  state: null,
  tools: null,
  lastTs: 0,
  shotReady: false,
};

function freshState(mode) {
  const state = createWorld(seed);
  state.spent = 0;
  state.onEvent = (type) => {
    if (type === 'snap') updateBudget();
  };
  CHALLENGES[mode].setup(state);
  return state;
}

function setMode(mode, silent = false) {
  app.mode = mode;
  app.playing = false;
  app.result = null;
  app.state = freshState(mode);
  app.tools.undoStack.length = 0;
  app.tools.angle = 0;
  document.querySelectorAll('#modes .mode').forEach((b) => {
    b.classList.toggle('active', b.dataset.mode === mode);
  });
  document.getElementById('play-btn').textContent = '▶ Play';
  const ch = CHALLENGES[mode];
  document.getElementById('challenge-name').textContent = ch.name;
  document.getElementById('challenge-blurb').textContent = ch.blurb;
  document.getElementById('banner').className = 'hidden';
  document.getElementById('timer').textContent = mode === 'tower' ? 'Quake: —' : '';
  updateBudget();
  if (!silent) Snd.ensureAudio();
}
app.setMode = (mode) => setMode(mode);
app.setModeSilent = (mode) => setMode(mode, true);

function updateBudget() {
  const ch = CHALLENGES[app.mode];
  const el = document.getElementById('budget');
  if (app.state) app.state.spent = spendFor(app.state); // single source of truth
  if (ch.budget === Infinity) {
    el.textContent = 'Parts: free play';
    el.classList.remove('over');
  } else {
    const spent = app.state ? spendFor(app.state) : 0;
    el.textContent = `Parts: ${spent} / ${ch.budget}`;
    el.classList.toggle('over', spent > ch.budget);
  }
  const scoreEl = document.getElementById('score');
  if (app.state && app.mode !== 'sandbox' && CHALLENGES[app.mode].score) {
    scoreEl.textContent = `Score if you win now: ${CHALLENGES[app.mode].score(app.state)}`;
  } else {
    scoreEl.textContent = '';
  }
}
app.onEdit = () => { updateBudget(); };
app.flashBudget = () => {
  const el = document.getElementById('budget');
  el.classList.add('flash');
  setTimeout(() => el.classList.remove('flash'), 500);
};

function togglePlay() {
  if (app.result) return; // finished: reset first
  app.playing = !app.playing;
  document.getElementById('play-btn').textContent = app.playing ? '⏸ Pause' : '▶ Play';
  if (app.playing) {
    app.state.time = 0;
    Snd.ensureAudio();
    Snd.thud(0.2);
  }
}
app.togglePlay = togglePlay;
app.startPlay = () => { if (!app.playing) togglePlay(); };

function resetLevel() {
  setMode(app.mode);
}
app.resetLevel = resetLevel;

function toggleGravity() {
  app.gravityOn = !app.gravityOn;
  app.state.engine.gravity.y = app.gravityOn ? 1 : 0;
  document.getElementById('grav-btn').textContent = app.gravityOn ? '🌍 Gravity on' : '🌑 Gravity off';
}
app.toggleGravity = toggleGravity;
app.setMuted = (m) => { app.muted = m; Snd.setMuted(m); };

function showResult(kind) {
  app.result = kind;
  app.playing = false;
  document.getElementById('play-btn').textContent = '▶ Play';
  const ch = CHALLENGES[app.mode];
  const score = ch.score ? ch.score(app.state) : 0;
  app.resultScore = score;
  const banner = document.getElementById('banner');
  banner.className = kind === 'win' ? 'win' : 'fail';
  banner.innerHTML = kind === 'win'
    ? `<strong>🏆 ${ch.name} — CLEARED!</strong> Score ${score} · Press Reset to build it better.`
    : `<strong>💥 ${ch.name} — FAILED.</strong> Break it, rebuild it, try again — press Reset.`;
  if (kind === 'win') Snd.winChime(); else Snd.failTone();
}

// ---- boot ----
app.state = freshState('sandbox');
app.tools = createTools(app, app.state);
setMode('sandbox', true);
selectTool(app, app.tools, 'beam');

// Shot mode: build the staged scene with the live sim, step it a fixed
// number of frames (challenge logic included, so the quake actually shakes),
// then freeze it for the screenshot.
if (shotName && SHOT_BUILDERS[shotName]) {
  document.getElementById('toolbar').style.pointerEvents = 'none';
  SHOT_BUILDERS[shotName](app);
  const steps = SHOT_STEPS[shotName] || 0;
  for (let i = 0; i < steps; i++) {
    stepFixed(app.state, 1);
    tickChallenge(app.state, app.mode);
  }
  app.playing = false;
  updateBudget();
  if (app.state.quake?.active) {
    document.getElementById('timer').textContent =
      `Quake: ${Math.max(0, 10 - app.state.quake.t).toFixed(1)}s`;
  }
  draw(ctx, app.state, { ghost: app.tools.ghost, mouse: app.tools.mouse, angle: app.tools.angle });
  app.shotReady = true;
  window.__shotReady = true;
  document.title = `SKYFORGE shot:${shotName}`;
}

// ---- main loop ----
function frame(ts) {
  requestAnimationFrame(frame);
  if (app.shotReady) return; // frozen shot: one frame already drawn
  const dt = Math.min(50, ts - (app.lastTs || ts));
  app.lastTs = ts;
  if (app.playing && !app.result) {
    stepFrame(app.state, dt);
    if (app.mode === 'tower' && app.state.quake?.active) {
      document.getElementById('timer').textContent =
        `Quake: ${Math.max(0, 10 - app.state.quake.t).toFixed(1)}s`;
    }
    const outcome = tickChallenge(app.state, app.mode);
    if (outcome) showResult(outcome);
  }
  const ui = {
    ghost: app.playing ? null : app.tools.ghost,
    mouse: app.tools.mouse,
    angle: app.tools.angle,
  };
  draw(ctx, app.state, ui);
}
requestAnimationFrame(frame);
