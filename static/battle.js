// Minibas v3 — "あいぼうバトル": a turn-based battle with the three buddies.
// One buddy at a time faces one rival. Each turn: one of 4 moves, a switch, or a tool.
// げんき (HP), speed and attack come from the buddy's six abilities (practice + equipment), and the
// skills learned by practice (★) become strong moves. Three types beat each other in a circle.
// One play costs GP (the server takes it at the start). The rules run here in the page; the server only
// records the start, the tools used and the result, like the other mini games.
// The engine (btNew / btResolve / btFoeChoose) does not touch the screen, so btSim() can measure
// win rates when tuning the rival strength (BT_STAGES[n].p).
'use strict';

/* ================= Rules ================= */
const BT_TYPES = {
  speed: { name: 'スピード', icon: '⚡' },
  shoot: { name: 'シュート', icon: '🎯' },
  guard: { name: 'ガード', icon: '🛡️' },
  none: { name: 'パス', icon: '🏀' },
};
const BT_BEATS = { speed: 'guard', guard: 'shoot', shoot: 'speed' };   // ⚡ beats 🛡, 🛡 beats 🎯, 🎯 beats ⚡
const btEff = (atk, def) => BT_BEATS[atk] === def ? 1.5 : BT_BEATS[def] === atk ? 0.7 : 1;
const BT_BUDDY_TYPE = { rabbit: 'speed', cat: 'shoot', fluff: 'guard' };
const BT_ATK = { speed: 'dribble', shoot: 'shoot', guard: 'defense', none: 'pass' };   // the ability each type of move attacks with
const BT_STATS = ['stamina', 'dribble', 'pivot', 'shoot', 'defense', 'pass'];
const BT_RANK = { '-2': 0.6, '-1': 0.75, '0': 1, '1': 1.3, '2': 1.6 };   // ↑↓ steps of attack and speed
const BT_BASIC = { rabbit: 'ダッシュドライブ', cat: 'ジャンプシュート', fluff: 'ブロックショット' };
// The six skills learned by practice. ★ (1-3) sets the strength; uses per battle = ★ + 2.
const BT_SKILLS = {
  dribble: { type: 'speed', kind: 'attack', power: [60, 70, 80], first: true },
  shoot: { type: 'shoot', kind: 'attack', power: [75, 90, 105] },
  pass: { type: 'none', kind: 'attack', power: [50, 60, 70], relay: true },
  defense: { type: 'guard', kind: 'lower' },
  pivot: { type: 'guard', kind: 'keep' },
  stamina: { type: 'speed', kind: 'boost' },
};
const BT_SKILL_ORDER = ['shoot', 'dribble', 'pass', 'defense', 'pivot', 'stamina'];   // which 2 skills fill the move slots when ★ is equal
const BT_FOE_MOVES = { speed: ['スピードドライブ', 'ハイパードライブ'], shoot: ['ロングシュート', 'スーパーシュート'], guard: ['ボディチェック', 'ダンクブロック'] };
// The timing bar: each damaging attack shows a moving bar, and pressing in the zone makes it stronger
// (your attack) or weaker (the rival's attack = ガード). × damage for パーフェクト / グッド / ミス (no press = ミス).
const BT_TIMING = { attack: { perfect: 1.3, good: 1, miss: 0.75 }, guard: { perfect: 0.5, good: 0.8, miss: 1 } };
const BT_TIMING_ZONE = { perfect: 0.06, good: 0.17 };   // half-widths of the zones (share of the bar)
const BT_TIMING_MS = { attack: 950, guard: 850, boss: 700 };   // time for the marker to cross the bar once
const BT_AUTO = 1700;   // a message moves on by itself after this many ms (a click is faster)
// Rivals. p = strength (about the average of their six abilities); ai = how clever they are:
// 1 random moves, 2 picks good moves + strong move, 3 raises/lowers abilities, 4 switches, 5 eats a snack once.
// A boss charges a big move every third turn. Foe: [name, type, team image, which third of it, boss].
const BT_STAGES = [null,
  { team: 'もくもくフレンズ', p: 15, ai: 1, news: 'わざをえらんで戦おう', foes: [['モコ', 'guard', 'clouds', 0], ['フワ', 'guard', 'clouds', 1], ['クル', 'guard', 'clouds', 2]] },
  { team: 'ドリームキャッツ', p: 82, ai: 1, news: 'タイプの相性（🛡️ガードは🎯シュートに強い）', foes: [['ミケ', 'shoot', 'cats', 0], ['シロ', 'shoot', 'cats', 1], ['チャイ', 'shoot', 'cats', 2]] },
  { team: 'ジャイアントもくもく', p: 120, ai: 2, boss: true, news: 'ボスの「ためわざ」（くるくるキープや交代でしのごう）', foes: [['ジャイアントもくもく', 'guard', 'clouds', 1, { hp: 3, move: 'もくもくプレス', img: 'run_boss1.png' }]] },
  { team: 'スターウルブズ', p: 130, ai: 2, news: 'すばやい相手は先に動く', foes: [['ハヤテ', 'speed', 'wolves', 0], ['ギン', 'speed', 'wolves', 1], ['クロ', 'speed', 'wolves', 2]] },
  { team: 'キャッツ＆ウルブズ', p: 140, ai: 3, news: '相手も能力を上げ下げしてくる', foes: [['ミケ', 'shoot', 'cats', 0], ['ハヤテ', 'speed', 'wolves', 0], ['シロ', 'shoot', 'cats', 1]] },
  { team: 'キングウルフ', p: 150, ai: 4, boss: true, news: '相手が交代してくる。ボスは最後に出てくる', foes: [['ギン', 'speed', 'wolves', 1], ['クロ', 'shoot', 'wolves', 2], ['キングウルフ', 'speed', 'wolves', 0, { hp: 2, move: 'ハウリングダンク', img: 'run_boss2.png' }]] },
  { team: 'ティラノキッズ', p: 165, ai: 5, news: '相手がおやつで回復する', foes: [['レックス', 'guard', 'dinos', 0], ['ガオ', 'shoot', 'dinos', 1], ['チビラ', 'speed', 'dinos', 2]] },
  { team: 'オールスターズ', p: 180, ai: 5, news: '', foes: [['モコ', 'guard', 'clouds', 0], ['ミケ', 'shoot', 'cats', 0], ['ハヤテ', 'speed', 'wolves', 0]] },
  { team: 'ティラノキッズ（本気）', p: 195, ai: 5, news: '', foes: [['ガオ', 'shoot', 'dinos', 1], ['レックス', 'guard', 'dinos', 0], ['チビラ', 'speed', 'dinos', 2]] },
  { team: 'メガティラノ', p: 210, ai: 5, boss: true, news: 'さいごのボス！', foes: [['ガオ', 'shoot', 'dinos', 1], ['チビラ', 'speed', 'dinos', 2], ['メガティラノ', 'guard', 'dinos', 0, { hp: 2, move: 'メガトンダンク', img: 'run_boss3.png' }]] },
  // 11: the Christmas stage (December only, not in the stage list; S.catalog.xmas.battle_stage). Snowmen are drawn by snowmanSVG.
  { team: 'ゆきだるまキッズ', p: 40, ai: 3, boss: true, xmas: true, news: '12月だけの クリスマスステージ！ ボスは さいごに 出てくる', foes: [['ユキ', 'guard', 'snow', 0], ['コロ', 'speed', 'snow', 1], ['ビッグスノー', 'shoot', 'snow', 2, { hp: 2, move: 'スノーボールダンク' }]] },
];
BT_STAGES.forEach((st, n) => { if (st) st.n = n; });
// p = the rivals' strength shown in the menu (rises with the stage). The real rivals are p × BT_SCALE (a boss ×1.1),
// so BT_SCALE also covers what p cannot show: a boss's 3× げんき, the types, how clever the rivals are.
// Set on 2026-11-28 with btSim on the family's real team (うさぎ Lv.20 / ねこ Lv.7 / もふもふ Lv.1), with the timing bar:
//   stage 1 easy (practice), stage 2 about 50 % for a "sometimes lost" player (rand 0.35, timing 'usual'),
//   stage 3 about 12 % even for a good player (rand 0, timing 'good'), and each later stage needs about 10 % more
//   strength than the one before to win as often. Raise a number to make that stage harder.
// BT_FLOOR: the lowest rival strength, as a share of the strongest buddy's strength (see btStrength), so one far-grown
// buddy cannot win the early stages alone. Only stages 1-2: from stage 3 on BT_SCALE is large, and a floor would
// keep those stages out of reach however much the team grows.
// Stage 11 (Christmas) follows the team like stage 1-2: measured 2026-11-30 on the family's team (うさぎ 98 / ねこ 46 /
// もふもふ 26): about 60 % for a "sometimes lost" player and 95 % for a good one. A festive stage, so it should be winnable.
const BT_FLOOR = [0, 0.9, 0.68, 0, 0, 0, 0, 0, 0, 0, 0, 0.75];
const BT_SCALE = [0, 1.02, 1.02, 1.76, 1.3, 1.15, 1.08, 1.45, 1.37, 1.31, 1.19, 1];
const btClamp = x => Math.max(-2, Math.min(2, x));
const btType = t => `${BT_TYPES[t].icon}${BT_TYPES[t].name}`;
const btPower = k => Math.round(BT_STATS.reduce((s, x) => s + S.stats[k].values[x], 0) / BT_STATS.length);

