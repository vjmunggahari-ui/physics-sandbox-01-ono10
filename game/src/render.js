// render.js — canvas drawing for SKYFORGE: sky, hills, textured materials,
// stress glow + peak tint, particles, balloon strings, thruster flames.
import { clamp, mixHex, TAU } from './util.js';
import { W, H, GROUND_Y } from './world.js';

let skyGrad = null;
let hillPath = null;

function buildSky(ctx) {
  skyGrad = ctx.createLinearGradient(0, 0, 0, H);
  skyGrad.addColorStop(0, '#7ec8f7');
  skyGrad.addColorStop(0.55, '#a8dcf5');
  skyGrad.addColorStop(0.8, '#f6e3b8');
  skyGrad.addColorStop(1, '#e8c98f');
  hillPath = new Path2D();
  hillPath.moveTo(0, GROUND_Y);
  for (let x = 0; x <= W; x += 40) {
    hillPath.lineTo(x, GROUND_Y - 46 - Math.sin(x * 0.008) * 26 - Math.sin(x * 0.021 + 2) * 12);
  }
  hillPath.lineTo(W, GROUND_Y);
  hillPath.closePath();
}

export function draw(ctx, state, ui) {
  if (!skyGrad) buildSky(ctx);
  ctx.save();
  // Screen shake.
  if (state.shake > 0.2) {
    ctx.translate((Math.random() - 0.5) * state.shake, (Math.random() - 0.5) * state.shake);
  }
  drawSky(ctx, state);
  drawGround(ctx, state);
  drawStatics(ctx, state);
  drawObjective(ctx, state);
  drawJoints(ctx, state);
  drawBodies(ctx, state);
  drawParticles(ctx, state);
  drawGhost(ctx, ui);
  ctx.restore();
}

// In-world objective guides (gold, dashed): a still screenshot must show
// WHAT the contraption has to accomplish, not just the parts. Derived from
// the state's challenge markers, so no mode plumbing is needed:
//  - bridge: a crossing arrow across the gap;
//  - launch: a suggested flight path from the pad to the flag;
//  - tower: already has its dashed survival zone + red line, so nothing here.
function drawObjective(ctx, state) {
  ctx.save();
  ctx.strokeStyle = 'rgba(255,210,63,0.8)';
  ctx.fillStyle = 'rgba(255,210,63,0.9)';
  ctx.lineWidth = 3;
  ctx.setLineDash([10, 8]);
  ctx.font = 'bold 13px system-ui, sans-serif';
  ctx.textAlign = 'center';
  if (state.cart) {
    // Crossing arrow above the road, from the left ledge to the right.
    ctx.beginPath(); ctx.moveTo(360, 600); ctx.lineTo(930, 600); ctx.stroke();
    ctx.setLineDash([]);
    ctx.beginPath(); ctx.moveTo(930, 600); ctx.lineTo(908, 590); ctx.lineTo(908, 610); ctx.closePath(); ctx.fill();
    ctx.fillText('CROSS THE GAP', 650, 582);
  } else if (state.flagZone) {
    // Suggested flight path: launch pad up to the flag.
    ctx.globalAlpha = 0.55;
    ctx.beginPath(); ctx.moveTo(210, 600); ctx.lineTo(990, 285); ctx.stroke();
    ctx.setLineDash([]);
    ctx.globalAlpha = 0.8;
    const ang = Math.atan2(285 - 600, 990 - 210);
    ctx.beginPath();
    ctx.moveTo(990, 285);
    ctx.lineTo(990 - Math.cos(ang - 0.4) * 18, 285 - Math.sin(ang - 0.4) * 18);
    ctx.lineTo(990 - Math.cos(ang + 0.4) * 18, 285 - Math.sin(ang + 0.4) * 18);
    ctx.closePath(); ctx.fill();
    ctx.fillText('FLY TO THE FLAG', 600, 420);
  }
  ctx.restore();
}

