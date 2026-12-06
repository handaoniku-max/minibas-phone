// Minibas v3 — ルールクイズ (the Home card, the quiz on the effect layer, the rule card book).
// The rules are in core.py (quiz / quiz_queue / quiz_level); the questions in quizdata.js (window.RULE_QUIZ), which the
// phone version shares. Every answer is saved at once, so closing the quiz halfway loses nothing.
// れんしゅうモード (at the end of the quiz part) saves nothing: no SP, no cards, as many times as you like.
'use strict';

const quizList = () => window.RULE_QUIZ || [];
const quizItem = id => quizList().find(q => q.id === id);
// The order of the choices: the same all day for a question (a reload shows the same order), unless it keeps its order.
function quizOrder(q, day) {
  const idx = q.choices.map((_, i) => i);
  if (q.fixed) return idx;
  let h = 2166136261;
  for (const ch of day + q.id) h = Math.imul(h ^ ch.codePointAt(0), 16777619) >>> 0;
  for (let i = idx.length - 1; i > 0; i--) {
    h = Math.imul(h ^ (h >>> 15), 2246822507) >>> 0;
    const j = h % (i + 1);
    [idx[i], idx[j]] = [idx[j], idx[i]];
  }
  return idx;
}
const quizDots = streak => `<span class="qzdots">${Array.from({ length: S.catalog.quiz.master }, (_, i) => `<i class="${i < streak ? 'on' : ''}"></i>`).join('')}</span>`;
const quizSoon = () => S.quiz.levels.filter(l => l.tomorrow).map(l => `<p class="qzsoon">🔓 あしたから レベル${l.level}「${esc(l.name)}」の 問題も 出るよ！</p>`).join('');

/* ================= Home ================= */
function quizCard() {
  const z = S.quiz, C = S.catalog.quiz;
  if (!z || !z.total) return '';
  const n = z.answered.length, refills = Math.floor((z.limit - n) / C.set), nextT = C.titles.find(t => t.cards > z.cards);
  const label = !z.next ? '今日は おしまい。また明日！' : n === 0 ? `クイズを はじめる（${C.set}問）` : n % C.set ? `つづきを とく（あと${C.set - n % C.set}問）` : `おかわり！ もう${C.set}問（あと${refills}回）`;
  const today = n ? `今日 <b>${z.right}</b> / ${n}問 正解 <span class="muted">（SP＋${z.right * C.sp}）</span>
      <span class="qcdots">${z.answered.map(a => a.ok ? '⭕' : '❌').join('')}</span>` : '<span class="muted">今日は まだ といていないよ</span>';
  return `<section class="card quizcard">
    <div class="pickhead"><span class="pickicon">🧠</span><div><h2>ルールクイズ <small>1日${C.set}問 ・ おかわり${C.refills}回まで ・ 正解で SP＋${C.sp}</small></h2>
      <small>${z.title.icon} <b>${esc(z.title.name)}</b> ／ ルールカード <b>${z.cards}</b> / ${z.total}まい${nextT ? ` ／ あと${nextT.cards - z.cards}まいで「${nextT.icon} ${esc(nextT.name)}」` : ''}</small></div>
      <button data-quizbook="1">📖 ルールカード</button></div>
    <div class="gbar qcbar"><div style="width:${z.cards / z.total * 100}%"></div></div>
    ${quizSoon()}
    <div class="qcrow"><div class="qctoday">${today}</div>
      <div class="qcbtns"><button ${z.next ? '' : 'class="primary"'} data-quizprac="1" title="SPは もらえないけど、何回でも とけるよ">🔁 れんしゅう（SPなし）</button>
      <button class="primary" data-quiz="1" ${z.next ? '' : 'disabled'}>${label}</button></div></div></section>`;
}

