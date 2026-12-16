// Minibas v3 — Christmas (December): theme, snow, Santa hats, the window calendar and the practice tree on Home.
// The rules (which windows open, ornaments, SP) live in core.py (xmas); this file only draws S.xmas.
// Without S.xmas (the phone version has no Christmas yet) every function here does nothing.
'use strict';

const XM = () => (S && S.xmas && S.xmas.season ? S.xmas : null);
// Ornament color and how it is called, per category.
const XCOL = {
  '基礎体力': ['#ffffff', '白い'], 'ドリブル': ['#e5484d', '赤い'], 'ピボット': ['#a855f7', 'むらさきの'],
  'シュート': ['#f5b400', '金色の'], 'ディフェンス': ['#4ade80', 'みどりの'], 'パス': ['#3b82f6', '青い'],
  'その他': ['#f472b6', 'ピンクの'], "SUN's": ['#f97316', 'オレンジの'] };
const XSIX = ['基礎体力', 'ドリブル', 'ピボット', 'シュート', 'ディフェンス', 'パス'];
const XSTAGES = [[10, 'ライトがつく'], [25, '雪がつもる'], [50, 'プレゼントがとどく']];

/* ================= Theme and snow ================= */
function xmasTheme() {
  const x = XM(), logo = document.querySelector('.logo');
  document.body.classList.toggle('xmas', !!x);
  if (logo) {
    const icon = logo.querySelector(':scope>span'), small = logo.querySelector('small');
    if (!logo.dataset.icon) { logo.dataset.icon = icon.textContent; logo.dataset.small = small.textContent; }
    icon.textContent = x ? '🎄' : logo.dataset.icon;
    small.textContent = x ? 'MERRY CHRISTMAS' : logo.dataset.small;
  }
  const want = !!x && S.data.settings.xmas_snow !== false && !reduceMotion.matches;
  let snow = $('snow');
  if (want && !snow) {
    snow = document.createElement('div');
    snow.id = 'snow'; snow.className = 'snow'; snow.setAttribute('aria-hidden', 'true');
    let seed = 3; const r = () => (seed = seed * 16807 % 2147483647) / 2147483647;
    snow.innerHTML = Array.from({ length: 26 }, () => `<i style="left:${(r() * 100).toFixed(1)}%;font-size:${(10 + r() * 12).toFixed(0)}px;animation-duration:${(9 + r() * 9).toFixed(1)}s;animation-delay:-${(r() * 18).toFixed(1)}s;--drift:${(r() * 80 - 40).toFixed(0)}px">❄</i>`).join('');
    document.body.append(snow);
  }
  if (!want && snow) snow.remove();
}

/* ================= Santa hat ================= */
// Where the hat sits on each picture (120×150): brim center x and y (0-1 of the picture), width (0-1 of its width), tilt.
const HAT_POS = {
  rabbit1: [.50, .29, .40, -8], rabbit2: [.58, .26, .40, 6], rabbit3: [.66, .19, .34, 12],
  cat1: [.47, .21, .46, -8], cat2: [.55, .19, .44, -5], cat3: [.61, .27, .36, 12],
  fluff1: [.52, .20, .48, -6], fluff2: [.55, .17, .44, -4], fluff3: [.57, .24, .38, 8],
  coach1: [.42, .19, .46, -10], coach2: [.44, .18, .44, -8], coach3: [.48, .17, .42, -4], coach4: [.52, .13, .40, 0], coach5: [.57, .12, .38, 5] };
const HAT_SVG = `<svg viewBox="0 0 100 84" aria-hidden="true"><path d="M12 66C16 40 34 14 62 9C76 7 88 15 93 30C86 25 78 24 72 28C78 39 81 52 83 66Z" fill="#e23c3c"/><path d="M28 52C36 34 48 21 62 16" stroke="#ff8a8a" stroke-width="5" fill="none" stroke-linecap="round" opacity=".7"/><rect x="4" y="58" width="92" height="20" rx="10" fill="#fff" stroke="#e1e1e1" stroke-width="2"/><circle cx="92" cy="32" r="9" fill="#fff" stroke="#e1e1e1" stroke-width="2"/></svg>`;
// assets/santa_hat.png (white background, like the item pictures) is used once it is ready: its white background is
// cleared here in the page, so the same name can be replaced with another picture. Until then (or without it) HAT_SVG.
let HAT_PNG = null;
const hatPic = () => HAT_PNG ? `<img src="${HAT_PNG}" alt="">` : HAT_SVG;
(function loadHatPicture() {
  const img = new Image();
  img.onload = () => {
    try {
      const w = img.naturalWidth, h = img.naturalHeight, cv = document.createElement('canvas');
      cv.width = w; cv.height = h;
      const c = cv.getContext('2d');
      c.drawImage(img, 0, 0);
      const data = c.getImageData(0, 0, w, h), px = data.data, N = w * h;
      const white = p => px[p * 4] > 236 && px[p * 4 + 1] > 236 && px[p * 4 + 2] > 236;
      const near = (p, f) => { const x = p % w; if (x > 0) f(p - 1); if (x < w - 1) f(p + 1); if (p >= w) f(p - w); if (p < N - w) f(p + w); };
      // 1) the white background reachable from the edges becomes clear (the white fur inside the outline stays)
      const seen = new Uint8Array(N), stack = [];
      for (let x = 0; x < w; x++) stack.push(x, N - w + x);
      for (let y = 0; y < h; y++) stack.push(y * w, y * w + w - 1);
      while (stack.length) {
        const p = stack.pop();
        if (seen[p]) continue;
        seen[p] = 1;
        if (!white(p)) continue;
        px[p * 4 + 3] = 0;
        near(p, q => { if (!seen[q]) stack.push(q); });
      }
      // 2) keep only the biggest piece: the sparkles around the hat go
      const lab = new Int32Array(N).fill(-1);
      let best = -1, bestN = 0;
      for (let p = 0, id = 0; p < N; p++) {
        if (!px[p * 4 + 3] || lab[p] >= 0) continue;
        let n = 0; const st = [p]; lab[p] = id;
        while (st.length) { const q = st.pop(); n++; near(q, r => { if (lab[r] < 0 && px[r * 4 + 3]) { lab[r] = id; st.push(r); } }); }
        if (n > bestN) { bestN = n; best = id; }
        id++;
      }
      if (best < 0) return;
      let x0 = w, y0 = h, x1 = 0, y1 = 0;
      for (let p = 0; p < N; p++) {
        if (lab[p] !== best) { px[p * 4 + 3] = 0; continue; }
        const x = p % w, y = (p - x) / w;
        if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; if (y > y1) y1 = y;
      }
      // 3) soften the light edge left next to the cleared background (found first, then changed)
      const soft = [];
      for (let p = 0; p < N; p++) {
        if (!px[p * 4 + 3]) continue;
        let edge = false; near(p, q => { if (!px[q * 4 + 3]) edge = true; });
        const lum = Math.min(px[p * 4], px[p * 4 + 1], px[p * 4 + 2]);
        if (edge && lum > 190) soft.push([p, Math.max(40, Math.round((255 - lum) / 65 * 255))]);
      }
      for (const [p, a] of soft) px[p * 4 + 3] = a;
      c.putImageData(data, 0, 0);
      const out = document.createElement('canvas');
      out.width = x1 - x0 + 1; out.height = y1 - y0 + 1;
      out.getContext('2d').drawImage(cv, x0, y0, out.width, out.height, 0, 0, out.width, out.height);
      HAT_PNG = out.toDataURL();
      document.querySelectorAll('.hat, .ghat').forEach(el => { el.innerHTML = hatPic(); });
    } catch (e) { /* keep the drawn hat */ }
  };
  img.src = 'assets/santa_hat.png';
})();
// In December everyone wears one. Afterwards only if the 25th window gave the hat and it is not switched off.
const hatOn = () => !!(XM() || (S.data.xmas && S.data.xmas.hat && S.data.settings.santa_hat !== false));
function hatVars(key) {
  const [x, y, w, r] = HAT_POS[key] || HAT_POS.rabbit1;
  return `--hx:${x};--hy:${y};--hw:${w};--hr:${r}deg`;
}
// Wraps a character picture so a hat can sit on it. cls sets the box size (see xmas.css).
function withHat(img, key, cls) {
  if (!hatOn()) return img;
  return `<span class="hatbox ${cls}">${img}<span class="hatlayer"><span class="hat" style="${hatVars(key)}">${hatPic()}</span></span></span>`;
}