function drawSky(ctx, state) {
  ctx.fillStyle = skyGrad;
  ctx.fillRect(-30, -30, W + 60, H + 60);
  // Sun.
  ctx.fillStyle = '#fff3c4';
  ctx.beginPath(); ctx.arc(1120, 96, 44, 0, TAU); ctx.fill();
  ctx.fillStyle = 'rgba(255,243,196,0.35)';
  ctx.beginPath(); ctx.arc(1120, 96, 66, 0, TAU); ctx.fill();
  // Drifting clouds (positions wrap with sim time so the scene feels alive).
  ctx.fillStyle = 'rgba(255,255,255,0.85)';
  for (const [bx, by, s] of [[180, 90, 1], [520, 150, 0.7], [860, 70, 1.2], [1080, 190, 0.6]]) {
    const x = ((bx + state.time * 6) % (W + 260)) - 130;
    cloud(ctx, x, by, s);
  }
  // Distant hills.
  ctx.fillStyle = '#8fb573';
  ctx.fill(hillPath);
  ctx.fillStyle = '#7aa765';
  ctx.beginPath();
  ctx.moveTo(0, GROUND_Y);
  for (let x = 0; x <= W; x += 40) {
    ctx.lineTo(x, GROUND_Y - 18 - Math.sin(x * 0.013 + 5) * 12);
  }
  ctx.lineTo(W, GROUND_Y);
  ctx.closePath();
  ctx.fill();
}
function cloud(ctx, x, y, s) {
  ctx.beginPath();
  ctx.arc(x, y, 22 * s, 0, TAU);
  ctx.arc(x + 24 * s, y - 8 * s, 18 * s, 0, TAU);
  ctx.arc(x + 48 * s, y, 20 * s, 0, TAU);
  ctx.arc(x + 24 * s, y + 6 * s, 18 * s, 0, TAU);
  ctx.fill();
}

function drawGround(ctx, state) {
  ctx.fillStyle = '#6b8f4e';
  ctx.fillRect(-30, GROUND_Y, W + 60, H - GROUND_Y + 30);
  ctx.fillStyle = '#5d7f43';
  ctx.fillRect(-30, GROUND_Y, W + 60, 10);
  // Grass tufts.
  ctx.strokeStyle = '#4e7038';
  ctx.lineWidth = 2;
  for (let x = 12; x < W; x += 46) {
    ctx.beginPath();
    ctx.moveTo(x, GROUND_Y + 2);
    ctx.lineTo(x - 4, GROUND_Y - 8);
    ctx.moveTo(x + 6, GROUND_Y + 2);
    ctx.lineTo(x + 10, GROUND_Y - 7);
    ctx.stroke();
  }
  // Dirt speckles.
  ctx.fillStyle = 'rgba(0,0,0,0.12)';
  for (let x = 30; x < W; x += 90) {
    ctx.fillRect(x, GROUND_Y + 26, 14, 5);
    ctx.fillRect(x + 44, GROUND_Y + 44, 10, 4);
  }
}

function drawStatics(ctx, state) {
  for (const b of state.statics) {
    if (b.label === 'ground' || b.label === 'wall') continue;
    const s = b.plugin.sky || {};
    const bw = s.w ?? (b.bounds.max.x - b.bounds.min.x);
    const bh = s.h ?? (b.bounds.max.y - b.bounds.min.y);
    ctx.save();
    ctx.translate(b.position.x, b.position.y);
    ctx.rotate(b.angle);
    if (s.type === 'ledge') {
      ctx.fillStyle = '#8d7a5c';
      ctx.fillRect(-bw / 2, -bh / 2, bw, bh);
      ctx.fillStyle = '#6b8f4e';
      ctx.fillRect(-bw / 2, -bh / 2, bw, 8);
    } else if (s.type === 'flag') {
      // Flag pole + waving flag.
      ctx.strokeStyle = '#5a4632'; ctx.lineWidth = 5;
      ctx.beginPath(); ctx.moveTo(0, 0); ctx.lineTo(0, -64); ctx.stroke();
      const wave = Math.sin(state.time * 4) * 4;
      ctx.fillStyle = '#e63946';
      ctx.beginPath();
      ctx.moveTo(0, -64); ctx.lineTo(44, -54 + wave); ctx.lineTo(0, -42);
      ctx.closePath(); ctx.fill();
    } else if (s.type === 'redline') {
      ctx.strokeStyle = 'rgba(230,57,70,0.9)'; ctx.lineWidth = 3;
      ctx.setLineDash([10, 6]);
      ctx.beginPath(); ctx.moveTo(-bw / 2, 0); ctx.lineTo(bw / 2, 0); ctx.stroke();
      ctx.setLineDash([]);
      ctx.fillStyle = '#e63946';
      ctx.font = 'bold 12px system-ui, sans-serif';
      ctx.textAlign = 'left';
      ctx.fillText('SURVIVE ABOVE THIS LINE', -bw / 2 + 4, -8);
    } else if (s.type === 'crown-zone') {
      ctx.strokeStyle = 'rgba(230,57,70,0.8)'; ctx.lineWidth = 2;
      ctx.setLineDash([6, 6]);
      ctx.strokeRect(-bw / 2, -bh / 2, bw, bh);
      ctx.setLineDash([]);
    } else {
      ctx.fillStyle = '#8d7a5c';
      ctx.fillRect(-bw / 2, -bh / 2, bw, bh);
    }
    ctx.restore();
  }
  // Flag labels (drawn upright, not rotated).
  for (const b of state.statics) {
    if (b.plugin.sky?.type === 'flag') {
      ctx.fillStyle = '#3d2c1e';
      ctx.font = 'bold 13px system-ui, sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText('GOAL', b.position.x + 22, b.position.y - 72);
    }
  }
}