/* ================= Fighters ================= */
function btFighter(side, name, type, v, moves, extra) {
  const max = Math.round((v.stamina * 2 + 30) * (extra.hpMul || 1));
  const base = BT_STATS.reduce((s, x) => s + v[x], 0) / BT_STATS.length * 2 + 30;   // the げんき of an all-round fighter this strong
  return { side, name, type, v, moves, max, hp: max, base, atk: 0, spd: 0, guard: (v.defense * 2 + v.pivot) / 3, out: false, joined: false, keep: false, lastKeep: false, ...extra };
}
const btPicks = s => BT_SKILL_ORDER.filter(x => s.skills[x] > 0).sort((a, b) => s.skills[b] - s.skills[a]).slice(0, 2);
function btSkillMove(key, rank) {
  const t = BT_SKILLS[key], m = { skill: key, rank, name: S.catalog.skills[key].name, type: t.type, kind: t.kind, left: rank + 2, uses: rank + 2 };
  if (t.power) m.power = t.power[rank - 1];
  if (t.first) m.first = true;
  if (t.relay) m.relay = true;
  if (key === 'defense') m.amount = rank >= 3 ? 2 : 1;
  if (key === 'pivot') m.heal = [0, 0, 0.1, 0.2][rank];
  if (key === 'stamina') { m.atk = rank >= 2 ? 2 : 1; m.spd = rank >= 3 ? 2 : 1; }
  return m;
}
// s: the buddy's stats from the server (values include equipment). The 4 slots: the type move, パス, and the 2 best skills.
function btBuddy(k, s = S.stats[k], nm = name(k)) {
  const type = BT_BUDDY_TYPE[k];
  const moves = [{ name: BT_BASIC[k], type, kind: 'attack', power: 40, left: Infinity }, { name: 'パス', type: 'none', kind: 'attack', power: 40, left: Infinity }];
  for (const key of btPicks(s)) moves.push(btSkillMove(key, s.skills[key]));
  return btFighter('me', nm, type, s.values, moves, { key: k, level: s.level, pic: { src: `assets/${k}${s.look}.png` }, hints: btLearnHints(s, k) });
}
// Skills not learned yet, nearest first (the buddy's own two first when equal): shown in the empty move slots.
const BT_OWN = { rabbit: ['dribble', 'stamina'], cat: ['shoot', 'pass'], fluff: ['defense', 'pivot'] };
function btLearnHints(s, k) {
  return BT_SKILL_ORDER.filter(x => !s.skills[x]).map(x => {
    const cat = S.catalog.skills[x].category, days = (s.counts || {})[cat] || 0;
    return { name: S.catalog.skills[x].name, cat, left: Math.max(1, 3 - days), own: BT_OWN[k].includes(x) };
  }).sort((a, b) => a.left - b.left || b.own - a.own);
}
function btFoe(st, strength, [nm, type, team, crop, boss], i) {
  const p = strength * BT_SCALE[st.n] * (boss ? 1.1 : 1), v = {};
  BT_STATS.forEach((s, j) => { v[s] = Math.round(p * (0.92 + ((i + j) % 3) * 0.08)); });
  v[BT_ATK[type]] = Math.round(v[BT_ATK[type]] * 1.15);
  const moves = [{ name: BT_FOE_MOVES[type][0], type, kind: 'attack', power: 40, left: Infinity }, { name: 'パス', type: 'none', kind: 'attack', power: 40, left: Infinity }];
  if (st.ai >= 2) moves.push({ name: BT_FOE_MOVES[type][1], type, kind: 'attack', power: 70, left: 2 });
  if (st.ai >= 3) moves.push({ name: 'きあいだめ', type, kind: 'boost', atk: 1, spd: 0, left: 1 }, { name: 'プレッシャー', type, kind: 'lower', amount: 1, left: 1 });
  return btFighter('foe', nm, type, v, moves, { pic: { team, crop, big: boss?.img, boss: !!boss }, boss: !!boss, bossMove: boss?.move, hpMul: boss?.hp || 1 });
}