/* ================= Home: calendar and tree ================= */
// The event band on きょう: one line, the screen itself is eventScreen().
function xmasBand() {
  const x = XM();
  if (!x) return '';
  const ready = x.windows.filter(w => w.state === 'ready').length;
  const head = ready ? `🎁 あけられるまどが${ready}個！` : x.left ? `クリスマスまで あと${x.left}日` : x.day === S.catalog.xmas.last ? 'メリークリスマス！' : 'まどは 12/31まで';
  return `<button class="hband xmas ${ready ? 'ready' : ''}" data-event="1"><span class="hbi">🎄</span><span class="hbt"><b>${head}</b><small>まどあけ・ツリー・サンタへのおねがい</small></span><span class="hbgo">開く ›</span></button>`;
}
function xmasHome() {
  const x = XM();
  if (!x) return '';
  const recap = x.day >= S.catalog.xmas.last ? `<section class="xwish recapstrip"><span class="xwi">📜</span><div><b>きみの12月</b><small>12月の がんばりを ふりかえろう！ （「記録」→「🎄 クリスマス」でも 見られるよ）</small></div><button class="primary" data-xrecap="1">見る</button></section>` : '';
  const gift = x.gift_ready ? `<section class="xwish giftstrip"><span class="xwi">🎅</span><div><b>サンタのプレゼントを選ぼう！</b><small>好きなレジェンドの装備が1つもらえるよ（12月31日まで）</small></div><button class="primary" data-xgift="1">選ぶ</button></section>` : '';
  return `${gift}${recap}${xmasWishStrip(x)}<div class="xmasrow">${xmasCalendar(x)}${xmasTreeCard(x)}</div>`;
}
function giftIcon(g) {
  if (g.type === 'sp') return `<b class="gsp">💎<small>＋${g.amount}</small></b>`;
  if (g.type === 'hat') return `<span class="ghat">${hatPic()}</span>`;
  const item = g.type === 'gear' ? S.catalog.gear[g.key] : S.catalog.tools[g.key];
  return `<img src="assets/${item.image}" alt="${esc(item.name)}">`;
}
function xmasCalendar(x) {
  const last = S.catalog.xmas.last, ready = x.windows.filter(w => w.state === 'ready').length;
  const buried = x.windows.some(w => w.state === 'buried'), today = x.windows[x.day - 1];
  let hint;
  if (ready) hint = `🎁 あけられるまどが <b>${ready}</b>こ あるよ！ おしてみよう`;
  else if (x.day > last) hint = buried ? '❄️ 雪にうまったまどは、1日に2つ練習すると ほりだせるよ（12月31日まで）' : '🎄 ぜんぶのまどを あけたね！ メリークリスマス！';
  else if (today.state === 'today') hint = `🏀 今日練習すると（練習試合でもOK）、${x.day}日のまどが あくよ！`;
  else if (buried && x.practices_today < 2) hint = `✅ 今日のまどは あけたよ。あと${2 - x.practices_today}つ練習すると、雪にうまったまどを1つ ほりだせるよ`;
  else hint = '✅ 今日のまどは あけたよ。また明日ね！';
  const title = { opened: 'あけたよ', ready: 'おしてあけよう！', today: '今日練習するとあくよ（練習試合でもOK）', future: 'その日になったら、練習してあけよう', buried: '雪にうまっちゃった。1日に2つ練習すると、ほりだせるよ' };
  const doors = x.windows.map(w => {
    const g = w.gift, special = g.type === 'gear' || g.type === 'hat';
    const inner = w.state === 'opened' ? giftIcon(g)
      : w.state === 'ready' ? '<small>あけて！</small>'
      : w.state === 'today' ? '<small>練習で<br>あくよ</small>'
      : special && w.state === 'future' ? `<span class="mark">${g.type === 'hat' ? '🎅' : '🎀'}</span>` : '';
    return `<button class="door ${w.state} ${special ? 'special' : ''}" data-xopen="${w.day}" ${w.state === 'ready' ? '' : 'disabled'} title="${title[w.state]}"><span class="dn">${w.day}</span>${inner}</button>`;
  }).join('');
  return `<section class="card xcal" id="xmasCal">
    <h2>🎁 サンタのまどあけカレンダー <small>練習した日に まどが1つあくよ</small></h2>
    <p class="xhint ${ready ? 'ready' : ''}">${hint}</p>
    <div class="doors">${doors}</div>
    <p class="muted small">「見た」だけではあかないよ。🎀のまどには サンタセットの装備、25日には サンタのぼうしが入っているよ。</p>
  </section>`;
}
function xmasTreeCard(x) {
  const t = x.tree, C = S.catalog.xmas, need = C.star_need;
  const plain = t.total - t.gold, next = XSTAGES.find(([n]) => t.total < n);
  const order = t.order ? (t.order.done
    ? '<p class="xorder done">✅ サンタ指令クリア！ 金の星がついたよ</p>'
    : `<p class="xorder">🎅 サンタ指令「${XCOL[t.order.category][1]}かざりがほしいな」<br><small>今日 <b>${esc(t.order.category)}</b> を練習すると、金の星がつくよ</small></p>`) : '';
  const missing = XSIX.filter(c => t.counts[c] < need).map(c => `${c}${need - t.counts[c]}`);
  const legend = [...XSIX, 'その他', "SUN's"].filter(c => XSIX.includes(c) || t.counts[c])
    .map(c => `<span class="${XSIX.includes(c) && t.counts[c] >= need ? 'ok' : ''}"><i style="background:${XCOL[c][0]}"></i>${esc(c)} <b>${t.counts[c]}</b></span>`).join('')
    + (t.gold ? `<span><i class="gold"></i>金の星 <b>${t.gold}</b></span>` : '');
  return `<section class="card xtree">
    <h2>🎄 れんしゅうツリー <small>練習1つで かざり1つ</small></h2>
    ${xmasSecretHTML(x.now)}
    <div class="treebox">${xmasTreeSVG(t)}</div>
    ${order}
    <div class="xlegend">${legend}</div>
    <p class="small xnext">${t.star ? `🌟 てっぺんの星がひかった！（SP＋${C.star_sp}）` : `⭐ てっぺんの星：6色を${need}こずつ（あと ${missing.join('・')}）`}</p>
    <p class="small muted">かざり ${plain}こ${t.gold ? `＋金の星 ${t.gold}こ` : ''}${next ? ` ／ あと${next[0] - t.total}こで ${next[1]}よ` : ' ／ ツリーが完成！'}${t.lights ? ` ／ 💡 パパの家事でついたライト ${t.lights}こ` : ''}</p>
  </section>`;
}

