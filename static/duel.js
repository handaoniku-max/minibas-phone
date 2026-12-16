// Minibas v3 — "1on1": a half-court game against the computer, seen from above. First to 5 baskets.
// Arrow keys move. With the ball: Z (hold and let go) shoots, X fakes, C + left/right is a crossover.
// On defense: Z jumps to block, X reaches for the steal. It needs a keyboard, so only the PC version has it
// (the tile on the game screen appears where the server sends S.duel).
// The rules (duelNew / duelStep / duelAi) never touch the screen, so the strength can be tested without it.
'use strict';

/* ================= Rules ================= */
// The court in meters: x -6.5..6.5 (0 = middle), y 0 (the end line under the ring) .. 10.
const DUEL_GOAL = 5, DUEL_CLOCK = 15, DUEL_RING = { x: 0, y: 1.4 }, DUEL_SPEED = 4.6, DUEL_CHARGE = 0.75, DUEL_BEST = 0.78;
const DUEL_PERFECT = 0.07, DUEL_GOOD = 0.16;   // how far from DUEL_BEST the gauge may be let go
// A dunk: let go at just the right time, this close to the ring (meters), and nobody jumps to block it. It always goes in.
const DUEL_DUNK = 2.6, DUEL_DUNK_TIME = 0.5, DUEL_HANG = 0.6;
// spd: speed / lag: how late it follows / react, jump: how soon and how often it jumps at a shot / fake, cross: how often it
// falls for a move / steal: tries per second, stealP: success / sd: error of its own shot timing / handle: how often your
// steal works / think: seconds between two decisions / th: how good a chance it waits for before shooting
const DUEL_LEVELS = [
  { name: '弱い', icon: '🐣', spd: 0.82, lag: 0.34, react: 0.4, jump: 0.4, fake: 0.8, cross: 0.8, steal: 0.12, stealP: 0.35, sd: 0.2, handle: 0.6, think: 0.95, th: 0.5 },
  { name: '普通', icon: '🏀', spd: 0.93, lag: 0.22, react: 0.32, jump: 0.6, fake: 0.65, cross: 0.65, steal: 0.25, stealP: 0.45, sd: 0.13, handle: 0.45, think: 0.7, th: 0.58 },
  { name: '強い', icon: '🔥', spd: 1.02, lag: 0.13, react: 0.25, jump: 0.8, fake: 0.5, cross: 0.5, steal: 0.4, stealP: 0.55, sd: 0.08, handle: 0.35, think: 0.5, th: 0.64 },
];
const dlClamp = (v, a, b) => Math.max(a, Math.min(b, v));
const dlDist = (a, b) => Math.hypot(a.x - b.x, a.y - b.y);
// ai: [level or null, level or null] (null = a person). fx(name, data) tells the screen what happened.
function duelNew(ai, fx = () => { }) {
  const g = { ai, fx, score: [0, 0], off: 0, phase: 'ready', t: 0, clock: DUEL_CLOCK, time: 0, p: [null, null], ball: { x: 0, y: 0, z: 0 } };
  duelSetup(g, 0, 'start');
  return g;
}
function duelSetup(g, off, why) {
  const old = g.p;
  g.off = off; g.phase = 'ready'; g.t = 1.1; g.clock = DUEL_CLOCK; g.shot = null;
  g.p = [0, 1].map(i => ({
    i, x: 0, y: i === off ? 8.6 : 6.6, vx: 0, vy: 0, z: 0, vz: 0, want: 0, stun: 0, lag: 0, charge: -1, fake: 0, burst: 0, dir: 1, cool: 0,
    reach: 0, reachCd: 0, hand: 1, walk: 0, look: { x: 0, y: i === off ? -1 : 1 },
    read: old[i] ? { cross: old[i].read.cross / 2, fake: old[i].read.fake / 2 } : { cross: 0, fake: 0 },   // how well the other knows this move
    mind: { t: 0.5, side: Math.random() < 0.5 ? -1 : 1, plan: null, seen: null, wind: 0, rel: 0 },
  }));
  g.fx('ready', { off, why });
}
const duelFree = a => a.stun <= 0 && a.lag <= 0 && a.z <= 0;
// 1 = the defender stands exactly between the ball and the ring, -1 = behind.
function duelFront(a, d) {
  const rx = DUEL_RING.x - a.x, ry = DUEL_RING.y - a.y, dx = d.x - a.x, dy = d.y - a.y;
  return (rx * dx + ry * dy) / ((Math.hypot(rx, ry) * Math.hypot(dx, dy)) || 1);
}
// The chance that a shot let go at this point of the gauge goes in.
function duelChance(a, d, charge) {
  const dist = dlDist(a, DUEL_RING), err = Math.abs(charge - DUEL_BEST), dd = dlDist(a, d);
  let p = dlClamp(1 - 0.075 * dist, 0.3, 0.92) + (err < DUEL_PERFECT ? 0.15 : err < DUEL_GOOD ? 0 : err < 0.32 ? -0.28 : -0.5);
  if (d.stun <= 0 && dd < 2 && duelFront(a, d) > -0.2) p -= (2 - dd) / 2 * 0.4 + (d.z > 0 && dd < 1.5 ? 0.15 : 0);
  return dlClamp(p, 0.03, 0.97);
}
const duelFresh = n => n < 1 ? 1 : n < 2 ? 0.6 : 0.25;   // a move used again and again stops working