function drawJoints(ctx, state) {
  for (const c of state.joints) {
    if (!c.bodyA || !c.bodyB) continue;
    const a = jointPoint(c, 'A'), b = jointPoint(c, 'B');
    if (!a || !b) continue;
    if (c.plugin?.sky?.string) {
      ctx.strokeStyle = 'rgba(90,60,30,0.9)';
      ctx.lineWidth = 1.5;
    } else {
      ctx.strokeStyle = 'rgba(70,45,20,0.85)';
      ctx.lineWidth = 3;
    }
    ctx.beginPath(); ctx.moveTo(a.x, a.y); ctx.lineTo(b.x, b.y); ctx.stroke();
    // Joint bolt.
    ctx.fillStyle = '#3d2c1e';
    ctx.beginPath(); ctx.arc(a.x, a.y, 3, 0, TAU); ctx.fill();
    ctx.beginPath(); ctx.arc(b.x, b.y, 3, 0, TAU); ctx.fill();
  }
}
function jointPoint(c, side) {
  const body = side === 'A' ? c.bodyA : c.bodyB;
  const local = side === 'A' ? c.pointA : c.pointB;
  if (!body) return side === 'A' ? c.pointA : c.pointB;
  const cos = Math.cos(body.angle), sin = Math.sin(body.angle);
  return {
    x: body.position.x + local.x * cos - local.y * sin,
    y: body.position.y + local.x * sin + local.y * cos,
  };
}

function drawBodies(ctx, state) {
  for (const b of state.parts) {
    const s = b.plugin.sky;
    if (!s) continue;
    ctx.save();
    ctx.translate(b.position.x, b.position.y);
    ctx.rotate(b.angle);
    if (s.type === 'beam') drawBeam(ctx, b, s);
    else if (s.type === 'plank') drawPlank(ctx, b, s);
    else if (s.type === 'wheel') drawWheel(ctx, b, s);
    else if (s.type === 'rope') drawRopeLink(ctx, b);
    else if (s.type === 'balloon') drawBalloon(ctx, b, s);
    else if (s.type === 'thruster') drawThruster(ctx, b, s);
    else if (s.type === 'anchor') drawAnchor(ctx, b);
    ctx.restore();
  }
  // Cart (challenge prop) — drawn after parts so it sits on top.
  for (const b of state.parts) {
    if (b.label === 'cart' || b.label === 'cartwheel') {
      ctx.save();
      ctx.translate(b.position.x, b.position.y);
      ctx.rotate(b.angle);
      if (b.label === 'cart') {
        ctx.fillStyle = '#e63946';
        ctx.fillRect(-26, -14, 52, 22);
        ctx.fillStyle = '#f4a261';
        ctx.fillRect(-22, -26, 44, 12);
        ctx.fillStyle = '#fff';
        ctx.font = 'bold 11px system-ui, sans-serif';
        ctx.textAlign = 'center';
        ctx.fillText('LOAD', 0, 4);
      } else {
        ctx.fillStyle = '#222';
        ctx.beginPath(); ctx.arc(0, 0, 11, 0, TAU); ctx.fill();
        ctx.fillStyle = '#999';
        ctx.beginPath(); ctx.arc(0, 0, 4, 0, TAU); ctx.fill();
      }
      ctx.restore();
    }
  }
}