/* ================= The quiz (on the effect layer) ================= */
let quizOpen = false;
function quizStart() {
  if (quizOpen || busy || !S.quiz?.next) return;
  quizOpen = true;
  celebrate(() => quizFx().finally(() => { quizOpen = false; }));   // after any effect that is playing, and before the next ones
}
function quizFx() {
  const n = S.quiz.answered.length, st = { start: n - n % S.catalog.quiz.set, cards: [], title: null };
  const p = fxPlay('<div class="quizbox" id="quizBox" data-keep></div>', 0, 'light');
  // A click inside never closes the quiz: the pressed button is often replaced by the next screen, and the effect layer
  // would then not find it inside the box and close.
  $('quizBox').addEventListener('click', e => e.stopPropagation());
  quizAsk(st);
  return p;
}
function quizHead(q, right, tag = '🧠 ルールクイズ') {
  return `<div class="qzhead"><span class="qztag">${tag}</span>${q ? `<span class="qzlv">レベル${q.level} ${esc(S.catalog.quiz.levels[q.level - 1])}</span>` : ''}
    <span class="qznum">${right}</span><button class="qzx" data-qzclose="1">とじる</button></div>`;
}
function quizWire(box) {
  box.querySelectorAll('[data-qzclose]').forEach(b => b.onclick = () => $('fx').done());
  box.scrollTop = 0;
}
function quizAsk(st) {
  const z = S.quiz, box = $('quizBox'), q = z.next && quizItem(z.next);
  if (!box) return;
  if (!q || z.answered.length - st.start >= S.catalog.quiz.set) return quizSummary(st);
  const k = S.data.active, seen = z.progress[q.id];
  box.innerHTML = `${quizHead(q, `${z.answered.length - st.start + 1} / ${S.catalog.quiz.set}問め`)}
    <div class="qzask"><img src="${image(k)}" alt="${esc(name(k))}"><div class="qzq"><small>${esc(name(k))}からの 問題${seen ? '' : ' <b class="qznew">NEW</b>'}</small><p>${esc(q.q)}</p></div></div>
    ${quizFig(q.fig)}
    <div class="qzchoices">${quizOrder(q, z.date).map((i, n) => `<button data-qc="${i}"><span>${'ABCD'[n]}</span>${esc(q.choices[i])}</button>`).join('')}</div>`;
  quizWire(box);
  box.querySelectorAll('[data-qc]').forEach(b => b.onclick = () => quizAnswer(st, q, Number(b.dataset.qc)));
  box.querySelector('[data-qc]').focus({ preventScroll: true });
}
async function quizAnswer(st, q, choice) {
  const box = $('quizBox'), buttons = [...box.querySelectorAll('[data-qc]')];
  buttons.forEach(b => b.disabled = true);
  if (!await act('quiz_answer', { q: q.id, choice })) return $('fx').done();   // act() told what went wrong
  const e = S.event, C = S.catalog.quiz, z = S.quiz, s = z.progress[q.id] || { streak: 0, card: '' };
  if (!e || e.type !== 'quiz') return $('fx').done();
  buttons.forEach(b => { const i = Number(b.dataset.qc); b.classList.toggle('right', i === q.answer); b.classList.toggle('wrong', i === choice && !e.ok); });
  if (e.card) st.cards.push(q.id);
  if (e.title) st.title = e.title;
  const end = z.answered.length - st.start >= C.set || !z.next;
  const card = e.card ? `<p class="qzcard">🃏 ルールカード「${q.icon} ${esc(q.card)}」を ゲット！</p>`
    : s.card ? `<p class="qzstreak">🃏 カード「${esc(q.card)}」は もう もっているよ${e.ok ? '' : '。もう一度 おぼえよう！'}</p>`
    : `<p class="qzstreak">カードまで ${quizDots(s.streak)} <small>${C.master}回 れんぞくで 正解すると、カードが もらえるよ</small></p>`;
  const res = document.createElement('div');
  res.className = 'qzres ' + (e.ok ? 'ok' : 'ng');
  res.innerHTML = `<p class="qzverdict">${e.ok ? `⭕ せいかい！ <b>SP＋${e.gain}</b>` : `❌ ざんねん！ 正解は「${esc(q.choices[q.answer])}」`}</p>
    <p class="qzwhy">💡 ${esc(q.why)}</p>${card}
    <div class="row qzgo"><button class="primary" id="qzNext">${end ? '結果を見る' : 'つぎの問題 ▶'}</button></div>`;
  box.append(res);
  box.querySelector('.qzask img').classList.add(e.ok ? 'happy' : 'sad');
  $('qzNext').onclick = () => end ? quizSummary(st) : quizAsk(st);
  $('qzNext').focus({ preventScroll: true });
  res.scrollIntoView({ block: 'nearest', behavior: reduceMotion.matches ? 'auto' : 'smooth' });
  if (e.card && !reduceMotion.matches) confetti();
}
function quizSummary(st) {
  const z = S.quiz, C = S.catalog.quiz, box = $('quizBox'), mine = z.answered.slice(st.start), k = S.data.active;
  if (!box) return;
  const right = mine.filter(a => a.ok).length, refills = Math.floor((z.limit - z.answered.length) / C.set), all = mine.length && right === mine.length;
  if (st.title && !reduceMotion.matches) confetti();
  box.innerHTML = `${quizHead(null, '結果')}
    <div class="qzsum"><img class="${all ? 'happy' : ''}" src="${image(k)}" alt="">
      <div><h2>${mine.length}問中 <b>${right}</b>問 せいかい！</h2><p class="qzsp">SP＋${right * C.sp}</p>
      <p>${all ? 'ぜんぶ せいかい！ すごい！' : 'まちがえた 問題は、また あした 出るよ。'}</p></div></div>
    <ul class="qzlist">${mine.map(a => { const q = quizItem(a.q); return `<li class="${a.ok ? 'ok' : 'ng'}"><span>${a.ok ? '⭕' : '❌'}</span><b>${q ? `${q.icon} ${esc(q.card)}` : ''}</b>${st.cards.includes(a.q) ? '<em>🃏 カード ゲット！</em>' : ''}</li>`; }).join('')}</ul>
    ${st.title ? `<p class="qztitle">${st.title.icon} しょうごう「${esc(st.title.name)}」に なった！</p>` : ''}${quizSoon()}
    <div class="row qzgo">${z.next ? `<button class="primary" id="qzMore">おかわり！ もう${C.set}問（あと${refills}回）</button>` : '<span class="muted">今日の クイズは おしまい。また明日！</span>'}
      <button id="qzPrac" ${z.next ? '' : 'class="primary"'}>🔁 れんしゅうモード（SPなし）</button><button id="qzBook">📖 ルールカード</button><button data-qzclose="1">とじる</button></div>`;
  quizWire(box);
  $('qzPrac').onclick = () => qpPick();
  if ($('qzMore')) {
    $('qzMore').onclick = () => { Object.assign(st, { start: z.answered.length, cards: [], title: null }); quizAsk(st); };
    $('qzMore').focus({ preventScroll: true });
  }
  $('qzBook').onclick = () => { $('fx').done(); setTimeout(quizBook); };
}