/* ================= Engine (no screen) ================= */
// r: the battle. me / foe: 3 fighters (foe may be 1), mi / fi: who is on the court.
// The rivals' strength: the stage's p, but at least BT_FLOOR × the strongest buddy, so one far-grown buddy
// cannot win the early stages alone. A new team (all weak) meets the plain p.
const btTeamTop = team => Math.max(...team.map(f => BT_STATS.reduce((s, x) => s + f.v[x], 0) / BT_STATS.length));
const btStrength = (n, team) => Math.max(BT_STAGES[n].p, Math.round(BT_FLOOR[n] * btTeamTop(team)));
function btNew(n, team, lead = 0) {
  const st = BT_STAGES[n], p = btStrength(n, team);
  const r = { n, st, p, me: team, foe: st.foes.map((f, i) => btFoe(st, p, f, i)), mi: lead, fi: 0, turn: 0, need: null, result: null, foeSwaps: 0, foeSnack: st.ai >= 5 ? 1 : 0, hurt: {} };
  r.me[lead].joined = true; r.foe[0].joined = true;
  return r;
}
const btCur = (r, side) => side === 'me' ? r.me[r.mi] : r.foe[r.fi];
const btSpeed = f => f.v.dribble * BT_RANK[f.spd];
const btPri = a => ['swap', 'tool', 'snack'].includes(a.t) ? 5 : a.t === 'charge' ? 4 : a.t === 'move' && a.m.kind === 'keep' ? 3 : a.t === 'move' && a.m.first ? 1 : 0;
const btSnap = f => ({ name: f.name, type: f.type, pic: f.pic, boss: f.boss, hp: f.hp, max: f.max, atk: f.atk, spd: f.spd, level: f.level });
// Damage is a share of the target's usual げんき (base), so a fair match takes about 4 basic moves at any level:
// 23% × (power ÷ 40) × (attack ÷ guard)^0.75 × type × 0.85-1.15 × timing (BT_TIMING), and ×1.5 for a "ナイスプレー" (1 in 10).
// Lots of 基礎体力 (more げんき than base) makes a fighter last longer; a boss has 2-3× げんき.
function btDamage(f, t, m, R, mul = 1) {
  const a = f.v[BT_ATK[m.type]] * BT_RANK[f.atk], eff = btEff(m.type, t.type), crit = R() < 0.1;
  return { eff, crit, dmg: Math.max(1, Math.round(m.power / 40 * 0.23 * t.base * Math.pow(a / t.guard, 0.75) * eff * (0.85 + R() * 0.3) * (crit ? 1.5 : 1) * mul)) };
}
// One turn. mine: {t:'move', m, to} (to = who takes the relay pass) / {t:'swap', to} / {t:'tool', key}.
// Returns the events for the screen to play back (messages, hits, ...). The state is already final.
// ask(kind, ev, f, m): the timing bar for one attack ('attack' = mine, 'guard' = the rival's) → 'perfect' / 'good' / 'miss'.
async function btResolve(r, mine, R = Math.random, ask = btAutoTiming()) {
  const ev = [], theirs = btFoeChoose(r, R);
  const acts = [{ side: 'me', a: mine, f: btCur(r, 'me') }, { side: 'foe', a: theirs, f: btCur(r, 'foe') }]
    .map(x => ({ ...x, pri: btPri(x.a), sp: btSpeed(x.f), tie: R() }))
    .sort((x, y) => y.pri - x.pri || y.sp - x.sp || x.tie - y.tie);
  for (const x of acts) {
    if (x.f.out || x.f !== btCur(r, x.side) || r.foe.every(f => f.out) || r.me.every(f => f.out)) continue;
    await btDo(r, x.side, x.f, x.a, ev, R, ask);
  }
  for (const f of [...r.me, ...r.foe]) f.keep = false;
  r.turn++;
  btAfter(r, ev);
  return ev;
}
async function btDo(r, side, f, a, ev, R, ask) {
  const other = side === 'me' ? 'foe' : 'me', say = text => ev.push({ t: 'say', text });
  f.lastKeep = a.t === 'move' && a.m.kind === 'keep';
  if (a.t === 'swap') return btSwap(r, side, a.to, ev);
  if (a.t === 'tool') {
    say(`${S.catalog.tools[a.key].name}を つかった！`);
    if (a.key === 'candy') return btHeal(r, side, 0.5, ev);
    if (a.key === 'note') return btRaise(f, side, 1, 1, ev);
    return btLower(btCur(r, other), other, 1, ev);
  }
  if (a.t === 'snack') { r.foeSnack--; say(`${f.name}は おやつを 食べた！`); return btHeal(r, side, 0.4, ev); }
  if (a.t === 'charge') { f.charged = true; ev.push({ t: 'charge', side, on: true }); say(`${f.name}は ちからを ためている…！`); return say('つぎのターンに 大わざが くるぞ！'); }
  let m = a.m;
  if (a.t === 'unleash') { f.charged = false; ev.push({ t: 'charge', side, on: false }); m = { name: f.bossMove, type: f.type, kind: 'attack', power: 120, left: Infinity }; }
  if (m.left !== Infinity) m.left--;
  say(`${f.name}の ${m.name}！`);
  if (m.kind === 'keep') {
    f.keep = true; ev.push({ t: 'keep', side });
    say(`${f.name}は ボールを しっかり キープした！`);
    return m.heal ? btHeal(r, side, m.heal, ev) : undefined;
  }
  if (m.kind === 'boost') return btRaise(f, side, m.atk, m.spd, ev);
  const t = btCur(r, other);
  if (t.keep) { ev.push({ t: 'dodge', side: other }); return say(`${t.name}は くるくるキープで かわした！`); }
  if (m.kind === 'lower') return btLower(t, other, m.amount, ev);
  const kind = side === 'me' ? 'attack' : 'guard', hit = await ask(kind, ev, f, m);
  if (r.quit) return;
  const { dmg, eff, crit } = btDamage(f, t, m, R, BT_TIMING[kind][hit]);
  ev.push({ t: 'timing', side, kind, hit });
  t.hp = Math.max(0, t.hp - dmg);
  ev.push({ t: 'hit', side: other, dmg, eff, hp: t.hp, max: t.max });
  if (crit) say('ナイスプレー！ いつもより きいた！');
  if (eff > 1) say('◎ よくきいた！'); else if (eff < 1) say('△ あまり きいていない…');
  if (side === 'foe') r.hurt[f.type] = (r.hurt[f.type] || 0) + dmg;
  if (t.hp <= 0) { t.out = true; ev.push({ t: 'out', side: other }); say(`${t.name}は ヘトヘトに なった！`); }
  if (m.relay && a.to != null && !r.me[a.to].out && r.foe.some(x => !x.out)) btSwap(r, side, a.to, ev, true);
}
function btSwap(r, side, to, ev, relay = false) {
  const f = btCur(r, side);
  f.atk = 0; f.spd = 0; f.lastKeep = false;
  if (side === 'me') r.mi = to; else { r.fi = to; r.foeSwaps++; }
  const g = btCur(r, side); g.joined = true;
  ev.push({ t: 'say', text: relay ? `${f.name}は ${g.name}に パスを つないだ！` : side === 'me' ? `もどって、${f.name}！` : `相手は ${f.name}を ひっこめた！` });
  ev.push({ t: 'hide', side }, { t: 'show', side, f: btSnap(g) });
  ev.push({ t: 'say', text: side === 'me' ? `いけっ、${g.name}！` : `${g.name}が 出てきた！` });
}
function btHeal(r, side, rate, ev) {
  const f = btCur(r, side), before = f.hp;
  f.hp = Math.min(f.max, f.hp + Math.round(f.max * rate));
  ev.push({ t: 'heal', side, n: f.hp - before, hp: f.hp, max: f.max });
  ev.push({ t: 'say', text: f.hp > before ? `${f.name}の げんきが ${f.hp - before} 回復した！` : `${f.name}の げんきは まんタンだ！` });
}
function btRaise(f, side, atk, spd, ev) {
  const a = btClamp(f.atk + atk) - f.atk, s = btClamp(f.spd + spd) - f.spd;
  f.atk += a; f.spd += s;
  ev.push({ t: 'stat', side, atk: f.atk, spd: f.spd });
  const parts = [a && `攻撃が ${a}だん`, s && `すばやさが ${s}だん`].filter(Boolean);
  ev.push({ t: 'say', text: parts.length ? `${f.name}の ${parts.join('、')} 上がった！` : `${f.name}は これ以上 上がらない！` });
}
function btLower(t, side, n, ev) {
  const d = t.atk - btClamp(t.atk - n);
  t.atk -= d;
  ev.push({ t: 'stat', side, atk: t.atk, spd: t.spd });
  ev.push({ t: 'say', text: d ? `${t.name}の 攻撃が ${d}だん 下がった！` : `${t.name}の 攻撃は これ以上 下がらない！` });
}
function btAfter(r, ev) {
  if (r.foe.every(f => f.out)) { r.result = 'win'; return; }
  if (r.me.every(f => f.out)) { r.result = 'lose'; return; }
  if (btCur(r, 'foe').out) {
    r.fi = btFoeNext(r);
    const g = btCur(r, 'foe'); g.joined = true;
    ev.push({ t: 'show', side: 'foe', f: btSnap(g) }, { t: 'say', text: g.boss ? `ボスの ${g.name}が あらわれた！` : `相手は ${g.name}を 出した！` });
  }
  if (btCur(r, 'me').out) r.need = 'swap';
}
// The next rival after one is worn out. A boss always comes last; clever teams pick a good match.
function btFoeNext(r) {
  const me = btCur(r, 'me'), left = r.foe.map((g, i) => ({ g, i })).filter(x => !x.g.out);
  const pool = left.some(x => !x.g.boss) ? left.filter(x => !x.g.boss) : left;
  if (r.st.ai >= 4 && !me.out) pool.sort((a, b) => (btEff(b.g.type, me.type) - btEff(me.type, b.g.type)) - (btEff(a.g.type, me.type) - btEff(me.type, a.g.type)));
  return pool[0].i;
}
const btGuess = (f, t, m) => m.power * f.v[BT_ATK[m.type]] * btEff(m.type, t.type);
function btFoeChoose(r, R) {
  const f = btCur(r, 'foe'), me = btCur(r, 'me'), ai = r.st.ai;
  if (f.boss) {
    if (f.charged) return { t: 'unleash' };
    f.cycle = (f.cycle || 0) + 1;
    if (f.cycle % 3 === 0) return { t: 'charge' };
  }
  if (r.foeSnack > 0 && f.hp < f.max * 0.35 && R() < 0.7) return { t: 'snack' };
  if (ai >= 4 && !f.boss && r.foeSwaps < 2 && btEff(me.type, f.type) > 1 && R() < 0.6) {
    const c = r.foe.map((g, i) => ({ g, i })).filter(x => x.i !== r.fi && !x.g.out && !x.g.boss && btEff(me.type, x.g.type) <= 1);
    if (c.length) return { t: 'swap', to: c.sort((a, b) => btEff(b.g.type, me.type) - btEff(a.g.type, me.type))[0].i };
  }
  const ready = f.moves.filter(m => m.left > 0);
  if (ai >= 3) {
    const boost = ready.find(m => m.kind === 'boost'), lower = ready.find(m => m.kind === 'lower');
    if (boost && f.atk < 1 && R() < 0.2) return { t: 'move', m: boost };
    if (lower && me.atk > -1 && R() < 0.15) return { t: 'move', m: lower };
  }
  const atk = ready.filter(m => m.kind === 'attack');
  if (ai >= 2 && R() < 0.65) return { t: 'move', m: atk.reduce((b, m) => btGuess(f, me, m) > btGuess(f, me, b) ? m : b) };
  return { t: 'move', m: atk[Math.floor(R() * atk.length)] };
}
const btReplace = (r, to) => { const ev = []; r.mi = to; r.need = null; const g = r.me[to]; g.joined = true; ev.push({ t: 'show', side: 'me', f: btSnap(g) }, { t: 'say', text: `いけっ、${g.name}！` }); return ev; };
const btBench = r => r.me.map((g, i) => i).filter(i => i !== r.mi && !r.me[i].out);