/* ================= Tree drawing ================= */
const XTIERS = [[44, 120, 48], [86, 192, 72], [146, 270, 98]];   // apex y, base y, half width at the base
const XGARLANDS = [[[117, 98], [150, 118], [184, 96]], [[98, 160], [150, 190], [204, 158]], [[78, 236], [150, 270], [224, 234]]];
// Ornament places, spread out: each next place is the candidate farthest from the earlier ones, so the first
// ornaments cover the whole tree and later ones fill the gaps. Always the same places (fixed seed).
const XSLOTS = (() => {
  const inside = (x, y, m) => XTIERS.some(([a, b, h]) => y > a + m * 1.8 && y < b - m && Math.abs(x - 150) < (y - a) / (b - a) * h - m);
  let seed = 11; const r = () => (seed = seed * 16807 % 2147483647) / 2147483647;
  const out = [];
  while (out.length < 120) {
    let best = null, bd = -1;
    for (let k = 0, tries = 0; k < 40 && tries < 4000; tries++) {
      const x = 50 + r() * 200, y = 52 + r() * 216;
      if (!inside(x, y, 8)) continue;
      k++;
      const d = out.length ? Math.min(...out.map(([a, b]) => (a - x) ** 2 + (b - y) ** 2)) : 1e9;
      if (d > bd) { bd = d; best = [Math.round(x), Math.round(y)]; }
    }
    out.push(best);
  }
  return out;
})();
const XBULBS = XGARLANDS.flatMap(([p0, p1, p2], g) => Array.from({ length: [8, 12, 16][g] }, (_, i) => {
  const t = .06 + .88 * i / ([8, 12, 16][g] - 1), u = 1 - t;
  return [u * u * p0[0] + 2 * u * t * p1[0] + t * t * p2[0], u * u * p0[1] + 2 * u * t * p1[1] + t * t * p2[1] + 3];
}));
function starPath(R, r) {
  return Array.from({ length: 10 }, (_, i) => { const a = Math.PI / 5 * i - Math.PI / 2, d = i % 2 ? r : R; return `${i ? 'L' : 'M'}${(d * Math.cos(a)).toFixed(1)} ${(d * Math.sin(a)).toFixed(1)}`; }).join('') + 'Z';
}
function ornShape(c) {
  if (c === 'gold') return `<path d="${starPath(8.5, 3.8)}" fill="#ffd84a" stroke="#b8860b" stroke-width="1"/>`;
  if (c === '基礎体力') return '<path d="M0 -7.5V7.5M-6.5 -3.75 6.5 3.75M-6.5 3.75 6.5 -3.75" stroke="#fff" stroke-width="2.4" stroke-linecap="round"/><circle r="1.8" fill="#fff"/>';
  if (c === 'シュート') return '<path d="M-6 4.5C-6 -1 -4.5 -7 0 -7S6 -1 6 4.5Z" fill="#f5b400" stroke="#9a6b00" stroke-width="1"/><circle cy="5.8" r="1.9" fill="#9a6b00"/>';
  if (c === "SUN's") return '<circle r="6.8" fill="#f97316" stroke="#7c2d12" stroke-width="1"/><path d="M-6.8 0H6.8M0 -6.8V6.8M-4.6 -5Q-1.4 0 -4.6 5M4.6 -5Q1.4 0 4.6 5" stroke="#7c2d12" stroke-width="1" fill="none"/>';
  return `<rect x="-2" y="-9.6" width="4" height="3.4" rx="1" fill="#d4a017"/><circle r="6.8" fill="${(XCOL[c] || XCOL['その他'])[0]}" stroke="#0005" stroke-width="1"/><circle cx="-2.3" cy="-2.4" r="2" fill="#fff" opacity=".65"/>`;
}
let xmasSeen = null;   // ornaments already shown, so only new ones pop in
function xmasTreeSVG(t, live = true) {
  const lit = t.total >= 10, snow = t.total >= 25, gifts = t.total >= 50;
  const seen = !live || xmasSeen === null ? t.total : Math.min(xmasSeen, t.total);
  if (live) xmasSeen = t.total;
  let s = `<svg viewBox="0 0 300 330" role="img" aria-label="れんしゅうツリー。かざり${t.total}こ"><defs>
    <linearGradient id="xsky" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#132c48"/><stop offset="1" stop-color="#2b5c88"/></linearGradient>
    <linearGradient id="xleaf" x1="0" y1="0" x2="1" y2="0"><stop offset="0" stop-color="#34a466"/><stop offset=".55" stop-color="#23804c"/><stop offset="1" stop-color="#196639"/></linearGradient></defs>
    <rect width="300" height="330" fill="url(#xsky)"/>`;
  for (const [x, y, r] of [[24, 30, 1.6], [62, 64, 1.1], [258, 40, 1.8], [222, 88, 1.1], [34, 150, 1.2], [276, 160, 1.4], [90, 22, 1], [200, 18, 1.2], [266, 228, 1]]) s += `<circle cx="${x}" cy="${y}" r="${r}" fill="#fff" opacity=".7"/>`;
  s += '<ellipse cx="150" cy="322" rx="200" ry="44" fill="#eef5fc"/><rect x="137" y="262" width="26" height="34" rx="3" fill="#8a5a33"/>';
  if (gifts) for (const [x, y, w, h, c, rb] of [[70, 280, 34, 26, '#e5484d', '#ffd84a'], [104, 290, 26, 20, '#3b82f6', '#fff'], [176, 284, 30, 24, '#ffd84a', '#e5484d'], [206, 292, 24, 18, '#a855f7', '#ffd84a']])
    s += `<rect x="${x}" y="${y}" width="${w}" height="${h}" rx="2" fill="${c}"/><rect x="${x + w / 2 - 2.5}" y="${y}" width="5" height="${h}" fill="${rb}"/><rect x="${x}" y="${y + h / 2 - 2.5}" width="${w}" height="5" fill="${rb}"/>`;
  for (const [a, b, h] of [...XTIERS].reverse()) {
    s += `<path d="M150 ${a}L${150 + h} ${b}Q150 ${b + 14} ${150 - h} ${b}Z" fill="url(#xleaf)"/>`;
    if (snow) for (let x = 150 - h + 6; x <= 150 + h - 6; x += 10) { const u = (x - 150) / h; s += `<circle cx="${x}" cy="${(b + 7 * (1 - u * u) - 3).toFixed(1)}" r="${(5.5 - 2 * Math.abs(u)).toFixed(1)}" fill="#fff"/>`; }
  }
  for (const [p0, p1, p2] of XGARLANDS) s += `<path d="M${p0}Q${p1} ${p2}" stroke="#ffd84a" stroke-width="1.6" fill="none" opacity=".75"/>`;
  // Lights: every third bulb lights up with 10 ornaments; Papa's chores light the others one by one.
  let papa = Math.min(t.lights, XBULBS.length - Math.ceil(XBULBS.length / 3));
  XBULBS.forEach(([x, y], i) => {
    const base = i % 3 === 0, on = base ? lit : papa-- > 0;
    const col = base ? ['#ff5d5d', '#ffd84a', '#5cc8ff', '#7dff9a'][i / 3 % 4] : '#ffe9a0';
    s += `<circle class="bulb ${on ? 'on' : ''}" cx="${x.toFixed(1)}" cy="${y.toFixed(1)}" r="3.2" fill="${on ? col : '#4b5563'}" style="animation-delay:${(i % 7) * .3}s"/>`;
  });
  t.ornaments.slice(0, XSLOTS.length).forEach((c, i) => {
    const [x, y] = XSLOTS[i];
    s += `<g transform="translate(${x} ${y})"><g class="orn ${i >= seen ? 'pop' : ''}" style="animation-delay:${(Math.max(0, i - seen) * .15).toFixed(2)}s">${ornShape(c)}</g></g>`;
  });
  if (t.ornaments.length > XSLOTS.length) s += `<text x="290" y="24" text-anchor="end" fill="#fff" font-size="14" font-weight="900">＋${t.ornaments.length - XSLOTS.length}</text>`;
  s += `<g transform="translate(150 34)"><path class="topstar ${t.star ? 'on' : ''}" d="${starPath(18, 8)}" fill="${t.star ? '#ffd84a' : 'none'}" stroke="${t.star ? '#e0a400' : '#ffffff99'}" stroke-width="2"${t.star ? '' : ' stroke-dasharray="4 3"'}/></g>`;
  return s + '</svg>';
}