/* ================= れんしゅうモード (no SP, as many times as you like; nothing is saved) ================= */
// Rounds of up to QP_ROUND questions from one set. Each set keeps a shuffled deck while the app is open, so every question
// comes once before any comes again. The choices are shuffled every time (unless the question keeps its order), so the
// answer cannot be learned by its place. Every stage can be practiced, also the ones the daily quiz has not opened yet.
const QP_ROUND = 10, QP_TAG = '🔁 れんしゅうモード', qpDecks = {};
const qpShuffle = a => { for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } return a; };
function qpSets() {
  const p = S.quiz.progress, all = quizList();
  const weak = all.filter(q => p[q.id] && !p[q.id].streak).map(q => q.id);   // missed the last time in the daily quiz
  return [
    { key: 'weak', name: '📌 クイズで まちがえた 問題', ids: weak },
    ...S.catalog.quiz.levels.map((name, i) => ({ key: 'lv' + (i + 1), name: `レベル${i + 1} ${name}`, ids: all.filter(q => q.level === i + 1).map(q => q.id) })),
    { key: 'all', name: '🌈 ぜんぶの 問題から', ids: all.map(q => q.id) },
  ].filter(s => s.ids.length);
}
function quizPractice() {
  if (quizOpen || busy || !S.quiz || !quizList().length) return;
  quizOpen = true;
  celebrate(() => {
    const p = fxPlay('<div class="quizbox" id="quizBox" data-keep></div>', 0, 'light');
    $('quizBox').addEventListener('click', e => e.stopPropagation());   // see quizFx
    qpPick();
    return p.finally(() => { quizOpen = false; });
  });
}
function qpPick() {
  const box = $('quizBox'), sets = qpSets();
  if (!box) return;
  box.innerHTML = `${quizHead(null, '', QP_TAG)}
    <p class="qpnote">SPは もらえないけど、<b>何回でも</b> とけるよ。どの 問題を とく？</p>
    <div class="qpsets">${sets.map(s => `<button data-qp="${s.key}"><b>${esc(s.name)}</b><small>${s.ids.length}問${s.ids.length > QP_ROUND ? `（${QP_ROUND}問ずつ）` : ''}</small></button>`).join('')}</div>`;
  quizWire(box);
  box.querySelectorAll('[data-qp]').forEach(b => b.onclick = () => qpRound(sets.find(s => s.key === b.dataset.qp)));
  box.querySelector('[data-qp]').focus({ preventScroll: true });
}
function qpRound(set) {
  const src = set.ids.join(), n = Math.min(QP_ROUND, set.ids.length), ids = [];
  if (qpDecks[set.key]?.src !== src) qpDecks[set.key] = { src, left: [] };
  const deck = qpDecks[set.key];
  while (ids.length < n) {
    if (!deck.left.length) deck.left = qpShuffle(set.ids.filter(id => !ids.includes(id)));
    ids.push(deck.left.shift());
  }
  qpAsk({ set, ids, i: 0, answers: [], streak: 0, best: 0 });
}
function qpAsk(st) {
  const box = $('quizBox'), q = quizItem(st.ids[st.i]);
  if (!box) return;
  if (!q) return qpSummary(st);
  const k = S.data.active, order = q.choices.map((_, i) => i);
  box.innerHTML = `${quizHead(q, `${st.i + 1} / ${st.ids.length}問め`, QP_TAG)}
    <div class="qzask"><img src="${image(k)}" alt="${esc(name(k))}"><div class="qzq"><small>${esc(name(k))}からの 問題（れんしゅう）</small><p>${esc(q.q)}</p></div></div>
    ${quizFig(q.fig)}
    <div class="qzchoices">${(q.fixed ? order : qpShuffle(order)).map((i, n) => `<button data-qc="${i}"><span>${'ABCD'[n]}</span>${esc(q.choices[i])}</button>`).join('')}</div>`;
  quizWire(box);
  box.querySelectorAll('[data-qc]').forEach(b => b.onclick = () => qpAnswer(st, q, Number(b.dataset.qc)));
  box.querySelector('[data-qc]').focus({ preventScroll: true });
}
function qpAnswer(st, q, choice) {
  const box = $('quizBox'), ok = choice === q.answer;
  box.querySelectorAll('[data-qc]').forEach(b => { const i = Number(b.dataset.qc); b.disabled = true; b.classList.toggle('right', i === q.answer); b.classList.toggle('wrong', i === choice && !ok); });
  st.answers.push({ q: q.id, ok });
  st.i++;
  st.streak = ok ? st.streak + 1 : 0;
  st.best = Math.max(st.best, st.streak);
  const end = st.i >= st.ids.length, res = document.createElement('div');
  res.className = 'qzres ' + (ok ? 'ok' : 'ng');
  res.innerHTML = `<p class="qzverdict">${ok ? '⭕ せいかい！' : `❌ ざんねん！ 正解は「${esc(q.choices[q.answer])}」`}${ok && st.streak >= 3 ? `<span class="qpfire">🔥 ${st.streak}問 れんぞく！</span>` : ''}</p>
    <p class="qzwhy">💡 ${esc(q.why)}</p>
    <div class="row qzgo"><button class="primary" id="qzNext">${end ? '結果を見る' : 'つぎの問題 ▶'}</button></div>`;
  box.append(res);
  box.querySelector('.qzask img').classList.add(ok ? 'happy' : 'sad');
  $('qzNext').onclick = () => end ? qpSummary(st) : qpAsk(st);
  $('qzNext').focus({ preventScroll: true });
  res.scrollIntoView({ block: 'nearest', behavior: reduceMotion.matches ? 'auto' : 'smooth' });
}
function qpSummary(st) {
  const box = $('quizBox'), k = S.data.active;
  if (!box) return;
  const right = st.answers.filter(a => a.ok).length, wrong = st.answers.filter(a => !a.ok).map(a => a.q), all = !wrong.length;
  const home = st.set.parent || st.set;   // after a round of the missed ones, 「つづける」 goes on with the set they came from
  if (all && !reduceMotion.matches) confetti();
  box.innerHTML = `${quizHead(null, '結果', QP_TAG)}
    <div class="qzsum"><img class="${all ? 'happy' : ''}" src="${image(k)}" alt="">
      <div><h2>${st.answers.length}問中 <b>${right}</b>問 せいかい！</h2>${st.best >= 3 ? `<p class="qpfire">🔥 さいこう ${st.best}問 れんぞく</p>` : ''}
      <p>${all ? 'ぜんぶ せいかい！ すごい！' : 'まちがえた 問題を もう一度 といて、おぼえちゃおう！'}</p><p class="muted">れんしゅうなので SPと カードは ないよ</p></div></div>
    <ul class="qzlist">${st.answers.map(a => { const q = quizItem(a.q); return `<li class="${a.ok ? 'ok' : 'ng'}"><span>${a.ok ? '⭕' : '❌'}</span><b>${q.icon} ${esc(q.card)}${a.ok ? '' : `<small>正解：${esc(q.choices[q.answer])}</small>`}</b></li>`; }).join('')}</ul>
    <div class="row qzgo">${wrong.length ? `<button class="primary" id="qpWrong">まちがえた ${wrong.length}問を もう1回</button>` : ''}
      <button id="qpAgain" ${wrong.length ? '' : 'class="primary"'}>つづける（${esc(home.name)}）</button><button id="qpPick">ほかの 問題を えらぶ</button><button data-qzclose="1">とじる</button></div>`;
  quizWire(box);
  if ($('qpWrong')) $('qpWrong').onclick = () => qpRound({ key: 'retry', name: 'まちがえた 問題', ids: wrong, parent: home });
  $('qpAgain').onclick = () => qpRound(home);
  $('qpPick').onclick = () => qpPick();
  ($('qpWrong') || $('qpAgain')).focus({ preventScroll: true });
}