// One step. inp[i] = { x, y: -1..1, z: is Z down, zp / xp / cp: Z / X / C was pressed just now }
function duelStep(g, inp, dt) {
  g.time += dt;
  if (g.shot?.dunk) duelDunk(g, dt);
  if (g.phase === 'over' || g.phase === 'dunk') return;
  if (g.phase === 'ready' || g.phase === 'dead') {
    g.t -= dt;
    if (g.t <= 0) { if (g.phase === 'ready') { g.phase = 'live'; g.fx('go'); } else duelSetup(g, g.next.off, g.next.why); }
    duelBall(g, dt);
    return;
  }
  const a = g.p[g.off], d = g.p[1 - g.off];
  for (const q of g.p) { q.read.cross = Math.max(0, q.read.cross - dt * 0.18); q.read.fake = Math.max(0, q.read.fake - dt * 0.18); }
  if (g.phase === 'live') {
    g.clock -= dt;
    duelOffense(g, a, d, inp[a.i], dt);
    if (g.phase === 'live') duelDefense(g, a, d, inp[d.i], dt);
    if (g.phase === 'live' && g.clock <= 0 && a.charge < 0) duelDead(g, d.i, 'clock');
    if (g.phase === 'dead') return;
  }
  for (const q of g.p) duelMove(g, q, inp[q.i], dt);
  duelBodies(g, a, d);
  duelBall(g, dt);
}
function duelDead(g, off, why, t = 1.2) { g.phase = 'dead'; g.t = t; g.next = { off, why }; g.fx(why, { off }); }
function duelOffense(g, a, d, k, dt) {
  a.cool -= dt;
  if (a.burst > 0) a.burst -= dt;
  if (a.fake > 0) a.fake -= dt;
  if (a.charge >= 0) {
    a.charge += dt / DUEL_CHARGE;
    if (!k.z || a.charge > 1.25) duelShoot(g, a, d);
    return;
  }
  if (!duelFree(a) || a.burst > 0 || a.fake > 0) return;
  if (k.zp) { a.charge = 0; duelSeen(g, a, d, false); return; }
  if (k.xp) {
    a.fake = 0.38; g.fx('fake', { i: a.i });
    duelSeen(g, a, d, true); a.read.fake += 1;
    return;
  }
  if (!k.cp || a.cool > 0) return;
  a.dir = k.x ? Math.sign(k.x) : -a.hand; a.hand = a.dir; a.burst = 0.24; a.cool = 0.6;
  g.fx('cross', { i: a.i });
  const lv = g.ai[d.i], f = duelFresh(a.read.cross);
  a.read.cross += 1;
  if (dlDist(a, d) > 1.9 || !duelFree(d)) return;
  // The computer stumbles by luck (more when it is running the other way); a person stumbles when pressing the wrong way.
  const trip = lv ? Math.random() < (lv.cross + (d.vx * a.dir < -0.5 ? 0.2 : 0)) * f : d.want * a.dir < 0;
  if (trip) { d.stun = lv ? 0.85 : 0.55; d.reach = 0; g.fx('ankle', { i: d.i }); }
  else if (lv && f < 0.5) { g.fx('read', { i: a.i }); if (Math.random() < lv.stealP) duelDead(g, d.i, 'steal'); }
}
// The computer sees a shot motion begin (real or fake, it cannot tell) and decides whether to jump.
function duelSeen(g, a, d, fake) {
  const lv = g.ai[d.i];
  if (!lv || dlDist(a, d) > 2.6) return;
  const f = duelFresh(a.read.fake), p = fake ? lv.fake * f : lv.jump * (1 - Math.min(0.6, a.read.fake * 0.25));   // after fakes it also doubts real shots
  if (Math.random() < p) d.mind.plan = { t: lv.react * (fake ? 0.6 : 0.8 + Math.random() * 0.6) };
  else if (fake && f < 1) g.fx('read', { i: a.i });
}
function duelShoot(g, a, d) {
  const c = Math.min(1.25, a.charge), err = Math.abs(c - DUEL_BEST);
  a.charge = -1;
  if (d.z > 0.12 && dlDist(a, d) < 1.3 && duelFront(a, d) > 0.1) return duelDead(g, d.i, 'block');
  if (err < DUEL_PERFECT && dlDist(a, DUEL_RING) < DUEL_DUNK && !(d.z > 0 && dlDist(a, d) < 1.5)) {
    g.phase = 'dunk'; g.shot = { dunk: true, t: 0, hang: 0, x: a.x, y: a.y };
    g.fx('dunkjump', { i: a.i });
    return;
  }
  const ok = Math.random() < duelChance(a, d, c);
  a.vz = 3.2; a.z = 0.01;
  g.phase = 'flight';
  g.shot = { t: 0, dur: 0.55 + dlDist(a, DUEL_RING) * 0.05, x: a.x, y: a.y, ok, vx: 0, vy: 0, vz: 0 };
  g.fx('shoot', { i: a.i, timing: err < DUEL_PERFECT ? 'perfect' : err < DUEL_GOOD ? 'good' : c < DUEL_BEST ? 'early' : 'late' });
}
// The leap to the ring, the slam (the basket counts here), hanging on the ring and coming down.
function duelDunk(g, dt) {
  const a = g.p[g.off], d = g.p[1 - g.off], s = g.shot, b = g.ball;
  d.z = Math.max(0, d.z - dt * 2);
  if (g.phase === 'dunk') {
    s.t += dt;
    const u = Math.min(1, s.t / DUEL_DUNK_TIME), y = DUEL_RING.y + 0.12;
    a.x = s.x + (DUEL_RING.x - s.x) * u; a.y = s.y + (y - s.y) * u; a.z = 1.2 * Math.sin(Math.PI * u * 0.85); a.look = { x: 0, y: -1 };
    b.x = a.x; b.y = a.y + 0.02; b.z = 2.05 + a.z;
    if (u < 1) return;
    b.y = DUEL_RING.y; b.z = 1.8; s.hang = DUEL_HANG;
    g.score[g.off]++;
    g.phase = 'dead'; g.t = 2.2; g.next = { off: 1 - g.off, why: 'in' };
    g.fx('dunk', { off: 1 - g.off });
    if (g.score[g.off] >= DUEL_GOAL) { g.phase = 'over'; g.fx('over', { win: g.off, dunk: true }); }
    return;
  }
  if (g.phase === 'over') b.z = Math.max(0.15, b.z - dt * 4);   // in the "dead" phase duelBall drops it
  if (s.hang > 0) { s.hang -= dt; a.vz = 0; }
  else if (a.z > 0) { a.vz -= 11 * dt; a.z = Math.max(0, a.z + a.vz * dt); }
}
function duelDefense(g, a, d, k, dt) {
  d.reachCd -= dt;
  if (d.reach > 0) {
    d.reach -= dt;
    if (d.reach > 0) return;
    const lv = g.ai[d.i], p = a.burst > 0 ? 0 : lv ? lv.stealP : (g.ai[a.i] || DUEL_LEVELS[1]).handle + (a.mind.wind > 0 ? 0.3 : 0);
    if (dlDist(a, d) < 1.35 && duelFree(d) && Math.random() < p) return duelDead(g, d.i, 'steal');
    d.lag = 0.65; g.fx('reachmiss', { i: d.i });
    return;
  }
  if (!duelFree(d)) return;
  if (k.zp) { d.vz = 3.4; d.z = 0.01; g.fx('jump', { i: d.i }); return; }
  if (k.xp && d.reachCd <= 0) { d.reach = g.ai[d.i] ? 0.32 : 0.1; d.reachCd = 1; g.fx('reach', { i: d.i }); }
}
function duelMove(g, q, k, dt) {
  const off = q.i === g.off && g.phase === 'live', lv = g.ai[q.i];
  q.want = k.x;
  if (q.stun > 0) q.stun -= dt;
  if (q.lag > 0) q.lag -= dt;
  if (q.z > 0) { q.vz -= 11 * dt; q.z += q.vz * dt; if (q.z <= 0) { q.z = 0; q.vz = 0; q.lag = Math.max(q.lag, 0.16); } }
  let sp = DUEL_SPEED * (lv ? lv.spd : 1) * (off ? 0.97 : 1), x = k.x, y = k.y;
  const n = Math.hypot(x, y); if (n > 1) { x /= n; y /= n; }
  if (q.stun > 0 || q.charge >= 0) sp = 0;
  else if (q.lag > 0 || q.fake > 0) sp *= 0.15;
  else if (q.z > 0) sp *= 0.3;
  else if (q.reach > 0) sp *= 0.6;
  if (off && q.burst > 0) { q.vx = q.dir * 7.2; q.vy = y * sp * 0.6; }
  else { const s = Math.min(1, dt * 13); q.vx += (x * sp - q.vx) * s; q.vy += (y * sp - q.vy) * s; }
  q.x = dlClamp(q.x + q.vx * dt, -6.3, 6.3); q.y = dlClamp(q.y + q.vy * dt, 0.5, 9.7);
  const v = Math.hypot(q.vx, q.vy); q.walk += v * dt;
  if (g.phase === 'live') {   // the ball carrier faces the ring, the defender faces the ball
    const to = off ? DUEL_RING : g.p[g.off], l = dlDist(q, to) || 1;
    q.look = { x: (to.x - q.x) / l, y: (to.y - q.y) / l };
    if (off && q.burst <= 0 && Math.abs(q.vx) > 1.5) q.hand = Math.sign(q.vx);
  } else if (v > 0.5) q.look = { x: q.vx / v, y: q.vy / v };
}
// Two bodies cannot overlap. A defender who has stumbled or jumped can be run past.
function duelBodies(g, a, d) {
  if (d.stun > 0 || d.z > 0 || a.z > 0) return;
  const l = dlDist(a, d) || 0.01, over = 0.9 - l;
  if (over <= 0) return;
  const dx = (a.x - d.x) / l, dy = (a.y - d.y) / l, s = g.phase === 'live' ? (a.burst > 0 ? 0.5 : 0.75) : 0.5;
  a.x = dlClamp(a.x + dx * over * s, -6.3, 6.3); a.y = dlClamp(a.y + dy * over * s, 0.5, 9.7);
  d.x = dlClamp(d.x - dx * over * (1 - s), -6.3, 6.3); d.y = dlClamp(d.y - dy * over * (1 - s), 0.5, 9.7);
}
function duelBall(g, dt) {
  const b = g.ball, a = g.p[g.off], s = g.shot;
  if (g.phase === 'live' || g.phase === 'ready') {
    if (a.charge >= 0 || a.fake > 0) { b.x = a.x; b.y = a.y + 0.02; b.z = 1.75; }
    else { b.x = a.x + a.hand * 0.5; b.y = a.y + 0.05; b.z = 0.12 + Math.abs(Math.sin(g.time * 8)) * 0.5; }
  } else if (g.phase === 'dead') {
    if (g.next.why === 'in') b.z = Math.max(0.15, b.z - dt * 4);
    else if (g.next.why !== 'clock') { const q = g.p[g.next.off], f = Math.min(1, dt * 8); b.x += (q.x - b.x) * f; b.y += (q.y + 0.1 - b.y) * f; b.z += (0.8 - b.z) * f; }
  } else if (g.phase === 'flight') {
    s.t += dt;
    const u = Math.min(1, s.t / s.dur);
    b.x = s.x + (DUEL_RING.x - s.x) * u; b.y = s.y + (DUEL_RING.y - s.y) * u; b.z = 1.75 + 0.15 * u + Math.sin(Math.PI * u) * 1.6;
    if (u < 1) return;
    if (s.ok) {
      g.score[g.off]++;
      duelDead(g, 1 - g.off, 'in', 1.5);
      if (g.score[g.off] >= DUEL_GOAL) { g.phase = 'over'; g.fx('over', { win: g.off }); }
      return;
    }
    const w = Math.random() * Math.PI, v = 1.8 + Math.random() * 2.2;
    g.phase = 'loose'; g.clock = Math.max(g.clock, 8); s.vx = Math.cos(w) * v; s.vy = Math.sin(w) * v; s.vz = 3;
    g.fx('miss');
  } else if (g.phase === 'loose') {
    s.vz -= 10 * dt; b.z += s.vz * dt;
    if (b.z < 0.12) { b.z = 0.12; s.vz = Math.abs(s.vz) * 0.5; s.vx *= 0.8; s.vy *= 0.8; }
    b.x = dlClamp(b.x + s.vx * dt, -6, 6); b.y = dlClamp(b.y + s.vy * dt, 0.6, 9.4);
    const q = g.p.filter(n => n.stun <= 0 && dlDist(n, b) < 0.85 && b.z < 1.3 + n.z).sort((m, n) => dlDist(m, b) - dlDist(n, b))[0];
    if (!q) return;
    if (q.i !== g.off) return duelDead(g, q.i, 'defreb');
    g.phase = 'live'; g.shot = null; g.p[1 - g.off].mind.plan = null; q.mind.t = 0.2;
    g.fx('offreb', { i: q.i });
  }
}