function stressColor(base, hot, s) {
  // Live stress flares red; peak memory leaves a faint amber tint.
  const live = clamp(s.stress, 0, 1);
  const peak = clamp(s.peak * 0.8, 0, 1);
  let col = mixHex(base, hot, live);
  col = mixHex(col, '#e8a13a', peak * 0.3);
  return col;
}
function drawBeam(ctx, b, s) {
  const w = 120, h = 14;
  ctx.fillStyle = stressColor('#b08954', '#d62828', s);
  ctx.fillRect(-w / 2, -h / 2, w, h);
  // Wood grain.
  ctx.strokeStyle = 'rgba(90,60,25,0.55)';
  ctx.lineWidth = 1.2;
  for (const yy of [-3.5, 0.5, 4]) {
    ctx.beginPath();
    ctx.moveTo(-w / 2 + 4, yy);
    ctx.bezierCurveTo(-w / 4, yy + 2, w / 4, yy - 2, w / 2 - 4, yy);
    ctx.stroke();
  }
  ctx.strokeStyle = 'rgba(60,40,15,0.8)';
  ctx.lineWidth = 1.5;
  ctx.strokeRect(-w / 2, -h / 2, w, h);
  if (s.stress > 0.7) {
    ctx.fillStyle = `rgba(214,40,40,${0.2 + 0.3 * (s.stress - 0.7)})`;
    ctx.fillRect(-w / 2, -h / 2, w, h);
  }
}
function drawPlank(ctx, b, s) {
  const w = 120, h = 14;
  ctx.fillStyle = stressColor('#9aa7b4', '#d62828', s);
  ctx.fillRect(-w / 2, -h / 2, w, h);
  // Brushed metal lines + rivets.
  ctx.strokeStyle = 'rgba(255,255,255,0.35)';
  ctx.lineWidth = 1;
  for (const yy of [-4, -1, 2, 5]) {
    ctx.beginPath(); ctx.moveTo(-w / 2 + 3, yy); ctx.lineTo(w / 2 - 3, yy); ctx.stroke();
  }
  ctx.fillStyle = '#5c6b7a';
  for (const xx of [-w / 2 + 8, w / 2 - 8]) {
    ctx.beginPath(); ctx.arc(xx, 0, 2.5, 0, TAU); ctx.fill();
  }
  ctx.strokeStyle = 'rgba(40,50,60,0.9)';
  ctx.lineWidth = 1.5;
  ctx.strokeRect(-w / 2, -h / 2, w, h);
  if (s.stress > 0.7) {
    ctx.fillStyle = `rgba(214,40,40,${0.2 + 0.3 * (s.stress - 0.7)})`;
    ctx.fillRect(-w / 2, -h / 2, w, h);
  }
}
function drawWheel(ctx, b) {
  ctx.fillStyle = '#22252a';
  ctx.beginPath(); ctx.arc(0, 0, 18, 0, TAU); ctx.fill();
  ctx.fillStyle = '#3a3f47';
  ctx.beginPath(); ctx.arc(0, 0, 12, 0, TAU); ctx.fill();
  ctx.strokeStyle = '#c9d1d9';
  ctx.lineWidth = 2;
  ctx.beginPath(); ctx.moveTo(0, 0); ctx.lineTo(12, 0); ctx.stroke();
  ctx.fillStyle = '#c9d1d9';
  ctx.beginPath(); ctx.arc(0, 0, 3, 0, TAU); ctx.fill();
}
function drawRopeLink(ctx, b) {
  ctx.fillStyle = '#a9803e';
  ctx.beginPath(); ctx.arc(0, 0, 4.5, 0, TAU); ctx.fill();
  ctx.strokeStyle = 'rgba(70,45,15,0.7)';
  ctx.lineWidth = 1;
  ctx.beginPath(); ctx.arc(0, 0, 4.5, 0, TAU); ctx.stroke();
}
function drawBalloon(ctx, b, s) {
  // String is drawn by joints; balloon envelope here.
  const bob = Math.sin(stateTime(b) * 2) * 1.5;
  ctx.fillStyle = '#e63946';
  ctx.beginPath();
  ctx.ellipse(0, bob, 24, 28, 0, 0, TAU);
  ctx.fill();
  ctx.fillStyle = 'rgba(255,255,255,0.35)';
  ctx.beginPath();
  ctx.ellipse(-8, bob - 10, 6, 10, -0.4, 0, TAU);
  ctx.fill();
  ctx.fillStyle = '#8d2a34';
  ctx.beginPath();
  ctx.moveTo(-6, 26 + bob); ctx.lineTo(6, 26 + bob); ctx.lineTo(0, 32 + bob);
  ctx.closePath(); ctx.fill();
}
function stateTime(b) { return (b.plugin.sky.born || 0) / 60; }
function drawThruster(ctx, b, s) {
  ctx.fillStyle = '#4a5568';
  ctx.fillRect(-23, -13, 46, 26);
  ctx.fillStyle = '#2d3748';
  ctx.fillRect(-23, -13, 10, 26);
  // Nozzle + flame (flame flickers with sim time).
  ctx.fillStyle = '#718096';
  ctx.fillRect(14, -8, 9, 16);
  const f = 10 + Math.random() * 14;
  ctx.fillStyle = 'rgba(255,176,32,0.9)';
  ctx.beginPath();
  ctx.moveTo(23, -7); ctx.lineTo(23 + f, 0); ctx.lineTo(23, 7);
  ctx.closePath(); ctx.fill();
  ctx.fillStyle = '#ffe9a8';
  ctx.beginPath();
  ctx.moveTo(23, -3.5); ctx.lineTo(23 + f * 0.55, 0); ctx.lineTo(23, 3.5);
  ctx.closePath(); ctx.fill();
  ctx.strokeStyle = 'rgba(20,25,35,0.9)';
  ctx.lineWidth = 1.5;
  ctx.strokeRect(-23, -13, 46, 26);
}
function drawAnchor(ctx, b) {
  ctx.fillStyle = '#3d2c1e';
  ctx.beginPath(); ctx.arc(0, 0, 7, 0, TAU); ctx.fill();
  ctx.fillStyle = '#f4d35e';
  ctx.beginPath(); ctx.arc(0, 0, 3, 0, TAU); ctx.fill();
}