/* ================= Tuning (run in the browser console) ================= */
// A player who mostly plays well: strongest move, dodges a charged boss move, switches away from a bad match.
// rand = how often the player picks at random instead (0.35 = "sometimes lost", like the other games).
function btAutoPick(r, R, rand) {
  const f = btCur(r, 'me'), t = btCur(r, 'foe'), bench = btBench(r);
  const ready = f.moves.filter(m => m.left > 0 && !(m.kind === 'keep' && f.lastKeep));
  const relay = m => ({ t: 'move', m, to: m.relay && bench.length ? bench[Math.floor(R() * bench.length)] : null });
  if (R() < rand) return relay(ready[Math.floor(R() * ready.length)]);
  const keep = ready.find(m => m.kind === 'keep');
  if (t.charged && keep) return { t: 'move', m: keep };
  if (btEff(t.type, f.type) > 1 && R() < 0.5) { const b = bench.find(i => btEff(t.type, r.me[i].type) < 1); if (b != null) return { t: 'swap', to: b }; }
  const boost = ready.find(m => m.kind === 'boost');
  if (boost && f.atk < 1 && f.hp > f.max * 0.6 && R() < 0.3) return { t: 'move', m: boost };
  return relay(ready.filter(m => m.kind === 'attack').reduce((b, m) => btGuess(f, t, m) * (1 + (m.first ? 0.05 : 0)) > btGuess(f, t, b) ? m : b));
}
// A test team: every ability = q (the type ability ×1.15), each buddy knows its two own skills at ★rank.
function btTestTeam(q, rank = 1) {
  const own = BT_OWN;
  return kinds.map(([k]) => {
    const v = Object.fromEntries(BT_STATS.map(s => [s, q])); v[BT_ATK[BT_BUDDY_TYPE[k]]] = Math.round(q * 1.15);
    return btBuddy(k, { values: v, level: 1, look: 1, counts: {}, skills: Object.fromEntries(BT_SKILL_ORDER.map(x => [x, own[k].includes(x) ? rank : 0])) }, k);
  });
}
// A player's timing for btSim: how often パーフェクト / グッド (the rest is ミス).
const BT_TIMING_SIM = { usual: [0.3, 0.45], good: [0.6, 0.35] };
const btAutoTiming = (skill = 'usual', R = Math.random) => () => { const [p, g] = BT_TIMING_SIM[skill], x = R(); return x < p ? 'perfect' : x < p + g ? 'good' : 'miss'; };
// Win rate of stage n. team: () => fighters (default: the real buddies now). rand / timing: how well the player plays
// (0.35 + 'usual' = "sometimes lost", 0 + 'good' = a good player). Run with await: await btSim(2).
async function btSim(n, team = () => kinds.map(([k]) => btBuddy(k)), trials = 500, rand = 0.35, timing = 'usual') {
  const ask = btAutoTiming(timing);
  let win = 0, turns = 0;
  for (let i = 0; i < trials; i++) {
    const r = btNew(n, team(), i % 3);
    while (!r.result && r.turn < 300) {
      if (r.need) { const b = btBench(r); r.mi = b.sort((x, y) => btEff(r.me[y].type, btCur(r, 'foe').type) - btEff(r.me[x].type, btCur(r, 'foe').type))[0]; r.need = null; r.me[r.mi].joined = true; continue; }
      await btResolve(r, btAutoPick(r, Math.random, rand), Math.random, ask);
    }
    win += r.result === 'win'; turns += r.turn;
  }
  return { win: Math.round(win / trials * 100), turns: Math.round(turns / trials) };
}