/* ================= The computer ================= */
const DUEL_NONE = { x: 0, y: 0, z: false, zp: false, xp: false, cp: false };
function dlTo(q, x, y, stop = 0.12) {
  const dx = x - q.x, dy = y - q.y, l = Math.hypot(dx, dy), f = Math.min(1, l * 2.5) / (l || 1);
  return l < stop ? { x: 0, y: 0 } : { x: dx * f, y: dy * f };
}
// What the computer presses in this step (the same form as a person's input).
function duelAi(g, i, lv, dt) {
  const q = g.p[i], o = g.p[1 - i];
  if (g.phase === 'loose') return { ...DUEL_NONE, ...dlTo(q, g.ball.x, g.ball.y, 0.05) };
  if (g.phase === 'flight') return { ...DUEL_NONE, ...dlTo(q, DUEL_RING.x, DUEL_RING.y + 1.2) };
  if (g.phase !== 'live') return DUEL_NONE;
  return i === g.off ? duelAiOff(g, q, o, lv, dt) : duelAiDef(q, o, lv, dt);
}
function duelAiOff(g, q, o, lv, dt) {
  const k = { ...DUEL_NONE }, m = q.mind;
  if (q.charge >= 0) return { ...k, z: q.charge < m.rel };
  if (m.wind > 0) {   // a short sign before the crossover, so that the defender can answer
    m.wind -= dt;
    return m.wind <= 0 ? { ...k, x: m.side, cp: true } : k;
  }
  const dist = dlDist(q, DUEL_RING), near = dlDist(q, o), front = duelFront(q, o), open = o.stun > 0.1 || o.z > 0 || o.lag > 0.3 || near > 2 || front < -0.1;
  m.t -= dt;
  if (open) m.t = Math.min(m.t, 0.25);
  if (m.t <= 0 && duelFree(q) && q.fake <= 0) {
    m.t = lv.think * (0.7 + Math.random() * 0.6);
    const est = duelChance(q, o, DUEL_BEST + DUEL_GOOD * 0.9), r = Math.random();
    if (g.clock < 2 || est > lv.th + 0.1 + Math.random() * 0.15 || (dist < 2.4 && est > lv.th)) {
      m.rel = DUEL_BEST + (Math.random() + Math.random() + Math.random() - 1.5) * 2 * lv.sd;
      return { ...k, z: true, zp: true };
    }
    if (near < 1.8 && front > 0) {
      if (r < 0.45) { m.side = Math.abs(q.x) > 4.5 ? -Math.sign(q.x) : Math.random() < 0.5 ? -1 : 1; m.wind = 0.28; g.fx('wind', { i: q.i }); return k; }
      if (r < 0.65 && dist < 6) return { ...k, xp: true };
      m.side = -m.side;
    }
  }
  return { ...k, ...(near < 2 && front > 0.5 && !open ? dlTo(q, dlClamp(q.x + m.side * 2.5, -5.5, 5.5), q.y - 1.3) : dlTo(q, DUEL_RING.x, DUEL_RING.y + 0.3, 0.8)) };
}
function duelAiDef(q, o, lv, dt) {
  const k = { ...DUEL_NONE }, m = q.mind;
  m.seen = m.seen || { x: o.x, y: o.y };
  const f = Math.min(1, dt / lv.lag); m.seen.x += (o.x - m.seen.x) * f; m.seen.y += (o.y - m.seen.y) * f;
  if (m.plan && (m.plan.t -= dt) <= 0) {
    m.plan = null;
    if (duelFree(q) && dlDist(q, o) < 2.2) return { ...k, zp: true };
  }
  if (q.reachCd <= 0 && q.reach <= 0 && o.charge < 0 && dlDist(q, o) < 1.25 && Math.random() < lv.steal * dt) return { ...k, xp: true };
  const rx = DUEL_RING.x - m.seen.x, ry = DUEL_RING.y - m.seen.y, l = Math.hypot(rx, ry) || 1, gap = Math.min(l * 0.8, o.charge >= 0 || o.fake > 0 ? 0.95 : 1.15);
  return { ...k, ...dlTo(q, m.seen.x + rx / l * gap, m.seen.y + ry / l * gap) };
}