/* ================= The クリスマス menu item (only in season), with the countdown as its badge ================= */
function xmasChip() {
  const x = XM(), el = $('navXmas');
  if (!el) return;
  el.style.display = x ? '' : 'none';
  if (!x) return;
  const ready = x.windows.filter(w => w.state === 'ready').length;
  el.classList.toggle('ready', ready > 0);
  $('navXmasBadge').textContent = ready ? `🎁${ready}` : x.left ? `あと${x.left}日` : x.day === S.catalog.xmas.last ? '🎅' : '';
  el.title = ready ? 'あけられるまどがあるよ' : x.left ? `クリスマスまで あと${x.left}日` : 'まどあけカレンダー';
}

/* ================= Effects ================= */
function xmasOpenFx(e) {
  const g = e.gift, big = g.type === 'gear' || g.type === 'hat', k = S.data.active;
  let inside, title, sub;
  if (g.type === 'sp') { inside = '<span class="xsp">💎</span>'; title = `SP＋${g.amount}`; sub = 'ガチャに つかえるよ'; }
  else if (g.type === 'tool') { const t = S.catalog.tools[g.key]; inside = `<img src="assets/${t.image}" alt="">`; title = `${t.name}を もらった！`; sub = t.description; }
  else if (g.type === 'gear') { const t = S.catalog.gear[g.key]; inside = `<img src="assets/${t.image}" alt="">`; title = `${t.name}を もらった！`; sub = `${bonusText(t)} ／ 5つぜんぶ 同じ相棒につけると、全能力＋${S.catalog.xmas.set_bonus}！`; }
  else { inside = withHat(`<img src="${image(k)}" alt="">`, k + S.stats[k].look, 'hb-gift'); title = 'サンタのぼうしを もらった！'; sub = 'クリスマスのあとも、おうちの人の画面で かぶったままにできるよ'; }
  if (big && !reduceMotion.matches) setTimeout(confetti, 900);
  return fxPlay(`<div class="rays t3"></div>
    <div class="xopen ${big ? 'big' : ''}">
      <div class="xbox"><div class="xinside">${inside}</div><div class="xleaf l"></div><div class="xleaf r"></div></div>
      <p class="xday">12月${e.day}日のまど</p><h2>${esc(title)}</h2><p>${esc(sub)}</p>
    </div>`, big ? 5200 : 3200, 'light');
}
function xmasStarFx() {
  if (!reduceMotion.matches) confetti();
  return fxPlay(`<div class="rays t3"></div>
    <div class="gres t3"><span class="tag">6色ぜんぶ ${S.catalog.xmas.star_need}こずつ！</span>
      <p class="badgebig">🌟</p><h2>てっぺんの星が ひかった！</h2>
      <p>いろんな練習を がんばったね ／ SP＋${S.catalog.xmas.star_sp}</p></div>`, 4200, 'light');
}
// After a practice or challenge record: what changed on the tree and the calendar. Returns the text (or '').
function xmasNews(before, next) {
  const a = before.xmas, b = next.xmas;
  if (!a || !b || !a.season || !b.season) return '';
  const out = [], plain = t => t.total - t.gold;
  if (plain(b.tree) > plain(a.tree)) out.push('🎄 かざりが ついた！');
  if (b.tree.gold > a.tree.gold) out.push('⭐ サンタ指令クリア！');
  const was = new Set(a.windows.filter(w => w.state === 'ready' || w.state === 'opened').map(w => w.day));
  for (const w of b.windows) if ((w.state === 'ready' || w.state === 'opened') && !was.has(w.day))
    out.push(w.dug ? `❄️ ${w.day}日のまどを ほりだした！` : `🎁 ${w.day}日のまどが あけられるよ！`);
  if (b.wish && b.wish.done && !(a.wish && a.wish.done)) { out.push('💌 サンタへのおねがいが かなった！'); celebrate(xmasLetterFx); }
  if (b.tree.star && !a.tree.star) celebrate(xmasStarFx);
  return out.join('　');
}