/* ================= Court pictures ================= */
// A court of 28 m × 15 m (10 px a meter), or the hoop from the side. The part the question is about is orange.
function quizFig(kind) {
  if (!kind) return '';
  const hl = on => on ? 'hl' : '';
  if (kind === 'ring') return `<svg class="qzfig" viewBox="0 0 240 160" role="img" aria-label="リングの高さは 2m60cm">
    <line x1="10" y1="146" x2="230" y2="146" class="fl"/>
    <rect x="186" y="26" width="9" height="120" rx="2" class="pole"/><line x1="160" y1="34" x2="187" y2="34" class="pole2"/>
    <rect x="154" y="14" width="7" height="48" rx="2" class="board"/>
    <path d="M128 46 l4 22 h22 l4 -22" class="net"/><ellipse cx="141" cy="46" rx="18" ry="5" class="ring hl"/>
    <line x1="92" y1="46" x2="92" y2="146" class="dim"/><path d="M86 54 l6 -8 6 8 M86 138 l6 8 6 -8" class="dim"/><line x1="84" y1="46" x2="122" y2="46" class="dim dash"/>
    <text x="82" y="103" class="lab big" text-anchor="end">2m60cm</text></svg>`;
  const X = 10, Y = 10, W = 280, H = 150, cy = Y + H / 2, side = f => [f(x => x), f(x => 2 * X + W - x)].join('');
  const paint = side(m => `<rect x="${Math.min(m(X), m(X + 52))}" y="${cy - 24.5}" width="52" height="49" class="paint ${hl(kind === 'paint')}"/>`);
  const semi = side(m => `<path d="M${m(X + 52)} ${cy - 18} A18 18 0 0 ${m(1) === 1 ? 1 : 0} ${m(X + 52)} ${cy + 18}" class="ln"/>`);
  const ft = side(m => `<line x1="${m(X + 52)}" y1="${cy - 24.5}" x2="${m(X + 52)}" y2="${cy + 24.5}" class="ln ${hl(kind === 'ft')}"/>`);
  const hoop = side(m => `<line x1="${m(X + 12)}" y1="${cy - 9}" x2="${m(X + 12)}" y2="${cy + 9}" class="bb"/><circle cx="${m(X + 15.7)}" cy="${cy}" r="2.6" class="rim"/>`);
  const extra = kind === 'ft' ? `<line x1="${X + 12}" y1="${cy + 40}" x2="${X + 52}" y2="${cy + 40}" class="dim"/><path d="M${X + 18} ${cy + 36} l-6 4 6 4 M${X + 46} ${cy + 36} l6 4 -6 4" class="dim"/><text x="${X + 24}" y="${cy + 56}" class="lab">4m</text>`
    : kind === 'court' ? `<text x="150" y="${Y + 20}" class="lab mid">たて 22～28m</text><text x="150" y="${Y + H - 8}" class="lab mid">よこ 12～15m</text>`
    : kind === 'circle' ? `<circle cx="150" cy="${cy}" r="3" class="ball"/>`
    : '';
  return `<svg class="qzfig" viewBox="0 0 300 170" role="img" aria-label="コートの図">
    <rect x="${X}" y="${Y}" width="${W}" height="${H}" class="court ${hl(kind === 'line' || kind === 'court')}"/>
    ${paint}${semi}${ft}
    <line x1="150" y1="${Y}" x2="150" y2="${Y + H}" class="ln ${hl(kind === 'center')}"/>
    <circle cx="150" cy="${cy}" r="18" class="ln ${kind === 'circle' ? 'hl fillhl' : ''}"/>
    ${hoop}${extra}</svg>`;
}