function drawParticles(ctx, state) {
  for (const p of state.particles) {
    ctx.globalAlpha = clamp(p.life / p.max, 0, 1);
    ctx.fillStyle = p.color;
    ctx.fillRect(p.x - p.size / 2, p.y - p.size / 2, p.size, p.size);
  }
  ctx.globalAlpha = 1;
}

function drawGhost(ctx, ui) {
  if (!ui || !ui.ghost || !ui.mouse || !ui.mouse.inside) return;
  const { x, y } = ui.mouse;
  const gx = Math.round(x / 20) * 20, gy = Math.round(y / 20) * 20;
  ctx.save();
  ctx.globalAlpha = 0.55;
  ctx.translate(gx, gy);
  ctx.rotate(ui.angle || 0);
  if (ui.ghost === 'beam' || ui.ghost === 'plank') {
    ctx.fillStyle = ui.ghost === 'beam' ? '#b08954' : '#9aa7b4';
    ctx.fillRect(-60, -7, 120, 14);
    ctx.strokeStyle = '#fff'; ctx.lineWidth = 1.5;
    ctx.strokeRect(-60, -7, 120, 14);
  } else if (ui.ghost === 'wheel') {
    ctx.fillStyle = '#22252a';
    ctx.beginPath(); ctx.arc(0, 0, 18, 0, TAU); ctx.fill();
  } else if (ui.ghost === 'balloon') {
    ctx.fillStyle = '#e63946';
    ctx.beginPath(); ctx.ellipse(0, 0, 24, 28, 0, 0, TAU); ctx.fill();
  } else if (ui.ghost === 'thruster') {
    ctx.fillStyle = '#4a5568';
    ctx.fillRect(-23, -13, 46, 26);
  } else if (ui.ghost === 'anchor') {
    ctx.fillStyle = '#3d2c1e';
    ctx.beginPath(); ctx.arc(0, 0, 7, 0, TAU); ctx.fill();
  } else if (ui.ghost === 'rope') {
    ctx.fillStyle = '#a9803e';
    ctx.fillRect(-2, 0, 4, 90);
  }
  ctx.restore();
  // Snap crosshair.
  ctx.strokeStyle = 'rgba(255,255,255,0.8)';
  ctx.lineWidth = 1;
  ctx.beginPath();
  ctx.moveTo(gx - 8, gy); ctx.lineTo(gx + 8, gy);
  ctx.moveTo(gx, gy - 8); ctx.lineTo(gx, gy + 8);
  ctx.stroke();
}