/* ================= サンタへのおねがい (a challenge goal) and Santa's letter ================= */
const xmBest = k => Math.max(0, ...S.data.measures.filter(r => r.type === k).map(r => r.value));
// Shown on Home and on the challenge tab.
function xmasWishStrip(x = XM()) {
  if (!x) return '';
  const w = x.wish, C = S.catalog.measures, open = x.day <= S.catalog.xmas.last, sp = S.catalog.xmas.wish_sp;
  if (!w) return open ? `<section class="xwish"><span class="xwi">🎅</span><div><b>サンタへのおねがい</b><small>クリスマスまでに、チャレンジの記録を のばそう！ かなうと サンタから てがみと SP＋${sp}</small></div><button class="primary" data-xwish="1">おねがいを きめる</button></section>` : '';
  const t = C[w.type], goal = `「${esc(t.name)} ${w.target}${esc(t.unit)}」`;
  if (w.done) return `<section class="xwish done"><span class="xwi">💌</span><div><b>サンタへのおねがいが かなった！</b><small>${goal} たっせい ／ SP＋${sp}</small></div><button class="primary" data-xletter="1">てがみを 読む</button></section>`;
  if (!open) return `<section class="xwish"><span class="xwi">🎅</span><div><b>おねがい ${goal}</b><small>おしくも とどかなかった… また来年 ちょうせんしよう！</small></div></section>`;
  const left = w.target - (w.best || 0);
  return `<section class="xwish"><span class="xwi">🎅</span><div><b>サンタへのおねがい ${goal}</b><small>いまの自己ベスト ${w.best ?? 'まだなし'}${w.best != null ? esc(t.unit) : ''} ／ <b>あと${left}${esc(t.unit)}</b>！ 「練習」→「チャレンジ」で記録してね（25日まで）</small></div><button data-xwish="1">かえる</button></section>`;
}
let xwType = null, xwTarget = null;
function xmasWishModal() {
  const x = XM(), C = S.catalog.measures;
  if (!x) return;
  if (!xwType || !C[xwType]) xwType = (x.wish && x.wish.type) || Object.keys(C)[0];
  const draw = () => {
    const t = C[xwType], best = xmBest(xwType), has = S.data.measures.some(r => r.type === xwType), min = best + 1;
    const rec = !has ? (t.max > 50 ? 10 : 5) : t.max > 50 ? best + Math.max(2, Math.round(best * 0.1)) : best + 1;
    if (xwTarget === null || xwTarget < min || xwTarget > t.max) xwTarget = Math.min(t.max, rec);
    const full = best >= t.max;
    modal('🎅 サンタへのおねがい', `<p>クリスマス（12月25日）までに かなえたい チャレンジを 1つ えらんでね。かなうと サンタから てがみと SP＋${S.catalog.xmas.wish_sp}！</p>
      <div class="chips">${Object.entries(C).map(([k, c]) => `<button class="chip ${k === xwType ? 'on' : ''}" data-xwt="${k}">${esc(c.name)}</button>`).join('')}</div>
      <div class="xwset">${full ? `<p>${esc(t.name)}は もう さいこう記録（${t.max}${esc(t.unit)}）だよ。ほかのチャレンジにしよう！</p>` : `
        <p>いまの自己ベスト <b>${has ? best + esc(t.unit) : 'まだ記録なし'}</b></p>
        <div class="xwnum"><button data-xwd="-1" ${xwTarget <= min ? 'disabled' : ''}>－</button><b>${xwTarget}<small>${esc(t.unit)}</small></b><button data-xwd="1" ${xwTarget >= t.max ? 'disabled' : ''}>＋</button></div>
        <p class="muted">自己ベストより 上の数にしてね（おすすめは ${Math.min(t.max, rec)}${esc(t.unit)}）。${esc(t.hint)}</p>
        <button class="primary" id="xwOk">「${esc(t.name)} ${xwTarget}${esc(t.unit)}」を おねがいする</button>`}</div>
      ${x.wish ? '<p class="muted">おねがいを かえると、その日から あとの記録で かなうか きまるよ。</p>' : ''}`);
    document.querySelectorAll('[data-xwt]').forEach(b => b.onclick = () => { xwType = b.dataset.xwt; xwTarget = null; draw(); });
    document.querySelectorAll('[data-xwd]').forEach(b => b.onclick = () => { const step = t.max > 50 ? 5 : 1; xwTarget = Math.max(min, Math.min(t.max, xwTarget + step * Number(b.dataset.xwd))); draw(); });
    if ($('xwOk')) $('xwOk').onclick = async () => { if (await act('xmas_wish', { type: xwType, target: xwTarget })) closeModal(); };
  };
  draw();
}
function xmasLetterFx() {
  const x = XM(), w = x && x.wish;
  if (!w || !w.done) return Promise.resolve();
  const t = S.catalog.measures[w.type], mama = (S.data.xmas.letter || {})[String(x.year)];
  if (!reduceMotion.matches) setTimeout(confetti, 700);
  const p = fxPlay(`<div class="rays t3"></div>
    <div class="xletter" data-keep>
      <div class="xenv">💌</div>
      <div class="xpaper">
        <p class="xto">がんばりやの きみへ</p>
        <p>「${esc(t.name)} ${w.target}${esc(t.unit)}」、たっせい おめでとう！<br>まいにち れんしゅうを がんばっていたね。<br>ちゃんと 見ていたよ。</p>
        ${mama ? `<p class="xmama">${esc(mama)}</p>` : ''}
        <p class="xfrom">メリークリスマス！　サンタより 🎅</p>
        <p class="xgift">💎 SP＋${S.catalog.xmas.wish_sp}</p>
        <button class="primary" id="xLetterOk">とじる</button>
      </div>
    </div>`, 0, 'light');
  $('xLetterOk').onclick = () => $('fx').done();
  $('xLetterOk').focus();
  return p;
}
// Mama's own words for the letter (coach screen, with the password open)
function xmasLetterBox() {
  const x = XM();
  if (!x) return '';
  const text = (S.data.xmas.letter || {})[String(x.year)] || '';
  return `<div class="xletterbox"><b>🎅 サンタのてがみに ひとこと</b> <small class="muted">「サンタへのおねがい」が かなったときの てがみに のります（${S.catalog.xmas.letter_max}文字まで・なくてもOK）</small>
    <textarea id="xLetter" maxlength="${S.catalog.xmas.letter_max}" rows="2" placeholder="例：毎朝のシュート練習、えらかったね">${esc(text)}</textarea>
    <button id="xLetterSave">保存</button></div>`;
}