/* ================= Menu (in the ゲーム screen) ================= */
let btSel = null, btLead = null;
function btMoveLine(m) {
  return `<li class="${m.type}"><span>${BT_TYPES[m.type].icon} ${esc(m.name)}</span>${m.rank ? `<span class="stars">${'★'.repeat(m.rank)}</span>` : ''}</li>`;
}
function btMenu() {
  const rec = S.data.battle, C = S.catalog, gp = S.coach.gp.available, cost = C.run_cost;
  const XS = C.xmas?.battle_stage, xm = XM();
  if (!btSel || (btSel > rec.unlocked && !(btSel === XS && xm))) btSel = rec.unlocked;
  const xs = btSel === XS, free = xs && xm.free, price = free ? 'むりょう' : `${cost}GP`;
  if (!btLead) btLead = S.data.active;
  const st = BT_STAGES[btSel], ids = kinds.map(([k]) => k), team = Math.round(ids.reduce((s, k) => s + btPower(k), 0) / 3);
  const card = n => {
    const best = rec.best[n], lock = n > rec.unlocked;
    return `<button class="rstage ${n === btSel ? 'on' : ''} ${lock ? 'lock' : ''}" data-btstage="${n}" ${lock ? 'disabled' : ''}>
      <b>${lock ? '🔒' : 'ステージ' + n}</b>${BT_STAGES[n].boss ? '<span class="tag">ボス</span>' : ''}
      <span class="stars">${lock ? '' : [1, 2, 3].map(i => best && best.stars >= i ? '★' : '☆').join('')}</span>
      <small>${best ? 'ベスト ' + best.score : lock ? `ステージ${n - 1}をクリア` : 'まだクリアしていない'}</small></button>`;
  };
  const member = k => {
    const f = btBuddy(k), empty = [0, 1].slice(0, 4 - f.moves.length).map(i => f.hints[i]);
    return `<button class="btmember ${k === btLead ? 'on' : ''}" data-btlead="${k}">
      <img src="${f.pic.src}" alt=""><div class="btmi"><div class="row between"><b>${esc(f.name)}</b><span class="bttype ${f.type}">${btType(f.type)}</span></div>
      <small class="muted">Lv.${f.level} ／ げんき ${f.max} ／ つよさ ${btPower(k)}</small>
      <ul class="btmovelist">${f.moves.map(btMoveLine).join('')}${empty.map(h => `<li class="empty">${h ? `？ ${esc(h.cat)}をあと${h.left}日練習で『${esc(h.name)}』` : '？'}</li>`).join('')}</ul></div>
      ${k === btLead ? '<em>さいしょに出る</em>' : ''}</button>`;
  };
  const foe = (f, i) => `<div class="btfoeitem">${btPicHTML({ team: f[2], crop: f[3], boss: !!f[4] })}<b>${esc(f[0])}</b><span class="bttype ${f[1]}">${btType(f[1])}</span>${f[4] ? '<span class="tag">ボス</span>' : ''}</div>`;
  $('content').innerHTML = playTabs() + `
  <div class="grid two">
    <section class="card runhero">
      <h2>🐾 あいぼうバトル <small>1回 ${cost}GP</small></h2>
      <p>あいぼう3人で、相手チームと1人ずつ勝負！ 相手を3人とも先にヘトヘトにしたら勝ち。</p>
      <ul class="small runhow"><li>1ターンに1つ：わざ・こうたい・どうぐ。すばやい子が先に動く</li>
        <li>⚡スピードは🛡️ガードに、🛡️ガードは🎯シュートに、🎯シュートは⚡スピードに強い（1.5倍）</li>
        <li>練習でおぼえた技（★）が「とくいわざ」になる。★が多いほど強い</li>
        <li>攻撃のときと 守るときは、バーの🟨で タイミングよく おす（スペース・クリック）。パーフェクトだと よくきく・ダメージが へる</li>
        <li>能力は練習と装備で上がる。基礎体力が多いほど げんきが多い</li>
        <li>道具は1バトル${C.battle_tools}回まで（使うと1こへる）</li></ul>
      <p class="muted" style="margin:6px 0">さいしょに出る子をえらんでね</p>
      <div class="btteam">${ids.map(member).join('')}</div>
      <p class="gpline">🪙 GP <b>${gp}</b> <span class="muted">／ あと${Math.floor(gp / cost)}回あそべる</span></p>
      <button class="primary go" id="btGo" ${gp < cost && !free ? 'disabled' : ''}>${xs ? '🎄 クリスマスステージ' : 'ステージ' + btSel}をスタート（${price}）</button>
      ${gp < cost && !free ? `<p class="muted">GPは、パパの家事・対戦の勝利・おねがい達成でたまるよ${xm ? '。クリスマスステージは、練習した日なら1回むりょう！' : ''}</p>` : ''}
    </section>
    <section class="card"><h2>ステージ <small>クリアすると次のステージ</small></h2>${xm ? xmasBattleCard(xs) : ''}<div class="rstages">${Array.from({ length: C.run_stages }, (_, i) => card(i + 1)).join('')}</div>
      <div class="btstageinfo ${xs ? 'xmas' : ''}">
        <h3>${xs ? '🎄 クリスマスステージ' : 'ステージ' + btSel}：${esc(st.team)}</h3>
        ${xs ? `<p>${free ? '🎁 今日は練習したから <b>1回むりょう</b>で あそべるよ！' : xm.free === false && S.data.xmas.free === xm.today ? '今日の むりょうの1回は つかったよ。また明日、練習してからあそぼう' : `🏀 今日 練習すると、1回むりょうで あそべるよ（ふだんは ${cost}GP）`}</p>` : ''}
        <div class="btfoelist">${st.foes.map(foe).join('')}</div>
        <p>相手のつよさ <b>${btStrength(btSel, ids.map(k => btBuddy(k)))}</b> ／ きみのチーム <b>${team}</b> <span class="muted">（${ids.map(k => `${esc(name(k))} ${btPower(k)}`).join('・')}）</span></p>
        ${st.news ? `<p>🆕 ${esc(st.news)}</p>` : ''}
        <p class="muted">★1 勝つ ／ ★2 だれもヘトヘトにならずに勝つ ／ ★3 3人とも出て、だれもヘトヘトにならずに勝つ</p>
      </div>
      <p class="muted">あそんだ回数 ${rec.plays}回。勝っても経験値・SPはふえないよ（育つのは練習だけ）。</p></section>
  </div>`;
  document.querySelectorAll('[data-btstage]').forEach(b => b.onclick = () => { btSel = Number(b.dataset.btstage); btMenu(); });
  document.querySelectorAll('[data-btlead]').forEach(b => b.onclick = () => { btLead = b.dataset.btlead; btMenu(); });
  $('btGo').onclick = () => btBegin();
}
// trial = a free try started from Mama's coach screen: any stage, no GP, tools not used up, nothing recorded.
async function btBegin(trial = false, stage = btSel) {
  if (busy || BT) return;
  busy = true;
  try {
    const next = await req('/api/action', { action: 'run_start', game: 'battle', stage, trial });
    S = next; hud();
    btOpen(next.event.id, next.event.stage, trial);
    if (BT) BT.free = !!next.event.free;
  } catch (e) { tell(e.message); } finally { busy = false; }
}