/* ================= Menu (in the ゲーム screen) ================= */
let dlSel = 0;
try { dlSel = dlClamp(Number(localStorage.getItem('minibas_duel')) || 0, 0, 2); } catch (e) { }
function duelMenu() {
  const z = S.duel;
  $('content').innerHTML = playTabs() + `
  <div class="grid two">
    <section class="card runhero">
      <h2>⛹️ 1on1 <small>何回でも遊べる</small></h2>
      <p>コンピューターと1対1の真剣勝負。攻守交代しながら、先に<b>${DUEL_GOAL}本</b>決めた方の勝ち！</p>
      <div class="seg">${DUEL_LEVELS.map((l, i) => `<button data-duellv="${i}" class="${i === dlSel ? 'on' : ''}">${l.icon} ${l.name}</button>`).join('')}</div>
      <p class="muted">「${DUEL_LEVELS[dlSel].name}」の成績：${z.plays[dlSel]}試合 ${z.wins[dlSel]}勝</p>
      <button class="primary go" id="duelGo">試合開始！</button>
      <p class="muted">${z.today ? '✅ 今日のSPはゲット済み。何回でも挑戦できるよ' : `💎 勝つと SP＋${z.sp}（1日1回）`}</p>
    </section>
    <section class="card"><h2>🎮 操作</h2>
      <table class="duelkeys"><tr><th></th><th>攻め</th><th>守り</th></tr>
        <tr><td><kbd>← ↑ ↓ →</kbd></td><td>ドリブルで動く</td><td>動く</td></tr>
        <tr><td><kbd>Z</kbd></td><td><b>シュート</b><br>押し続けて、緑のところで離す</td><td><b>ブロック</b><br>相手が打つ瞬間に跳ぶ</td></tr>
        <tr><td><kbd>X</kbd></td><td><b>フェイク</b><br>相手が跳んだらチャンス</td><td><b>スティール</b><br>失敗するとすきができる</td></tr>
        <tr><td><kbd>C</kbd></td><td><b>クロスオーバー</b><br>← → と一緒に押す</td><td>―</td></tr></table>
      <ul class="small runhow"><li>相手が近いと、シュートは入りにくい。フェイクやクロスオーバーでずらそう</li><li><b>ゴールの近くで、ピッタリのタイミング</b>で離すと必ず入る<b>ダンク</b>！（相手に跳ばれると出ない）</li><li>同じ技ばかり使うと、読まれてしまう</li><li>攻める時間は${DUEL_CLOCK}秒。外れたシュートは、拾った方のボール</li><li>Esc で一時停止、M で音を消す</li></ul></section>
  </div>`;
  document.querySelectorAll('[data-duellv]').forEach(b => b.onclick = () => { dlSel = Number(b.dataset.duellv); try { localStorage.setItem('minibas_duel', dlSel); } catch (e) { } duelMenu(); });
  $('duelGo').onclick = () => duelOpen(dlSel);
}