/* ================= Snowmen for the games ================= */
// On a canvas (シュートラッシュ・ドリブルラン). (x, y) = the feet, h = the height. kind: 0 red, 1 blue, 2 green scarf.
function xmasSnowman(c, x, y, h, kind = 0, armor = false) {
  const r1 = h * 0.27, r2 = h * 0.2, by = y - r1, hy = by - r1 - r2 * 0.7;
  c.save();
  c.lineWidth = Math.max(1, h * 0.025); c.strokeStyle = '#8fa8bf'; c.fillStyle = '#fff';
  c.beginPath(); c.arc(x, by, r1, 0, 7); c.fill(); c.stroke();
  c.beginPath(); c.arc(x, hy, r2, 0, 7); c.fill(); c.stroke();
  c.fillStyle = ['#e5484d', '#3b82f6', '#2e8a52'][kind % 3];
  c.fillRect(x - r2 * 0.95, hy + r2 * 0.55, r2 * 1.9, r2 * 0.38);
  c.fillRect(x + r2 * 0.25, hy + r2 * 0.75, r2 * 0.36, r2 * 0.85);
  c.fillStyle = '#2f3b52';
  c.beginPath(); c.arc(x - r2 * 0.36, hy - r2 * 0.12, r2 * 0.13, 0, 7); c.arc(x + r2 * 0.36, hy - r2 * 0.12, r2 * 0.13, 0, 7); c.fill();
  for (const k of [0, 1]) { c.beginPath(); c.arc(x, by - r1 * 0.2 + k * r1 * 0.45, r1 * 0.09, 0, 7); c.fill(); }
  c.fillStyle = '#f07a1a'; c.beginPath(); c.moveTo(x - r2 * 0.05, hy + r2 * 0.02); c.lineTo(x + r2 * 0.65, hy + r2 * 0.16); c.lineTo(x - r2 * 0.05, hy + r2 * 0.3); c.fill();
  if (armor) { c.fillStyle = '#8592a6'; c.beginPath(); c.moveTo(x - r2 * 0.8, hy - r2 * 0.5); c.lineTo(x + r2 * 0.8, hy - r2 * 0.5); c.lineTo(x + r2 * 0.55, hy - r2 * 1.35); c.lineTo(x - r2 * 0.55, hy - r2 * 1.35); c.fill(); }
  c.restore();
}
// Snow falling over a game canvas. t: the game's time in seconds.
function xmasCanvasSnow(c, W, H, t) {
  c.save(); c.fillStyle = '#ffffffcc';
  for (let i = 0; i < 46; i++) {
    const sp = 28 + (i * 37) % 50, x = ((i * 97.3) % W + Math.sin(t * 0.8 + i) * 16 + W) % W, y = ((i * 61.7) % (H + 20) + t * sp) % (H + 20) - 10;
    c.beginPath(); c.arc(x, y, 1.4 + (i % 4) * 0.8, 0, 7); c.fill();
  }
  c.restore();
}
// あいぼうバトル: the Christmas stage above the stage list (only in December).
function xmasBattleCard(on) {
  const x = XM(), b = x.battle, n = S.catalog.xmas.battle_stage;
  return `<button class="xbtstage ${on ? 'on' : ''}" data-btstage="${n}"><span class="xbti">⛄</span>
    <span class="xbtt"><b>🎄 クリスマスステージ</b><small>12月だけ ／ ${x.free ? '今日は むりょう！' : '練習した日は 1回むりょう'}</small></span>
    <span class="stars">${[1, 2, 3].map(i => b.stars >= i ? '★' : '☆').join('')}</span></button>`;
}
// In the DOM (あいぼうバトル's Christmas stage). boss: a big one with a top hat.
function snowmanSVG(kind = 0, boss = false) {
  const scarf = ['#e5484d', '#3b82f6', '#2e8a52'][kind % 3];
  return `<svg class="snowman" viewBox="0 0 100 130" aria-hidden="true">
    <ellipse cx="50" cy="126" rx="34" ry="4" fill="#00000014"/>
    <path d="M22 84 L5 70 M78 84 L95 70 M12 77 L8 70 M88 77 L92 70" stroke="#7a4b2a" stroke-width="3" stroke-linecap="round"/>
    <circle cx="50" cy="92" r="32" fill="#fff" stroke="#8fa8bf" stroke-width="2.5"/>
    <circle cx="50" cy="46" r="23" fill="#fff" stroke="#8fa8bf" stroke-width="2.5"/>
    <circle cx="41" cy="42" r="3.2" fill="#2f3b52"/><circle cx="59" cy="42" r="3.2" fill="#2f3b52"/>
    <path d="M49 47 L68 51 L49 54Z" fill="#f07a1a"/>
    <path d="M40 57 Q50 62 60 57" stroke="#2f3b52" stroke-width="2" fill="none" stroke-linecap="round"/>
    <rect x="28" y="63" width="44" height="9" rx="4" fill="${scarf}"/><rect x="56" y="67" width="9" height="22" rx="3" fill="${scarf}"/>
    <circle cx="50" cy="86" r="3" fill="#2f3b52"/><circle cx="50" cy="100" r="3" fill="#2f3b52"/>
    ${boss ? '<rect x="31" y="6" width="38" height="20" rx="2" fill="#2f3b52"/><rect x="31" y="18" width="38" height="5" fill="#e5484d"/><rect x="22" y="24" width="56" height="6" rx="3" fill="#2f3b52"/>'
    : `<path d="M30 30 Q50 6 70 30 Z" fill="${scarf}"/><rect x="29" y="26" width="42" height="6" rx="3" fill="#fff"/><circle cx="50" cy="14" r="5" fill="#fff"/>`}
  </svg>`;
}

/* ================= The secret message (10 windows open) ================= */
// The text comes from the server only after the 10th window; before that just a hint (only in a year that has one).
function xmasSecretHTML(e) {
  if (!e) return '';
  if (e.secret) return `<div class="xsecret" id="xSecret"><b>🤫 ひみつのメッセージ</b><p>${esc(e.secret)}</p></div>`;
  return e.has_secret && XM() ? `<p class="xsecret locked">🔒 まどを あと<b>${e.need - e.opened}</b>こ あけると、ツリーの上に なにかが とどくかも…？</p>` : '';
}
async function xmasSecretFx() {
  await fxPlay(`<div class="rays t3"></div>
    <div class="gres t3"><span class="tag">まどを ${XM().now.need}こ あけた！</span>
      <p class="badgebig">🤫</p><h2>ひみつのメッセージが とどいた！</h2><p>ツリーの上を 見てね</p></div>`, 3200, 'light');
  const el = $('xSecret');
  if (el) { el.classList.add('new'); el.scrollIntoView({ block: 'center', behavior: 'smooth' }); }
}