/* ================= Battle screen ================= */
let BT = null;
const BT_IMG = {};
const BT_TEAM_TOP = { clouds: 0.33, cats: 0.1, wolves: 0.08, dinos: 0.34 };   // the team pictures: share of the height taken by the team name
// Optional boss pictures (assets/run_boss1-3.png, shared with シュートラッシュ). Without one, the team picture is used.
function btLoadImg(name) {
  if (name in BT_IMG) return Promise.resolve(BT_IMG[name]);
  return new Promise(res => {
    const img = new Image(), done = ok => { BT_IMG[name] = ok; res(ok); };
    img.onload = () => done(true); img.onerror = () => done(false);
    img.src = 'assets/' + name;
    setTimeout(() => { if (!(name in BT_IMG)) res(false); }, 800);
  });
}
function btPicHTML(p) {
  if (p.src) return `<img src="${p.src}" alt="">`;
  if (p.team === 'snow') return snowmanSVG(p.crop, p.boss);
  if (p.big && BT_IMG[p.big]) return `<img src="assets/${p.big}" alt="">`;
  const top = BT_TEAM_TOP[p.team] || 0;   // skip the team name written at the top of the picture
  return `<span class="btcrop" style="background-image:url(assets/${p.team}.png);background-size:300% ${100 / (1 - top)}%;background-position:${p.crop * 50}% 100%;aspect-ratio:62/${Math.round(85 * (1 - top))}"></span>`;
}
function btOpen(id, n, trial = false) {
  const lead = Math.max(0, kinds.findIndex(([k]) => k === (btLead || S.data.active)));
  const r = btNew(n, kinds.map(([k]) => btBuddy(k)), lead);
  Object.assign(r, { id, trial, tools: 0, timeout: !!S.coach.effects.timeout, quit: false, done: false, wake: null, pick: null });
  const layer = document.createElement('div');
  layer.className = 'btlayer';
  layer.innerHTML = `
    <div class="btbar"><b>${r.st.xmas ? '🎄 クリスマスステージ' : 'ステージ' + n}　${esc(r.st.team)}</b>${trial ? '<span class="tag">ためし遊び</span>' : ''}<span class="grow"></span><button id="btQuit">⏸ やめる</button></div>
    <div class="btfield">
      <div class="btzone foe"><div class="btplate" id="btPlate_foe"></div><div class="btspot"><div class="btsprite" id="btSprite_foe"></div></div></div>
      <div class="btzone me"><div class="btspot"><div class="btsprite" id="btSprite_me"></div></div><div class="btplate" id="btPlate_me"></div></div>
    </div>
    <div class="btmsg" id="btMsg"><p id="btText"></p><span class="btnext">▼</span></div>
    <div class="btcmd" id="btCmd"></div>
    <div class="runpanel hidden" id="btPanel"></div>`;
  document.body.append(layer);
  document.querySelector('main').inert = true;
  r.layer = layer;
  BT = r;
  window.addEventListener('keydown', btKey);
  layer.addEventListener('click', e => { if (!e.target.closest('button')) btWake(); });
  $('btQuit').onclick = () => btPause(true);
  btRun(r);
}
function btClose() {
  if (!BT) return;
  window.removeEventListener('keydown', btKey);
  BT.layer.remove();
  BT = null;
  document.querySelector('main').inert = false;
  render();
}
function btKey(e) {
  const r = BT;
  if (!r) return;
  if (e.key === 'Escape') { e.preventDefault(); if (!r.done) btPause($('btPanel').classList.contains('hidden')); return; }
  if ((e.key === 'Enter' || e.key === ' ') && r.wake) { e.preventDefault(); if (!e.repeat) btWake(); }
}
const btWake = () => BT?.wake?.();
const btWait = ms => new Promise(res => setTimeout(res, ms));
function btSay(text) {
  const r = BT;
  if (!r || r.quit) return Promise.resolve();
  $('btText').textContent = text;
  $('btMsg').classList.add('wait');
  return new Promise(res => {
    const done = () => { clearTimeout(tm); if (r.wake === done) r.wake = null; $('btMsg')?.classList.remove('wait'); res(); };
    const tick = () => { if (r.paused) tm = setTimeout(tick, 300); else done(); };   // the message waits while the pause panel is open
    let tm = setTimeout(tick, BT_AUTO);
    r.wake = done;
  });
}
function btPause(on) {
  const r = BT, p = $('btPanel');
  if (!r || r.done) return;
  r.paused = on;
  if (!on) { p.classList.add('hidden'); return; }
  p.classList.remove('hidden');
  p.innerHTML = `<h2>一時停止</h2><p class="muted">${r.trial ? 'ためし遊び中です。' : r.free ? 'やめると、今日の むりょうの1回は もどりません。' : `やめると、このバトルの${S.catalog.run_cost}GPはもどりません。`}</p><div class="row" style="justify-content:center"><button class="primary" id="btResume">つづける</button><button id="btGiveUp">やめる</button></div>`;
  $('btResume').onclick = () => btPause(false);
  $('btGiveUp').onclick = () => { r.paused = false; r.quit = true; r.wake?.(); r.pick?.(null); btEnd(false); };
  $('btResume').focus();
}

/* ----- drawing ----- */
function btShow(side, f) {
  const el = $('btSprite_' + side);
  el.className = `btsprite ${side} ${f.boss ? 'boss' : ''} ${f.pic.team === 'snow' ? 'snowfoe' : ''} enter`;
  el.innerHTML = btPicHTML(f.pic);
  $('btPlate_' + side).innerHTML = `<div class="row between"><b>${esc(f.name)}</b><span class="bttype ${f.type}">${btType(f.type)}</span></div>
    <div class="bthp"><i id="btHp_${side}"></i></div>
    <div class="row between"><span class="btstat" id="btStat_${side}"></span><small class="bthpnum" id="btHpNum_${side}"></small></div>
    <div class="btballs" id="btBalls_${side}"></div>`;
  btHp(side, f.hp, f.max); btStat(side, f.atk, f.spd); btBalls(side);
}
function btHp(side, hp, max) {
  const bar = $('btHp_' + side), pct = hp / max * 100;
  bar.style.width = pct + '%';
  bar.className = pct <= 20 ? 'low' : pct <= 50 ? 'mid' : '';
  $('btHpNum_' + side).textContent = `げんき ${hp}／${max}`;
}
function btStat(side, atk, spd) {
  const chip = (label, n) => n ? `<span class="${n > 0 ? 'up' : 'down'}">${label}${n > 0 ? '↑' : '↓'}${Math.abs(n)}</span>` : '';
  $('btStat_' + side).innerHTML = chip('こうげき', atk) + chip('すばやさ', spd);
}
function btBalls(side) {
  const team = BT[side];
  $('btBalls_' + side).innerHTML = (side === 'me' ? 'みかた ' : 'あいて ') + team.map(f => `<i class="${f.out ? 'out' : ''}">●</i>`).join('');
}
function btFx(side, cls, ms = 600) {
  const el = $('btSprite_' + side);
  el.classList.remove('enter', cls); void el.offsetWidth; el.classList.add(cls);
  if (ms) setTimeout(() => el.classList.remove(cls), ms);
}
function btPop(side, text, cls) {
  const s = document.createElement('span');
  s.className = 'btpop ' + cls; s.textContent = text;
  $('btSprite_' + side).parentElement.append(s);
  setTimeout(() => s.remove(), 1000);
}
async function btPlay(ev) {
  for (const e of ev) {
    if (!BT || BT.quit) return;
    if (e.t === 'say') await btSay(e.text);
    else if (e.t === 'hit') { btHp(e.side, e.hp, e.max); btFx(e.side, 'hit'); btPop(e.side, `−${e.dmg}`, e.eff > 1 ? 'good' : e.eff < 1 ? 'bad' : ''); await btWait(450); }
    else if (e.t === 'heal') { btHp(e.side, e.hp, e.max); if (e.n) btPop(e.side, `＋${e.n}`, 'heal'); await btWait(350); }
    else if (e.t === 'stat') btStat(e.side, e.atk, e.spd);
    else if (e.t === 'out') { btFx(e.side, 'out', 0); btBalls(e.side); await btWait(500); }
    else if (e.t === 'hide') { btFx(e.side, 'out', 0); await btWait(300); }
    else if (e.t === 'show') { btShow(e.side, e.f); await btWait(300); }
    else if (e.t === 'keep' || e.t === 'dodge') btFx(e.side, 'keep', 700);
    else if (e.t === 'charge') $('btSprite_' + e.side).classList.toggle('charge', e.on);
  }
}