/* ================= Game ================= */
let DUEL = null;
const DUEL_KEYS = { ArrowLeft: 'l', ArrowRight: 'r', ArrowUp: 'u', ArrowDown: 'd', KeyZ: 'z', KeyX: 'x', KeyC: 'c' };
function duelOpen(level) {
  if (busy || DUEL) return;
  const layer = document.createElement('div');
  layer.className = 'runlayer';
  layer.innerHTML = '<canvas id="duelCanvas" style="cursor:default"></canvas><div class="runpanel hidden" id="duelPanel"></div>';
  document.body.append(layer);
  document.querySelector('main').inert = true;
  const cv = layer.querySelector('canvas');
  DUEL = { level, layer, cv, ctx: cv.getContext('2d'), keys: {}, press: {}, pops: [], big: null, paused: false, done: false, last: performance.now(), acc: 0, net: 0, zoom: 1, shake: 0, flash: 0 };
  DUEL.g = duelNew([null, DUEL_LEVELS[level]], duelFx);
  duelResize();
  window.addEventListener('resize', duelResize);
  window.addEventListener('keydown', duelKey);
  window.addEventListener('keyup', duelKey);
  window.addEventListener('blur', duelBlur);
  gfxClear();
  requestAnimationFrame(duelFrame);
}
function duelClose() {
  if (!DUEL) return;
  window.removeEventListener('resize', duelResize);
  window.removeEventListener('keydown', duelKey);
  window.removeEventListener('keyup', duelKey);
  window.removeEventListener('blur', duelBlur);
  DUEL.layer.remove(); DUEL = null;
  document.querySelector('main').inert = false;
  render();
}
function duelResize() {
  const r = DUEL, dpr = Math.min(2, window.devicePixelRatio || 1);
  if (!r) return;
  r.W = window.innerWidth; r.H = window.innerHeight;
  r.cv.width = r.W * dpr; r.cv.height = r.H * dpr; r.cv.style.width = r.W + 'px'; r.cv.style.height = r.H + 'px';
  r.ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  r.s = Math.max(20, Math.min((r.W - 40) / 13, (r.H - 110) / 10.4)); r.ox = r.W / 2; r.oy = 66 + r.s * 2;
}
// e.code, not e.key: the keys must also work while Japanese input is on.
function duelKey(e) {
  const r = DUEL, k = DUEL_KEYS[e.code];
  if (!r) return;
  if (e.type === 'keyup') { if (k) r.keys[k] = false; return; }
  if (r.done || e.ctrlKey || e.metaKey || e.altKey) return;
  if (e.code === 'Escape') { e.preventDefault(); if (!e.repeat) duelPause(!r.paused); return; }
  if (r.paused) return;
  if (e.code === 'KeyM' && !e.repeat) gfxMute(!GFX.mute);
  if (k || e.code === 'Space') e.preventDefault();
  if (k && !e.repeat) { r.keys[k] = true; r.press[k] = true; }
}
function duelBlur() { if (DUEL && !DUEL.done && !DUEL.paused) duelPause(true); }
function duelPause(on) {
  const r = DUEL, p = $('duelPanel');
  r.keys = {}; r.press = {};
  if (on && r.g.phase === 'over') return;
  r.paused = on;
  if (!on) { p.classList.add('hidden'); return; }
  p.classList.remove('hidden');
  p.innerHTML = '<h2>一時停止</h2><p class="muted">やめると、この試合は記録されません。</p><div class="row" style="justify-content:center"><button class="primary" id="duelResume">続ける</button><button id="duelQuit">やめる</button></div>';
  $('duelResume').onclick = () => duelPause(false);
  $('duelQuit').onclick = duelClose;
  $('duelResume').focus();
}
function duelFrame(now) {
  const r = DUEL;
  if (!r) return;
  const dt = dlClamp((now - r.last) / 1000, 0, 0.1); r.last = now;
  if (!r.paused) {
    r.acc += dt * (r.g.phase === 'dunk' ? 0.55 : 1);   // a dunk is shown in slow motion
    while (r.acc >= 1 / 60) {
      r.acc -= 1 / 60;
      const k = r.keys, p = r.press; r.press = {};
      const me = { x: (k.r ? 1 : 0) - (k.l ? 1 : 0), y: (k.d ? 1 : 0) - (k.u ? 1 : 0), z: !!k.z, zp: !!p.z, xp: !!p.x, cp: !!p.c };
      duelStep(r.g, [me, duelAi(r.g, 1, r.g.ai[1], 1 / 60)], 1 / 60);
    }
    for (const q of r.pops) q.t += dt;
    r.pops = r.pops.filter(q => q.t < 1.1);
    if (r.big && (r.big.t -= dt) <= 0) r.big = null;
    r.net = Math.max(0, r.net - dt * 2);
    r.shake = Math.max(0, r.shake - dt * 1.8); r.flash = Math.max(0, r.flash - dt * 3);
    const near = !reduceMotion.matches && (r.g.phase === 'dunk' || (r.g.shot?.dunk && r.g.shot.hang > 0));
    r.zoom += ((near ? 1.5 : 1) - r.zoom) * Math.min(1, dt * (near ? 7 : 4));
  }
  duelDraw(r);
  requestAnimationFrame(duelFrame);
}
function duelPop(i, text, color) { const q = DUEL.g.p[i]; DUEL.pops.push({ x: q.x, y: q.y, text, color, t: 0 }); }
function duelBig(text, color, sub = '', t = 1.2) { DUEL.big = { text, color, sub, t }; }
// What happened in the game -> words, sound and sparks. v.i: who did it, v.off: who attacks next (0 = the child).
function duelFx(name, v = {}) {
  const r = DUEL, mine = v.i === 0, off = v.off === 0, mineCol = '#e8622a', foeCol = '#2f7fd0';
  if (!r) return;
  if (name === 'ready') duelBig(off ? 'きみの攻撃！' : 'きみの守り！', off ? mineCol : foeCol, off ? 'Z シュート　X フェイク　C クロスオーバー' : 'Z ブロック　X スティール', 1.1);
  else if (name === 'go') gfxSound('gate');
  else if (name === 'fake') { duelPop(v.i, 'フェイク！', '#7a5cd6'); gfxSound('tink'); }
  else if (name === 'wind') { duelPop(v.i, '！', '#d23b3b'); gfxSound('tink'); }
  else if (name === 'cross' || name === 'jump') gfxSound('jump');
  else if (name === 'ankle') { duelPop(v.i, 'よろけた！', '#d23b3b'); gfxSound('power'); }
  else if (name === 'read') { if (mine) { duelPop(0, '読まれた！', '#555'); gfxSound('bad'); } }
  else if (name === 'reach') { if (!mine) duelPop(1, '手が出た！', foeCol); }
  else if (name === 'reachmiss') { duelPop(v.i, 'スカッ', '#777'); gfxSound('tink'); }
  else if (name === 'shoot') {
    const good = v.timing === 'perfect' || v.timing === 'good';
    if (mine) duelPop(0, { perfect: 'ピッタリ！', good: 'いいね！', early: '早い！', late: '遅い！' }[v.timing], good ? '#1f9d55' : '#d23b3b');
    gfxSound('shot');
  } else if (name === 'in') {
    const q = duelXY(r, DUEL_RING.x, DUEL_RING.y, 1.9); r.net = 1;
    gfxBurst(q.x, q.y, off ? '#4a90d9' : '#f07a36', 26, 30);
    duelBig(off ? '決められた…' : 'ナイスシュート！', off ? foeCol : mineCol); gfxSound(off ? 'hurt' : 'special');
  } else if (name === 'dunkjump') { gfxSound('power'); gfxSound('jump'); r.pops = []; }
  else if (name === 'dunk') {
    const q = duelXY(r, DUEL_RING.x, DUEL_RING.y, 1.9), calm = reduceMotion.matches;
    r.net = 1.6; r.shake = calm ? 0 : 1; r.flash = calm ? 0 : 1;
    for (const col of ['#ffd24d', off ? '#4a90d9' : '#f07a36', '#fff']) gfxBurst(q.x, q.y, col, calm ? 8 : 24, 46);
    duelBig('ダンク！！', off ? foeCol : mineCol, off ? '豪快に決められた…' : '豪快に叩き込んだ！', 1.9);
    gfxSound('hurt', 0.7); gfxSound(off ? 'bad' : 'special');
    if (!off && !calm) confetti();
  } else if (name === 'miss') { r.net = 0.4; duelBig('リバウンド！', '#555', 'ボールを拾おう', 0.8); gfxSound('tink'); }
  else if (name === 'offreb') { duelPop(v.i, mine ? '拾った！' : '拾われた！', '#1f9d55'); gfxSound('pickup'); }
  else if (name === 'clock') { duelBig('時間切れ', '#555', '攻守交代'); gfxSound('bad'); }
  else if (name === 'steal' || name === 'block' || name === 'defreb') {
    duelBig({ steal: 'スティール！', block: 'ブロック！', defreb: 'リバウンド！' }[name], off ? mineCol : foeCol, off ? 'ボールを取った！' : 'ボールを取られた…');
    gfxSound(off ? 'down' : 'bad');
  } else if (name === 'over') {
    const win = v.win === 0;
    duelBig(win ? '勝利！' : '試合終了', win ? mineCol : foeCol, v.dunk ? (win ? '最後は豪快なダンク！！' : '最後はダンクを決められた…') : '', 9); gfxSound(win ? 'win' : 'lose');
    if (win && !reduceMotion.matches) confetti();
    setTimeout(() => { if (DUEL === r) duelEnd(); }, v.dunk ? 2400 : 1500);
  }
}
async function duelEnd() {
  const r = DUEL, score = [...r.g.score], win = score[0] > score[1], up = win && r.level < 2;
  r.done = true;
  let ev = null, err = '';
  try { const next = await req('/api/action', { action: 'duel_finish', level: r.level, score }); S = next; ev = next.event; hud(); } catch (e) { err = e.message; }
  if (DUEL !== r) return;
  const p = $('duelPanel');
  r.big = null;
  p.classList.remove('hidden');
  p.innerHTML = `<h2>${win ? '🏆 きみの勝ち！' : '惜しい！'}</h2><p class="runscore">${score[0]} － ${score[1]}</p>
    ${ev?.gain ? `<p class="tag">💎 SP＋${ev.gain}</p>` : ''}${err ? `<p class="danger">${esc(err)}</p>` : ''}
    <p class="muted">${win ? (up ? `次は「${DUEL_LEVELS[r.level + 1].name}」に挑戦してみよう` : '一番強い相手に勝った！') : 'フェイクで跳ばせてから打つと、入りやすいよ'}</p>
    <div class="row" style="justify-content:center"><button class="primary" id="duelAgain">もう1回</button>
    ${up ? `<button id="duelUp">「${DUEL_LEVELS[r.level + 1].name}」に挑戦</button>` : ''}<button id="duelBack">戻る</button></div>`;
  const again = n => { dlSel = n; duelClose(); duelOpen(n); };
  $('duelAgain').onclick = () => again(r.level);
  if (up) $('duelUp').onclick = () => again(r.level + 1);
  $('duelBack').onclick = duelClose;
  setTimeout(() => $('duelAgain')?.focus(), 700);   // not at once: the keys are still being pressed
}