/* ================= The 25th: Santa comes with a present, and 「きみの12月」 ================= */
// The first time the app is opened on or after the 25th (once a year, kept in the data): Santa flies in, hands over
// one legend equipment of the child's choice, then the recap. 「あとで選ぶ」 leaves the present open until 12/31
// (the クリスマス screen and a ホーム mission row open it again).
let xmasSantaBusy = false;
function xmasSantaCheck() {
  const x = XM();
  if (!x || x.day < S.catalog.xmas.last || x.santa_seen || xmasSantaBusy || busy) return;
  if (BT || RUN || DR || DUEL || $('dialog').open) return;
  xmasSantaBusy = true;
  celebrate(async () => {
    try { if (await act('xmas_santa')) { await xmasSantaFx(); await xmasGiftFx(); await xmasRecapFx(); } } finally { xmasSantaBusy = false; }
  });
}
function xmasSantaFx() {
  if (!reduceMotion.matches) setTimeout(confetti, 4400);
  const gift = XM() && XM().gift_ready;
  return fxPlay(`<div class="xnight">${xmasNightStars()}</div>
    <div class="xsleigh"><span>🦌</span><span>🦌</span><span class="xsl">🛷<b>🎅</b></span></div>
    <div class="xsanta"><p class="xbig">🎁</p><h2>メリークリスマス！</h2><p>サンタが きみの家にも きたよ！<br>${gift ? '何か プレゼントを持ってきたみたい…' : '12月の がんばりを いっしょに ふりかえろう'}</p></div>`, 8800, 'night');
}
function xmasNightStars() {
  let seed = 5; const r = () => (seed = seed * 16807 % 2147483647) / 2147483647;
  return Array.from({ length: 40 }, () => `<i style="left:${(r() * 100).toFixed(1)}%;top:${(r() * 70).toFixed(1)}%;animation-delay:${(r() * 2).toFixed(2)}s"></i>`).join('');
}
// Santa in person, with the sack on his back, waving.
const SANTA_SVG = `<svg class="santa" viewBox="0 0 220 250" aria-hidden="true">
  <ellipse cx="108" cy="240" rx="74" ry="8" fill="#0003"/>
  <path d="M138 92C186 78 214 118 210 168C208 206 178 222 146 214Z" fill="#9a6a3c" stroke="#6f4825" stroke-width="4" stroke-linejoin="round"/>
  <path d="M146 98C158 82 178 80 190 92" fill="none" stroke="#6f4825" stroke-width="4" stroke-linecap="round"/><path d="M168 122l5 10 11 2-8 8 2 11-10-5-10 5 2-11-8-8 11-2Z" fill="#ffd84a"/>
  <rect x="72" y="204" width="30" height="30" rx="8" fill="#3a2a22"/><rect x="112" y="204" width="30" height="30" rx="8" fill="#3a2a22"/>
  <rect x="68" y="200" width="38" height="12" rx="6" fill="#fff"/><rect x="108" y="200" width="38" height="12" rx="6" fill="#fff"/>
  <path d="M52 206C40 160 62 116 106 116C150 116 172 160 160 206Z" fill="#d93b3b" stroke="#a82525" stroke-width="4" stroke-linejoin="round"/>
  <path d="M99 128h14v76h-14Z" fill="#fff"/><path d="M46 172h122v16H46Z" fill="#2f2a2a"/><rect x="92" y="168" width="28" height="24" rx="5" fill="none" stroke="#ffcc4d" stroke-width="6"/>
  <path d="M146 136C166 142 176 156 168 168C160 176 146 166 140 156Z" fill="#d93b3b" stroke="#a82525" stroke-width="4" stroke-linejoin="round"/><circle cx="168" cy="166" r="11" fill="#2e8a52"/>
  <g class="santawave"><path d="M66 146C44 140 28 120 26 96L44 90C48 108 60 118 76 124Z" fill="#d93b3b" stroke="#a82525" stroke-width="4" stroke-linejoin="round"/>
    <rect x="18" y="80" width="32" height="14" rx="7" fill="#fff" transform="rotate(-14 34 87)"/><path d="M20 76C14 58 22 46 32 48C42 48 46 60 42 74Z" fill="#2e8a52"/><path d="M42 66C50 58 56 62 52 70C50 76 44 78 41 76Z" fill="#2e8a52"/></g>
  <ellipse cx="106" cy="86" rx="38" ry="36" fill="#ffd9b8"/>
  <path d="M64 84C62 132 84 154 106 154C128 154 150 132 148 84C142 96 132 98 124 94C114 90 98 90 88 94C80 98 70 96 64 84Z" fill="#fff" stroke="#dfe5ec" stroke-width="3" stroke-linejoin="round"/>
  <path d="M95 112Q106 124 117 112Q106 115 95 112Z" fill="#b8423a"/>
  <path d="M106 98C98 90 82 94 78 106C90 110 100 108 106 102C112 108 122 110 134 106C130 94 114 90 106 98Z" fill="#fff" stroke="#dfe5ec" stroke-width="2.5" stroke-linejoin="round"/>
  <circle cx="106" cy="91" r="7" fill="#f2a07b"/><circle cx="82" cy="90" r="6" fill="#f7a9a0" opacity=".7"/><circle cx="130" cy="90" r="6" fill="#f7a9a0" opacity=".7"/>
  <path d="M87 80Q92 73 97 80M115 80Q120 73 125 80" fill="none" stroke="#3a2a22" stroke-width="3.5" stroke-linecap="round"/><path d="M84 69Q91 64 98 68M114 68Q121 64 128 69" fill="none" stroke="#fff" stroke-width="5" stroke-linecap="round"/>
  <path d="M66 56C70 26 92 8 118 10C142 12 158 30 162 54C150 44 142 44 136 48L146 58Z" fill="#d93b3b" stroke="#a82525" stroke-width="4" stroke-linejoin="round"/>
  <rect x="60" y="46" width="92" height="19" rx="9.5" fill="#fff" stroke="#dfe5ec" stroke-width="2.5"/><circle cx="163" cy="58" r="11" fill="#fff" stroke="#dfe5ec" stroke-width="2.5"/>
</svg>`;
// Choosing takes two presses (a card, then 「もらう」), because the present cannot be changed afterwards.
async function xmasGiftFx() {
  if (!XM() || !XM().gift_ready) return;
  const got = await xmasGiftPick();   // null = 「あとで選ぶ」
  if (got) await xmasGiftGot(got);
}
function xmasGiftPick() {
  const G = S.catalog.gear, keys = S.catalog.xmas.santa_gifts, have = k => S.data.game.gear.filter(i => i.key === k).length;
  let key = null, got = null;
  const p = fxPlay(`<div class="xnight">${xmasNightStars()}</div>
    <div class="xgift" data-keep><div class="xgiftin">
      <div class="xgifthead">${SANTA_SVG}<div class="xgiftsay"><b>ホッホッホー！ メリークリスマス！</b>今年もよくがんばったね。好きな「レジェンド」の装備を1つプレゼントしよう！</div></div>
      <div class="xgiftcards" role="group" aria-label="プレゼントを1つ選ぶ">${keys.map(k => `<button class="xgcard" data-gift="${k}" aria-pressed="false"><em>${esc(S.catalog.slots[G[k].slot])}</em><img src="assets/${G[k].image}" alt=""><span class="rarity">${'★'.repeat(G[k].tier)}</span><b>${esc(G[k].name)}</b><small>${esc(bonusText(G[k]))}</small>${have(k) ? `<i>持ってる ×${have(k)}</i>` : ''}</button>`).join('')}</div>
      <div class="xgiftgo"><button class="primary" id="xGiftGo" disabled>ほしい装備を1つ選んでね</button><button id="xGiftLater">あとで選ぶ</button></div>
      <p class="xgiftnote">もらえるのは1年に1つだけ。選んだあとは変えられないよ（12月31日まで選べる）</p>
    </div></div>`, 0, 'night');
  const fx = $('fx'), go = $('xGiftGo');
  fx.onkeydown = e => { if (e.key === 'Escape') { e.preventDefault(); fx.done(); } };   // Enter and Space only press the buttons
  fx.querySelectorAll('[data-gift]').forEach(b => b.onclick = () => {
    key = b.dataset.gift;
    fx.querySelectorAll('[data-gift]').forEach(x => { x.classList.toggle('on', x === b); x.setAttribute('aria-pressed', x === b); });
    go.disabled = false; go.textContent = `🎁「${G[key].name}」をもらう！`;
  });
  go.onclick = async () => { if (key && await act('santa_gift', { key })) { got = S.event; fx.done(); } };
  $('xGiftLater').onclick = () => fx.done();
  return p.then(() => got);
}
function xmasGiftGot(e) {
  const t = S.catalog.gear[e.key];
  if (!reduceMotion.matches) { confetti(); setTimeout(confetti, 700); }
  const p = fxPlay(`<div class="rays t5"></div>
    <div class="gres t5" data-keep><span class="tag">🎅 サンタからのプレゼント</span>
      <img src="assets/${t.image}" alt=""><p class="rarity">${'★'.repeat(t.tier)}</p><h2>${esc(t.name)}</h2>
      <p>${esc(bonusText(t))}</p><p class="muted">持ち物に入れたよ。「相棒」の「装備」でつけられるよ</p>
      <div class="row" style="justify-content:center"><button class="primary" id="xGiftOk">ありがとう！</button></div></div>`, 0, 'light');
  $('xGiftOk').onclick = () => $('fx').done();
  $('xGiftOk').focus();
  return p;
}
function xmasRecapFx(e = XM() && XM().now) {
  if (!e) return Promise.resolve();
  if (!reduceMotion.matches) confetti();
  const p = fxPlay(`<div class="xrecap" data-keep>${xmasRecapHTML(e)}
    <div class="row" style="justify-content:center"><button class="primary" id="xRecapOk">とじる</button></div></div>`, 0, 'light');
  $('xRecapOk').onclick = () => $('fx').done();
  $('xRecapOk').focus({ preventScroll: true });   // 長いまとめでも 上から読めるように
  return p;
}
// e: one December from the server (tree, recap, opened, wish). Used in the recap effect and on the record screen.
function xmasRecapHTML(e) {
  const r = e.recap, t = e.tree, C = S.catalog.measures, u = k => esc(C[k].unit);
  const rows = [
    ['🏀', '練習した日', `${r.days}日`, `練習 ${r.practices}回`],
    r.top && ['🎯', 'いちばん練習した', esc(r.top), `${t.counts[r.top]}回`],
    ['🎄', 'ツリーのかざり', `${t.total - t.gold}こ`, [t.gold ? `金の星 ${t.gold}こ` : '', t.star ? 'てっぺんの星 🌟' : ''].filter(Boolean).join('・')],
    ['🎁', 'あけたまど', `${e.opened}こ`, `25こ中`],
    ...r.challenges.map(c => ['📏', esc(C[c.type].name), `${c.best}${u(c.type)}`, c.before == null ? 'はじめての記録' : c.best > c.before ? `${c.before}${u(c.type)} から ＋${c.best - c.before}！` : `自己ベスト ${c.before}${u(c.type)}`]),
    e.wish && ['💌', 'サンタへのおねがい', e.wish.done ? 'かなった！' : 'あと少し！', `${esc(C[e.wish.type].name)} ${e.wish.target}${u(e.wish.type)}`],
    e.santa_gift && ['🎅', 'サンタのプレゼント', esc(S.catalog.gear[e.santa_gift].name), ''],
    ...r.buddies.map(b => ['🐾', esc(name(b.buddy)), `Lv.${b.to}`, b.to > b.from ? `Lv.${b.from} から ＋${b.to - b.from}` : '']),
    r.watched && ['👀', '動画を見た', `${r.watched}回`, ''],
    r.chores && ['💡', 'パパの家事', `${r.chores}回`, 'ツリーのライトに なったよ'],
  ].filter(Boolean);
  const praise = r.days >= 20 ? 'ほぼ まいにち がんばったね！ ほんとうに すごい！' : r.days >= 10 ? 'たくさん がんばったね！ 来年も いっしょに がんばろう！' : r.days ? 'がんばったね！ 来年も いっしょに がんばろう！' : '来年は いっしょに 練習しよう！';
  return `<div class="xrec"><div class="xrectree">${xmasTreeSVG(t, false)}</div>
    <div class="xrecbody"><h2>📜 きみの12月 <small>${e.year}年 12月1日〜${e.last}日</small></h2>
      <ul>${rows.map(([i, l, v, s]) => `<li><span>${i}</span><em>${l}</em><b>${v}</b><small>${s}</small></li>`).join('')}</ul>
      <p class="xpraise">${praise}</p></div></div>`;
}
// The record screen: every December so far (the current one too while it lasts).
function xmasArchive() {
  const ys = (S.xmas && S.xmas.years) || [];
  return ys.map(e => `<section class="card section xarch"><h2>🎄 ${e.year}年のクリスマス ${XM() && e.year === XM().year && XM().day < S.catalog.xmas.last ? '<small>12月のとちゅう</small>' : ''}</h2>
    ${xmasSecretHTML(e)}${xmasRecapHTML(e)}</section>`).join('') || '<section class="card"><p class="empty">まだ クリスマスの記録はないよ</p></section>';
}