/* ================= The rule card book ================= */
function quizBook() {
  const z = S.quiz, C = S.catalog.quiz;
  const titles = C.titles.map(t => `<span class="qtitle ${z.cards >= t.cards ? 'got' : ''}">${z.cards >= t.cards ? t.icon : '🔒'} ${esc(t.name)}<small>${t.cards}まい</small></span>`).join('');
  const levels = z.levels.map(l => {
    const cards = quizList().filter(q => q.level === l.level).map(q => {
      const p = z.progress[q.id];
      if (p?.card) return `<div class="rcard got"><span>${q.icon}</span><b>${esc(q.card)}</b><small>${esc(q.why)}</small></div>`;
      if (!l.open) return '<div class="rcard locked"><span>🔒</span><b>？？？</b></div>';
      return `<div class="rcard"><span>❔</span><b>${p ? esc(q.card) : '？？？'}</b>${quizDots(p?.streak || 0)}</div>`;
    }).join('');
    const lock = l.open ? '' : `<small class="rlock">🔒 ${l.tomorrow ? 'あしたから 出るよ！' : `レベル${l.level - 1}の カードを ${z.levels[l.level - 2].need}まい 集めると 出てくるよ`}</small>`;
    return `<h3 class="rlv">レベル${l.level} ${esc(l.name)} <small>${l.cards} / ${l.total}まい</small>${lock}</h3><div class="rcards">${cards}</div>`;
  }).join('');
  modal('📖 ルールカード', `<p class="rnow">${z.title.icon} いまの しょうごう <b>${esc(z.title.name)}</b> ／ カード <b>${z.cards}</b> / ${z.total}まい</p>
    <div class="qtitles">${titles}</div>
    <p class="muted small">同じ 問題に ${C.master}回 れんぞくで 正解すると、その ルールの カードが もらえるよ。一度 もらった カードは 消えないよ。</p>${levels}`);
  $('dialog').classList.add('wide');
}