/* ================= Drawing ================= */
// Court meters to screen pixels; z (height) lifts things up the screen.
function duelXY(r, x, y, z = 0) { return { x: r.ox + x * r.s, y: r.oy + y * r.s * 0.83 - z * r.s * 0.75 }; }
function duelText(c, text, x, y, size, color) {
  c.font = `900 ${size}px "Yu Gothic UI","Meiryo",sans-serif`; c.textAlign = 'center'; c.textBaseline = 'middle'; c.lineJoin = 'round';
  c.lineWidth = Math.max(4, size / 5); c.strokeStyle = '#fff'; c.strokeText(text, x, y); c.fillStyle = color; c.fillText(text, x, y);
}
function duelDraw(r) {
  const c = r.ctx, g = r.g, s = r.s;
  c.fillStyle = '#31506b'; c.fillRect(0, 0, r.W, r.H);
  // a dunk: the camera comes close to the ring, the court goes dark and the shock shakes the screen
  const hoop = duelXY(r, DUEL_RING.x, DUEL_RING.y, 1.4), k = Math.sin(r.shake * 60) * r.shake * s * 0.16;
  c.save(); c.translate(hoop.x + k, hoop.y + k * 0.7 + (r.zoom - 1) * s * 2); c.scale(r.zoom, r.zoom); c.translate(-hoop.x, -hoop.y);
  duelCourt(r, c);
  if (r.zoom > 1.02) {
    const a = g.p[g.off], p = duelXY(r, a.x, a.y, a.z + 0.9), lit = c.createRadialGradient(p.x, p.y, s * 1.2, p.x, p.y, s * 5);
    lit.addColorStop(0, 'rgba(12,20,40,0)'); lit.addColorStop(1, 'rgba(12,20,40,.75)');
    c.fillStyle = lit; c.fillRect(-r.W, -r.H, r.W * 3, r.H * 3);
    if (g.phase === 'dunk') {   // speed lines toward the dunker
      c.strokeStyle = 'rgba(255,240,180,.75)'; c.lineCap = 'round'; c.lineWidth = Math.max(2, s * 0.05);
      for (let i = 0; i < 22; i++) {
        const t = i * 0.2856 + Math.floor(g.time * 24) * 1.7, r0 = s * (1.5 + (i * 7 % 5) * 0.22), r1 = r0 + s * (0.7 + (i * 3 % 4) * 0.4);
        c.beginPath(); c.moveTo(p.x + Math.cos(t) * r0, p.y + Math.sin(t) * r0); c.lineTo(p.x + Math.cos(t) * r1, p.y + Math.sin(t) * r1); c.stroke();
      }
    }
  }
  const ball = duelXY(r, g.ball.x, g.ball.y, g.ball.z), gd = duelXY(r, g.ball.x, g.ball.y);
  c.fillStyle = 'rgba(60,30,10,.28)'; c.beginPath(); c.ellipse(gd.x, gd.y, s * 0.17, s * 0.08, 0, 0, 7); c.fill();
  // things further down the screen are in front; the ring stands at its own place in the order
  const list = [...g.p.map(q => ({ y: q.y, f: () => duelGuy(r, c, q) })), { y: DUEL_RING.y, f: () => duelHoop(r, c) },
    { y: g.phase === 'flight' || g.phase === 'dunk' ? 99 : g.ball.y + 0.06, f: () => drBall(c, ball.x, ball.y, s * 0.2) }];
  list.sort((m, n) => m.y - n.y).forEach(i => i.f());
  for (const q of g.p) if (q.charge >= 0) duelGauge(r, c, q);
  for (const q of r.pops) { const p = duelXY(r, q.x, q.y, 2.4 + q.t * 0.6); c.globalAlpha = dlClamp((1.1 - q.t) * 3, 0, 1); duelText(c, q.text, p.x, p.y, Math.max(18, s * 0.38), q.color); c.globalAlpha = 1; }
  gfxDraw(c);
  c.restore();
  if (r.flash > 0) { c.fillStyle = `rgba(255,255,255,${r.flash * 0.6})`; c.fillRect(0, 0, r.W, r.H); }
  duelHud(r, c);
  if (r.big) {
    const y = r.oy + 4.2 * s;
    c.globalAlpha = dlClamp(r.big.t * 4, 0, 1);
    duelText(c, r.big.text, r.W / 2, y, s * 0.95, r.big.color);
    if (r.big.sub) duelText(c, r.big.sub, r.W / 2, y + s * 0.95, s * 0.4, '#333');
    c.globalAlpha = 1;
  }
}
function duelCourt(r, c) {
  const s = r.s, rect = (x0, y0, x1, y1) => { const a = duelXY(r, x0, y0), b = duelXY(r, x1, y1); c.beginPath(); c.rect(a.x, a.y, b.x - a.x, b.y - a.y); };
  rect(-6.5, 0, 6.5, 10); c.fillStyle = '#e9b878'; c.fill();
  c.fillStyle = 'rgba(150,95,40,.16)';
  for (let x = -6; x <= 6; x += 0.5) { const a = duelXY(r, x, 0), b = duelXY(r, x, 10); c.fillRect(a.x, a.y, 1, b.y - a.y); }
  rect(-2.2, 0, 2.2, 5.2); c.fillStyle = 'rgba(226,106,60,.5)'; c.fill();
  c.strokeStyle = '#fff'; c.lineWidth = Math.max(2, s * 0.06); c.stroke();
  const f = duelXY(r, 0, 5.2), m = duelXY(r, 0, 10);
  c.beginPath(); c.ellipse(f.x, f.y, s * 1.5, s * 1.25, 0, 0, 7); c.stroke();
  c.beginPath(); c.ellipse(m.x, m.y, s * 1.5, s * 1.25, 0, Math.PI, 2 * Math.PI); c.stroke();
  rect(-6.5, 0, 6.5, 10); c.stroke();
}
function duelHoop(r, c) {
  const s = r.s, base = duelXY(r, 0, 0.1), b = duelXY(r, 0, 1.0, 2.1), q = duelXY(r, DUEL_RING.x, DUEL_RING.y, 1.9);
  c.strokeStyle = '#5a6470'; c.lineWidth = s * 0.12; c.beginPath(); c.moveTo(base.x, base.y); c.lineTo(b.x, b.y); c.stroke();
  c.fillStyle = 'rgba(255,255,255,.94)'; c.strokeStyle = '#3b4a5a'; c.lineWidth = Math.max(2, s * 0.05);
  c.beginPath(); c.roundRect(b.x - s * 0.95, b.y - s * 0.85, s * 1.9, s * 1.15, 4); c.fill(); c.stroke();
  c.strokeStyle = '#d23b3b'; c.strokeRect(b.x - s * 0.32, b.y - s * 0.4, s * 0.64, s * 0.48);
  const sway = Math.sin(r.net * 12) * r.net * s * 0.08;
  c.strokeStyle = 'rgba(255,255,255,.95)'; c.lineWidth = Math.max(1, s * 0.03);
  for (let i = -3; i <= 3; i++) { c.beginPath(); c.moveTo(q.x + i * s * 0.11, q.y); c.lineTo(q.x + i * s * 0.06 + sway, q.y + s * 0.5); c.stroke(); }
  c.strokeStyle = '#e8622a'; c.lineWidth = Math.max(3, s * 0.08); c.beginPath(); c.ellipse(q.x, q.y, s * 0.36, s * 0.15, 0, 0, 7); c.stroke();
}
function duelGuy(r, c, q) {
  const s = r.s, g = r.g, me = q.i === 0, p = duelXY(r, q.x, q.y), off = q.i === g.off, skin = '#ffd9b3';
  c.fillStyle = 'rgba(60,30,10,.28)'; c.beginPath(); c.ellipse(p.x, p.y, s * 0.4, s * 0.17, 0, 0, 7); c.fill();
  if (me) { c.strokeStyle = '#ffe14d'; c.lineWidth = Math.max(2, s * 0.06); c.beginPath(); c.ellipse(p.x, p.y, s * 0.48, s * 0.22, 0, 0, 7); c.stroke(); }
  c.save(); c.translate(p.x, p.y - q.z * s * 0.75);
  if (q.stun > 0) c.rotate(Math.sin(g.time * 18) * 0.3);
  else if (off && g.shot?.dunk && g.shot.hang > 0) {   // swinging on the ring (it turns around the hands)
    c.translate(0, -s * 1.35); c.rotate(Math.sin((DUEL_HANG - g.shot.hang) * 11) * 0.22); c.translate(0, s * 1.35);
  }
  c.lineCap = 'round';
  // legs and shoes
  const step = Math.sin(q.walk * 5) * Math.min(1, Math.hypot(q.vx, q.vy) / 2) * s * 0.12;
  for (const e of [-1, 1]) {
    const foot = -s * 0.05 - Math.max(0, e * step);
    c.strokeStyle = skin; c.lineWidth = s * 0.15; c.beginPath(); c.moveTo(e * s * 0.13, -s * 0.35); c.lineTo(e * s * 0.15, foot); c.stroke();
    c.fillStyle = '#333'; c.beginPath(); c.ellipse(e * s * 0.16, foot + s * 0.02, s * 0.12, s * 0.07, 0, 0, 7); c.fill();
  }
  // shorts and shirt
  c.fillStyle = me ? '#b9501a' : '#27588f'; c.beginPath(); c.roundRect(-s * 0.26, -s * 0.5, s * 0.52, s * 0.24, s * 0.08); c.fill();
  c.fillStyle = me ? '#f07a36' : '#3f86d6'; c.beginPath(); c.roundRect(-s * 0.28, -s * 0.9, s * 0.56, s * 0.5, s * 0.14); c.fill();
  c.fillStyle = '#fff'; c.font = `900 ${s * 0.28}px sans-serif`; c.textAlign = 'center'; c.textBaseline = 'middle'; c.fillText(me ? '5' : '8', 0, -s * 0.63);
  // head
  const hy = -s * 1.12, lx = q.look.x * s * 0.1, back = q.look.y < -0.35;
  c.fillStyle = skin; c.beginPath(); c.arc(0, hy, s * 0.3, 0, 7); c.fill();
  c.fillStyle = me ? '#5b3a1e' : '#222a3a'; c.beginPath();
  if (back) c.arc(0, hy - s * 0.02, s * 0.31, 0, 7); else c.arc(0, hy, s * 0.31, Math.PI * 0.95, Math.PI * 2.05);
  c.fill();
  c.fillStyle = me ? '#fff' : '#ffd24d'; c.fillRect(-s * 0.3, hy - s * 0.1, s * 0.6, s * 0.09);
  if (!back) { c.fillStyle = '#222'; for (const e of [-1, 1]) { c.beginPath(); c.arc(lx + e * s * 0.11, hy + s * 0.07, s * 0.035, 0, 7); c.fill(); } }
  // arms: holding the ball up / jumping / reaching / dribbling / hands wide on defense
  const up = q.charge >= 0 || q.fake > 0 || (q.z > 0 && off);
  const arms = up ? [[-0.15, -1.35], [0.15, -1.35]] : q.z > 0 ? [[-0.2, -1.65], [0.2, -1.65]]
    : q.reach > 0 ? [[-0.4, -0.6], [q.look.x * 0.7 || 0.3, -0.5 + q.look.y * 0.3]]
      : off ? [[q.hand < 0 ? -0.5 : -0.36, -0.5], [q.hand > 0 ? 0.5 : 0.36, -0.5]] : [[-0.62, -0.75], [0.62, -0.75]];
  c.strokeStyle = skin; c.lineWidth = s * 0.13;
  arms.forEach(([x, y], i) => { c.beginPath(); c.moveTo((i ? 1 : -1) * s * 0.27, -s * 0.82); c.lineTo(x * s, y * s); c.stroke(); });
  c.restore();
  if (q.stun > 0) duelText(c, '💫', p.x, p.y - s * 1.75, s * 0.4, '#333');
  else if (q.mind.wind > 0 && g.phase === 'live') duelText(c, q.mind.side < 0 ? '◀' : '▶', p.x + q.mind.side * s * 0.8, p.y - s * 0.8, s * 0.5, '#d23b3b');
}
function duelGauge(r, c, q) {
  const s = r.s, p = duelXY(r, q.x, q.y, 2.4), w = s * 2, h = Math.max(12, s * 0.24), x = p.x - w / 2, y = p.y - h / 2, at = v => x + dlClamp(v / 1.25, 0, 1) * w;
  const zone = (d, col) => { c.fillStyle = col; c.fillRect(at(DUEL_BEST - d), y, at(DUEL_BEST + d) - at(DUEL_BEST - d), h); };
  c.fillStyle = '#fff'; c.beginPath(); c.roundRect(x - 3, y - 3, w + 6, h + 6, 6); c.fill();
  c.fillStyle = '#5a6470'; c.fillRect(x, y, w, h);
  zone(DUEL_GOOD, '#9fdc9f'); zone(DUEL_PERFECT, '#1fae55');
  c.fillStyle = '#ff3b30'; c.fillRect(at(q.charge) - 2.5, y - 4, 5, h + 8);
}
function duelHud(r, c) {
  const g = r.g, cx = r.W / 2, jp = '"Yu Gothic UI","Meiryo",sans-serif';
  c.fillStyle = 'rgba(16,32,48,.9)'; c.fillRect(0, 0, r.W, 58); c.fillRect(0, r.H - 34, r.W, 34);
  c.textBaseline = 'middle';
  const side = (dir, label, n, col) => {
    c.fillStyle = '#fff'; c.font = `900 20px ${jp}`; c.textAlign = dir < 0 ? 'right' : 'left'; c.fillText(label, cx + dir * 252, 29);
    for (let i = 0; i < DUEL_GOAL; i++) { c.beginPath(); c.arc(cx + dir * (112 + i * 27), 29, 10, 0, 7); c.fillStyle = i < n ? col : 'rgba(255,255,255,.18)'; c.fill(); }
    c.fillStyle = '#fff'; c.font = '900 34px sans-serif'; c.textAlign = 'center'; c.fillText(n, cx + dir * 68, 31);
  };
  side(-1, 'きみ', g.score[0], '#f07a36'); side(1, `相手（${DUEL_LEVELS[r.level].name}）`, g.score[1], '#4a90d9');
  const t = Math.max(0, Math.ceil(g.clock));
  c.fillStyle = t <= 3 ? '#e03c3c' : '#3a566e'; c.beginPath(); c.roundRect(cx - 32, 8, 64, 42, 10); c.fill();
  c.fillStyle = '#fff'; c.font = '900 26px sans-serif'; c.textAlign = 'center'; c.fillText(t, cx, 31);
  c.font = `700 14px ${jp}`; c.textAlign = 'left'; c.fillText('Esc 一時停止　M 音', 16, 29);
  c.textAlign = 'center'; c.font = `700 15px ${jp}`;
  c.fillText(g.off === 0 ? '【攻め】 矢印：動く　Z を押し続けて緑で離す：シュート　X：フェイク　C＋← →：クロスオーバー' : '【守り】 矢印：動く　Z：ブロック（相手が打つ瞬間）　X：スティール　◀ ▶ と逆に動くとよろける', cx, r.H - 16);
}