/* ----- commands ----- */
function btCmdArea(html, busyNow = false) {
  const c = $('btCmd');
  c.innerHTML = html; c.inert = busyNow; c.classList.toggle('busy', busyNow);
}
function btMoveBtn(m, i, f, t) {
  const why = m.left <= 0 ? 'もう使えない' : m.kind === 'keep' && f.lastKeep ? '2回つづけては使えない' : '';
  const eff = m.kind === 'attack' ? btEff(m.type, t.type) : 1;
  const desc = m.skill ? btSkillText(m) : `威力${m.power}`;
  return `<button class="btmove ${m.type}" data-btmove="${i}" ${why ? 'disabled' : ''}>
    <span class="mt">${BT_TYPES[m.type].icon} ${esc(m.name)}${m.rank ? ` <span class="stars">${'★'.repeat(m.rank)}</span>` : ''}</span>
    <small>${why || desc}</small>
    <span class="mf">${eff > 1 ? '<em class="good">◎よくきく</em>' : eff < 1 ? '<em class="bad">△いまいち</em>' : '<em></em>'}${m.uses ? `<span>のこり ${m.left}/${m.uses}</span>` : ''}</span></button>`;
}
function btSkillText(m) {
  return m.skill === 'dribble' ? `かならず先に動ける・威力${m.power}`
    : m.skill === 'shoot' ? `強い攻撃・威力${m.power}`
    : m.skill === 'pass' ? `攻撃して ひかえと交代・威力${m.power}`
    : m.skill === 'defense' ? `相手の攻撃を${m.amount}だん下げる`
    : m.skill === 'pivot' ? `このターン相手のわざをかわす${m.heal ? `・げんき${m.heal * 100}%回復` : ''}`
    : `攻撃${m.atk}だん・すばやさ${m.spd}だん上げる`;
}
// Waits for the player's action for this turn. Resolves with an action, or null when the battle was stopped.
function btCommand() {
  return new Promise(res => { BT.pick = a => { BT.pick = null; res(a); }; btMain(); });
}
function btMain() {
  const r = BT, f = btCur(r, 'me'), t = btCur(r, 'foe'), bench = btBench(r), C = S.catalog;
  $('btText').textContent = `${f.name}は どうする？`;
  const slots = [0, 1, 2, 3].map(i => f.moves[i] ? btMoveBtn(f.moves[i], i, f, t) : (h => `<button class="btmove empty" disabled><span class="mt">？ まだない</span><small>${h ? `${esc(h.cat)}をあと${h.left}日練習で『${esc(h.name)}』` : 'ぜんぶ おぼえた！'}</small></button>`)(f.hints[i - f.moves.length]));
  btCmdArea(`<div class="btmoves">${slots.join('')}</div>
    <div class="btside">
      <button id="btSwap" ${bench.length ? '' : 'disabled'}>🔁 こうたい</button>
      <button id="btTool" ${r.tools >= C.battle_tools ? 'disabled' : ''}>🎒 どうぐ <small>あと${C.battle_tools - r.tools}回</small></button>
      ${r.timeout ? '<button id="btTimeout">⏱️ タイムアウト <small>監督</small></button>' : ''}</div>`);
  document.querySelectorAll('[data-btmove]').forEach(b => b.onclick = () => {
    const m = f.moves[Number(b.dataset.btmove)];
    if (!m.relay || bench.length < 2) return r.pick?.({ t: 'move', m, to: m.relay ? bench[0] ?? null : null });
    btPicker('だれに パスを つなぐ？', false, to => to == null ? btMain() : r.pick?.({ t: 'move', m, to }));
  });
  $('btSwap').onclick = () => btPicker('だれと こうたいする？', false, to => to == null ? btMain() : r.pick?.({ t: 'swap', to }));
  $('btTool').onclick = btTools;
  if ($('btTimeout')) $('btTimeout').onclick = async () => {
    r.timeout = false; btCmdArea($('btCmd').innerHTML, true);
    const ev = [{ t: 'say', text: `${S.coach.name}の タイムアウト！ さくせんタイム！` }]; btHeal(r, 'me', 0.2, ev);
    await btPlay(ev);
    if (!r.quit) btMain();
  };
}
function btPicker(title, forced, done) {
  const r = BT, t = btCur(r, 'foe');
  $('btText').textContent = title;
  btCmdArea(`<div class="btpick">${btBench(r).map(i => {
    const g = r.me[i], good = btEff(g.type, t.type) > 1, bad = btEff(t.type, g.type) > 1;
    return `<button data-btto="${i}"><img src="${g.pic.src}" alt=""><span><span class="row between"><b>${esc(g.name)}</b><span class="bttype ${g.type}">${btType(g.type)}</span></span>
      <span class="bthp"><i class="${g.hp / g.max <= 0.2 ? 'low' : g.hp / g.max <= 0.5 ? 'mid' : ''}" style="width:${g.hp / g.max * 100}%"></i></span>
      <small>げんき ${g.hp}／${g.max}${good ? ' <em class="good">◎相手に強い</em>' : bad ? ' <em class="bad">△相手がにがて</em>' : ''}</small></span></button>`;
  }).join('')}${forced ? '' : '<button id="btBack" class="btback">もどる</button>'}</div>`);
  document.querySelectorAll('[data-btto]').forEach(b => b.onclick = () => done(Number(b.dataset.btto)));
  if ($('btBack')) $('btBack').onclick = () => done(null);
}
function btTools() {
  const r = BT, have = S.data.game.tools;
  $('btText').textContent = 'どの道具を つかう？';
  btCmdArea(`<div class="btpick">${Object.entries(S.catalog.tools).map(([k, t]) => {
    const n = have[k], ok = n > 0 || r.trial;
    return `<button data-bttool="${k}" ${ok ? '' : 'disabled'}><img class="itemimg" src="assets/${t.image}" alt=""><span><b>${esc(t.name)}</b> <small>×${n}</small><small>${btToolText(k)}</small></span></button>`;
  }).join('')}<button id="btBack" class="btback">もどる</button></div>`);
  document.querySelectorAll('[data-bttool]').forEach(b => b.onclick = async () => {
    btCmdArea($('btCmd').innerHTML, true);
    try {
      const next = await req('/api/action', { action: 'battle_tool', id: r.id, tool: b.dataset.bttool });
      S = next; hud(); r.tools++;
      r.pick?.({ t: 'tool', key: b.dataset.bttool });
    } catch (e) { tell(e.message); btMain(); }
  });
  $('btBack').onclick = btMain;
}
const btToolText = k => ({ candy: 'げんきを半分 回復', note: '攻撃と すばやさを 1だん上げる', megaphone: '相手の攻撃を 1だん下げる' })[k] || '';

/* ----- timing bar ----- */
// Called by the engine just before an attack hits: plays the messages so far ("○○の △△！"), then the bar.
async function btAskTiming(kind, ev, f, m) {
  await btPlay(ev.splice(0));
  return btTiming(kind, m.power >= 120 ? 'boss' : kind);
}
const BT_HIT_TEXT = { attack: { perfect: 'パーフェクト！', good: 'グッド！', miss: 'ミス…' }, guard: { perfect: 'パーフェクトガード！', good: 'ガード！', miss: 'ガードできなかった…' } };
// A marker goes back and forth over the bar (2 round trips). Space / Enter / click in the zone. Waits while paused.
function btTiming(kind, speed) {
  const r = BT;
  if (!r || r.quit) return Promise.resolve('miss');
  const center = 0.3 + Math.random() * 0.4, Z = BT_TIMING_ZONE, T = BT_TIMING_MS[speed], lead = 450, end = T * 4;
  const el = document.createElement('div');
  el.className = `bttiming ${kind}`;
  el.innerHTML = `<p>${kind === 'attack' ? '🏀 タイミングよく おして！' : speed === 'boss' ? '🛡️ 大わざが くる！ タイミングよく おして ガード！' : '🛡️ タイミングよく おして ガード！'}</p>
    <div class="bttbar"><span class="good" style="left:${(center - Z.good) * 100}%;width:${Z.good * 200}%"></span><span class="perfect" style="left:${(center - Z.perfect) * 100}%;width:${Z.perfect * 200}%"></span><i></i></div>
    <small>スペース・Enter・クリック</small>`;
  r.layer.append(el);
  const mark = el.querySelector('i');
  return new Promise(res => {
    let t = 0, last = performance.now(), raf = 0, done = false;
    const pos = () => { const x = Math.max(0, t - lead) % (2 * T) / T; return x <= 1 ? x : 2 - x; };
    const finish = hit => {
      if (done) return;
      done = true; cancelAnimationFrame(raf);
      if (r.wake === press) r.wake = null;
      el.classList.add('hit', hit);
      el.querySelector('p').textContent = BT_HIT_TEXT[kind][hit];
      setTimeout(() => { el.remove(); res(hit); }, r.quit ? 0 : 650);
    };
    const press = () => {
      if (r.quit) return finish('miss');
      if (r.paused || t < lead) return;
      const d = Math.abs(pos() - center);
      finish(d <= Z.perfect ? 'perfect' : d <= Z.good ? 'good' : 'miss');
    };
    const step = now => {
      if (r.quit) return finish('miss');
      if (!r.paused) t += now - last;
      last = now;
      mark.style.left = pos() * 100 + '%';
      if (t >= lead + end) return finish('miss');
      raf = requestAnimationFrame(step);
    };
    r.wake = press;
    raf = requestAnimationFrame(step);
  });
}

/* ----- flow ----- */
async function btRun(r) {
  const boss = r.foe.find(f => f.boss);
  const img = boss && boss.pic.big ? btLoadImg(boss.pic.big) : null;
  btCmdArea('', true);
  await btSay(`${r.st.team}が しょうぶを しかけてきた！`);
  if (img) await img;
  const f = btCur(r, 'foe'), me = btCur(r, 'me');
  btShow('foe', btSnap(f));
  await btSay(f.boss ? `ボスの ${f.name}が あらわれた！` : `相手は ${f.name}を 出した！`);
  btShow('me', btSnap(me));
  await btSay(`いけっ、${me.name}！`);
  while (BT === r && !r.result && !r.quit) {
    if (r.need) {
      const bench = btBench(r);
      const to = bench.length === 1 ? bench[0] : await new Promise(res => { r.pick = x => { r.pick = null; res(x); }; btPicker('つぎは だれを 出す？', true, x => r.pick?.(x)); });
      if (to == null || r.quit) break;
      btCmdArea($('btCmd').innerHTML, true);
      await btPlay(btReplace(r, to));
      continue;
    }
    const a = await btCommand();
    if (!a || r.quit) break;
    btCmdArea($('btCmd').innerHTML, true);
    await btPlay(await btResolve(r, a, Math.random, btAskTiming));
  }
  if (BT === r && r.result && !r.quit) btEnd(r.result === 'win');
}
async function btEnd(cleared) {
  const r = BT;
  if (!r || r.done) return;
  r.done = true;
  btCmdArea('', true);
  $('btQuit').hidden = true;
  const noKo = r.me.every(f => !f.out), allIn = r.me.every(f => f.joined);
  const stars = cleared ? (noKo && allIn ? 3 : noKo ? 2 : 1) : 0;
  const left = Math.round(r.me.reduce((s, f) => s + f.hp / f.max, 0) / 3 * 100);
  const score = cleared ? left * 30 + Math.max(0, 40 - r.turn) * 25 + stars * 500 : 0;
  let ev = null;
  try { const next = await req('/api/action', { action: 'run_finish', id: r.id, cleared, score, stars }); S = next; hud(); ev = next.event; }
  catch (e) { tell(e.message); }
  if (cleared && !reduceMotion.matches) confetti();
  const gp = S.coach.gp.available, cost = S.catalog.run_cost, p = $('btPanel'), hints = cleared || r.quit ? [] : btHints(r);
  const free = r.st.xmas && XM()?.free, price = free ? 'むりょう' : `${cost}GP`;
  p.classList.remove('hidden');
  p.innerHTML = `<h2>${cleared ? 'かった！' : r.quit ? 'バトルをやめました' : 'まけちゃった…'}</h2>
    ${cleared ? `<p class="runstars">${[1, 2, 3].map(i => `<span class="${i <= stars ? 'on' : ''}">★</span>`).join('')}</p>
      <p>のこった げんき ${left}% ／ ${r.turn}ターン</p><p class="runscore">${score}点${ev?.record ? ' <span class="tag">ベスト更新！</span>' : ''}</p>
      ${ev?.unlocked ? `<p class="tag gp">ステージ${ev.unlocked}が遊べるようになった！</p>` : ''}
      ${stars < 3 ? `<p class="muted">★${stars + 1}は ${stars === 1 ? 'だれもヘトヘトにならずに勝つ' : '3人とも出て、だれもヘトヘトにならずに勝つ'}</p>` : ''}`
      : hints.length ? `<div class="bthints"><b>🌱 そだてるヒント</b>${hints.map(h => `<p>${esc(h)}</p>`).join('')}</div>` : ''}
    <div class="row" style="justify-content:center">
      ${r.trial ? `<button class="primary" id="btAgain">もう1回ためす</button>${r.n < S.catalog.run_stages ? `<button id="btNext">ステージ${r.n + 1}をためす</button>` : ''}` : `
      <button class="primary" id="btAgain" ${gp < cost && !free ? 'disabled' : ''}>もう1回（${price}）</button>
      ${ev?.unlocked ? `<button class="primary" id="btNext" ${gp < cost ? 'disabled' : ''}>ステージ${ev.unlocked}へ（${cost}GP）</button>` : ''}`}
      <button id="btBack">もどる</button></div><p class="muted">${r.trial ? 'ためし遊びなので、GP・道具・スコア・ステージの解放は変わりません' : `GP のこり ${gp}`}</p>`;
  const again = async n => { btSel = n; btClose(); goTab('play', 'battle'); await btBegin(); };
  const retry = async n => { btClose(); await btBegin(true, n); };
  $('btAgain').onclick = () => r.trial ? retry(r.n) : again(r.n);
  if ($('btNext')) $('btNext').onclick = () => r.trial ? retry(r.n + 1) : again(ev.unlocked);
  $('btBack').onclick = btClose;
  $('btBack').focus();
}
// After a loss: which type was hard, who is good against it, and what practice would help.
function btHints(r) {
  const out = [], worst = Object.entries(r.hurt).sort((a, b) => b[1] - a[1])[0]?.[0];
  if (worst) {
    const counter = Object.keys(BT_BEATS).find(x => BT_BEATS[x] === worst), k = kinds.find(([k]) => BT_BUDDY_TYPE[k] === counter)[0];
    out.push(`${btType(worst)}タイプに くろうしたね。${btType(counter)}タイプの ${name(k)}が とくいな相手だよ。`);
    out.push(btGrowHint(k, counter));
  }
  const weak = kinds.map(([k]) => k).sort((a, b) => btPower(a) - btPower(b))[0];
  if (btPower(weak) < r.p && !out.some(x => x.includes(name(weak)))) out.push(`${name(weak)}は まだ つよさ ${btPower(weak)}（相手は ${r.p}）。育成中にして練習すると、バトルでも強くなるよ。`);
  return out;
}
function btGrowHint(k, type) {
  const skill = { speed: 'dribble', shoot: 'shoot', guard: 'defense' }[type], t = S.catalog.skills[skill], s = S.stats[k];
  const days = s.counts[t.category], rank = s.skills[skill], step = SKILL_STEPS.find(x => x > days);
  return step ? `${name(k)}を育成中にして「${t.category}」を あと${step - days}日 練習すると、『${t.name}』が ${rank ? '★'.repeat(rank + 1) + 'に なるよ。' : 'つかえるように なるよ。'}`
    : `${name(k)}を育成中にして「${t.category}」を練習すると、能力が上がって もっと強くなるよ。`;
}
