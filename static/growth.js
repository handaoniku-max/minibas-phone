// Minibas v3 — 今日のおすすめ練習・練習メニュー・週の目標・チャレンジの日・月のまとめ (Home cards, the record tab, effects).
// The rules are in core.py (growth / picks / week_goal / challenge_week / month_recap). Everything is recomputed from
// the records, so undo just works.
'use strict';

const GCOL = { '基礎体力': '#64748b', 'ドリブル': '#e5484d', 'ピボット': '#8e5cd9', 'シュート': '#e3a008', 'ディフェンス': '#30a46c', 'パス': '#3b82f6', 'その他': '#f28bb0', "SUN's": '#f07a36' };
const GTYPE = { rabbit: '⚡', cat: '🎯', fluff: '🛡️' };   // the あいぼうバトル type of each buddy
const WDAY = '月火水木金土日';   // Monday = 0, like core.py
const pickOn = ds => (S.growth?.picks || []).find(p => p.date === ds);
// the last day a video was practiced before `day` (so a menu pressed today keeps its place in the list)
const lastPractice = (id, day) => S.data.activities.filter(a => a.video === id && a.type === 'practice' && a.date < day).reduce((m, a) => a.date > m ? a.date : m, '');
// Days that count for the weekly goal: a practice, a challenge record or a 練習試合.
const practicedOn = ds => S.data.activities.some(a => a.date === ds && a.type === 'practice') || S.data.measures.some(r => r.date === ds) || S.data.scrimmages.some(r => r.date === ds);

/* ================= Home ================= */
// 今日のおすすめ練習: the category, its menus (one press records them), a press for any other practice of it, and the
// buddy that suits it. Follows the record date chosen on Home (the last 14 days have a pick).
function pickCard() {
  const p = pickOn(date);
  if (!p) return '';
  const C = S.catalog, info = date === today() ? S.growth.pick : null, cat = p.category, sp = C.pick_sp;
  const menus = S.data.videos.filter(v => v.kind === 'menu' && !v.hidden && v.category === cat)
    .sort((a, b) => lastPractice(a.id, date).localeCompare(lastPractice(b.id, date))).slice(0, 3);
  const why = !info ? `${jpDate(date)}の おすすめ` : info.since == null ? 'まだ 一度も 練習していないよ' : `いちばん長く 練習していないよ（${info.since}日ぶり）`;
  const field = C.field_cats.includes(cat) ? `<p class="picknote">🏀 シュートとパスは 場所がいるので、${WDAY[C.field_day]}曜日だけの おすすめ。家なら メニューの「ねころびシュート」「かべパス」が できるよ</p>` : '';
  const santa = S.xmas?.season && info && S.xmas.tree.order ? '<p class="picknote xm">🎅 12月は サンタ指令と おなじ。練習すると ツリーに 金の星も つくよ</p>' : '';
  const free = S.data.activities.some(a => a.date === date && a.type === 'practice' && !a.video && a.category === cat);
  const fit = Object.entries(C.buddy_cats).find(([, cs]) => cs.includes(cat))[0], k = S.data.active;
  const hint = fit !== k ? `<div class="pickbuddy"><img src="${image(fit)}" alt=""><span>💡 ${esc(cat)}は ${esc(name(fit))}（${label(fit)}）の とくい。${esc(name(fit))}を 育てると、あいぼうバトルで ${GTYPE[fit]}わざが 強くなるよ <small>（Lv.${S.stats[fit].level}）</small></span>
    <button data-switch="${fit}" ${isMatchPlaying() ? 'disabled' : ''}>${esc(name(fit))}を 育てる</button></div>` : '';
  return `<section class="card pick ${p.done ? 'done' : ''}" style="--c:${GCOL[cat]}">
    <div class="pickhead"><span class="pickicon">🎯</span><div><h2>今日のおすすめ練習：<b class="pickcat">${esc(cat)}</b></h2>
      <small>${why} ／ 練習すると <b>SP＋${sp}</b>（1日1回）</small></div>
      ${p.done ? `<span class="pickdone">✓ たっせい！ SP＋${sp}</span>` : ''}</div>
    ${santa}${field}
    <div class="pickmenus">${menus.map(v => `<div class="qrow"><button class="qthumb" data-play="${v.id}" title="やり方を見る">📝</button>
      <div class="t"><b title="${esc(v.title)}">${esc(v.title)}</b><span class="muted small pickmemo">${esc(v.memo)}</span></div>${recordButtons(v)}</div>`).join('')}
      <div class="qrow"><span class="qthumb">🏃</span><div class="t"><b>ほかの ${esc(cat)}の練習</b><span class="muted small">動画や メニューなしで 練習したとき</span></div><span></span>
      <button class="${free ? 'done' : 'primary'}" data-pickfree="${esc(cat)}" ${free ? 'disabled' : ''}>${free ? '✓ 練習した' : '練習した！ ＋5'}</button></div></div>
    ${hint}</section>`;
}
// The thin band on きょう: this week's days and the goal. The full card (streak, badges, the challenge of the week) is in きろく.
function weekBand() {
  const w = S.growth.week, C = S.catalog, n = w.this_week, goal = w.goal;
  const cells = weekCells().map(([ds, wd, p, g, m]) => `<b class="${p ? 'ok' : g || m ? 'other' : ''} ${ds === today() ? 'now' : ''}" title="${jpDate(ds)}">${wd}</b>`).join('');
  return `<button class="hband wk" data-gotab="record" data-rsub="growth" title="くわしくは「記録」"><span class="hbi">🗓️</span><span class="hbt"><b>今週の目標 ${Math.min(n, goal)}/${goal}日</b>
    <small>${w.done ? `🎯 達成！ SP＋${C.week_sp}` : `あと${goal - n}日で SP＋${C.week_sp}`}${w.current ? ` ・ 🔥${w.current}週連続` : ''}</small></span><span class="wcells">${cells}</span></button>`;
}
// [date, weekday, practiced, 練習試合, challenge] for Monday..Sunday of this week
function weekCells() {
  const now = new Date(today() + 'T00:00'), mon = new Date(now); mon.setDate(now.getDate() - (now.getDay() + 6) % 7);
  const iso = d => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
  return Array.from({ length: 7 }, (_, i) => { const d = new Date(mon); d.setDate(mon.getDate() + i); const ds = iso(d);
    return [ds, WDAY[i], S.data.activities.some(a => a.date === ds && a.type === 'practice'), !!scrimOn(ds), S.data.measures.some(r => r.date === ds)]; });
}
// The weekly card on きろく ＞ ふりかえり: this week's days, the goal, weeks in a row and the challenge of the week.
function weekCard() {
  const now = new Date(today() + 'T00:00'), mon = new Date(now); mon.setDate(now.getDate() - (now.getDay() + 6) % 7);
  const iso = d => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
  const days = Array.from({ length: 7 }, (_, i) => { const d = new Date(mon); d.setDate(mon.getDate() + i); return iso(d); });
  const w = S.growth.week, c = S.growth.challenge, C = S.catalog, goal = w.goal, n = w.this_week;
  const cells = days.map((ds, i) => {
    const p = S.data.activities.filter(a => a.date === ds && a.type === 'practice'), watched = S.data.activities.some(a => a.date === ds && a.type === 'watch');
    const g = scrimOn(ds), m = S.data.measures.some(r => r.date === ds);
    const main = p.length ? `<img src="${image(p[0].buddy)}" alt="">` : g ? '<span class="gm">🏆</span>' : m ? '<span class="gm">📏</span>' : '';
    return `<div>${WDAY[i]}<div class="d ${p.length ? 'st-' + p[0].buddy : practicedOn(ds) ? 'st-other' : ''} ${ds === today() ? 'today' : ''} ${ds > today() ? 'future' : ''}">${main}${watched ? '<span class="w">👀</span>' : ''}${g && p.length ? '<span class="g">🏆</span>' : ''}</div></div>`;
  }).join('');
  const next = w.badges.find(b => !b.earned);
  const streak = w.current ? `🔥 <b>${w.current}</b>週連続 たっせい中` : w.best ? `さいこう ${w.best}週連続` : '目標を つづけると バッジが もらえるよ';
  return `<section class="card"><h2>🗓️ 今週 <small>月〜日 ・ くわしくは「記録」</small></h2><div class="week">${cells}</div>
    <p class="weekmsg">今週 <b>${n}</b> / ${goal}日 練習！ <span class="muted">${w.done ? `🎯 目標たっせい！ SP＋${C.week_sp}` : n ? `あと${goal - n}日で 目標たっせい（SP＋${C.week_sp}）` : `1週間に ${goal}日 練習しよう`}</span></p>
    <div class="gbar wgoal"><div style="width:${Math.min(100, n / goal * 100)}%"></div></div>
    <p class="wline">${streak}${next ? ` <span class="muted">／ 次のバッジ「${next.icon} ${esc(next.name)}」まで あと${next.weeks - w.current}週</span>` : ''}</p>
    <p class="wline">📏 今週のチャレンジ ${c.done ? '<b class="ok">✓ 記録した</b>' : `<span class="muted">まだ（${WDAY[c.day]}曜日は チャレンジの日・SP＋${C.challenge_week_sp}）</span>`}</p></section>`;
}

/* ================= Record: 📈 ふりかえり ================= */
function badgeGrid(w) {
  return `<div class="badges">${w.badges.map(b => `<div class="badge ${b.earned ? 'got' : ''}"><span>${b.earned ? b.icon : '🔒'}</span><b>${esc(b.name)}</b><small>${b.weeks}週連続 ／ SP＋${b.sp}</small></div>`).join('')}</div>`;
}
function growthArchive() {
  const w = S.growth.week, C = S.catalog;
  const dots = w.weeks.map((ok, i) => `<span class="wdot ${ok ? 'ok' : ''} ${i === w.weeks.length - 1 ? 'now' : ''}" title="${i === w.weeks.length - 1 ? '今週' : `${w.weeks.length - 1 - i}週まえ`}">${ok ? '✓' : ''}</span>`).join('');
  const months = S.growth.months.filter(m => m.days || m.practices || m.watched || m.quiz);
  return `<section class="card"><h2>🗓️ 週の目標 <small>1週間（月〜日）に ${w.goal}日 練習すると SP＋${C.week_sp}</small></h2>
      <p class="streak">いま <b>${w.current}</b>週連続 <span class="muted">／ さいこう記録 ${w.best}週 ／ これまでに ${w.met}週 たっせい</span></p>
      ${w.weeks.length ? `<div class="wdots"><small class="muted">さいきんの ${w.weeks.length}週</small>${dots}</div>` : ''}
      ${badgeGrid(w)}
      <p class="muted small">練習・チャレンジの記録・練習試合の どれかが ある日を 1日と 数えるよ。バッジは さいこう記録で きまるので、一度 とったら 消えないよ。</p></section>
    ${months.map(m => `<section class="card section"><h2>📅 ${monthName(m.month)} ${m.partial ? '<small>今月（とちゅう）</small>' : ''}</h2>${monthRecapHTML(m)}</section>`).join('') || '<section class="card section"><p class="empty">まだ 記録がないよ</p></section>'}`;
}
const monthName = month => `${month.slice(0, 4)}年${Number(month.slice(5))}月`;
// e: one month from the server (core.month_recap). Used in the effect and on the record screen.
function monthRecapHTML(m) {
  const C = S.catalog.measures, u = k => esc(C[k].unit), mo = Number(m.month.slice(5));
  const diff = m.days - m.prev_days;
  const rows = [
    ['🏀', '練習した日', `${m.days}日`, [m.practices ? `練習 ${m.practices}回` : '', m.prev_days ? (diff > 0 ? `先月より ＋${diff}日！` : diff < 0 ? `先月は ${m.prev_days}日` : '先月と おなじ') : ''].filter(Boolean).join(' ・ ')],
    m.weeks && ['🗓️', '週の目標 たっせい', `${m.weeks}週`, ''],
    m.picks && ['🎯', 'おすすめ練習', `${m.picks}日`, 'たっせい'],
    m.scrimmages && ['🏆', '練習試合', `${m.scrimmages}回`, ''],
    ...m.challenges.map(c => ['📏', esc(C[c.type].name), `${c.best}${u(c.type)}`, c.before == null ? 'はじめての記録' : c.best > c.before ? `${c.before}${u(c.type)} から ＋${c.best - c.before}！` : `自己ベスト ${c.before}${u(c.type)}`]),
    ...m.buddies.map(b => ['🐾', esc(name(b.buddy)), `Lv.${b.to}`, b.to > b.from ? `Lv.${b.from} から ＋${b.to - b.from}` : '']),
    m.watched && ['👀', '動画を見た', `${m.watched}回`, ''],
    m.chores && ['💪', 'パパの家事', `${m.chores}回`, ''],
    m.quiz && ['🧠', 'ルールクイズ', `${m.quiz}問 正解`, m.cards ? `カード ＋${m.cards}まい` : ''],
  ].filter(Boolean);
  const cats = S.catalog.categories.filter((c, i) => i < 6 || m.counts[c]), top = Math.max(1, ...cats.map(c => m.counts[c]));
  const bars = cats.map(c => `<div class="mbar"><span>${esc(c)}</span><div><i style="width:${m.counts[c] / top * 100}%;background:${GCOL[c]}"></i></div><b>${m.counts[c]}</b></div>`).join('');
  const home = S.catalog.home_cats, low = home.reduce((a, c) => m.counts[c] < m.counts[a] ? c : a, home[0]);
  const praise = m.days >= 20 ? 'ほぼ まいにち がんばったね！ ほんとうに すごい！' : m.days >= 12 ? 'たくさん がんばったね！' : m.days ? 'よく がんばったね！' : 'つぎは いっしょに 練習しよう！';
  const tip = m.practices ? `${m.partial ? 'このあと' : '来月'}は「${esc(low)}」も やってみよう！` : '';
  return `<div class="mrec"><div class="mrecbars"><h3>どの練習を したかな？</h3>${bars}</div>
    <div class="mrecbody"><ul>${rows.map(([i, l, v, s]) => `<li><span>${i}</span><em>${l}</em><b>${v}</b><small>${s}</small></li>`).join('')}</ul>
      <p class="mpraise">${praise}${tip ? `<br><small>${tip}</small>` : ''}</p></div></div>`;
}

/* ================= Effects ================= */
// After a practice / challenge / 練習試合: the bonuses it reached. Returns the text (or ''); new badges get an effect.
function growthNews(before, next) {
  const a = before.economy, b = next.economy, out = [];
  if (!before.growth || !next.growth) return '';
  if (b.pick_bonus > a.pick_bonus) out.push(`🎯 おすすめ練習 たっせい！ SP＋${b.pick_bonus - a.pick_bonus}`);
  if (b.week_bonus > a.week_bonus) out.push(`🗓️ 週の目標 たっせい！ SP＋${b.week_bonus - a.week_bonus}`);
  if (b.challenge_week_bonus > a.challenge_week_bonus) out.push(`📏 今週のチャレンジ SP＋${b.challenge_week_bonus - a.challenge_week_bonus}`);
  next.growth.week.badges.forEach((x, i) => { if (x.earned && !before.growth.week.badges[i].earned) celebrate(() => weekBadgeFx(x)); });
  return out.join('　');
}
function weekBadgeFx(b) {
  if (!reduceMotion.matches) confetti();
  return fxPlay(`<div class="rays t3"></div>
    <div class="gres t3"><span class="tag">週の目標 ${b.weeks}週連続！</span>
      <p class="badgebig">${b.icon}</p><h2>バッジ「${esc(b.name)}」をゲット！</h2>
      <p>${b.weeks}週 つづけて がんばったね ／ SP＋${b.sp}</p></div>`, 4200, 'light');
}
function monthRecapFx(m) {
  if (!m) return Promise.resolve();
  if (!reduceMotion.matches) confetti();
  const p = fxPlay(`<div class="mrecap" data-keep><h2>📅 きみの${Number(m.month.slice(5))}月 <small>${monthName(m.month)}の がんばり</small></h2>${monthRecapHTML(m)}
    <div class="row" style="justify-content:center"><button class="primary" id="mRecapOk">とじる</button></div></div>`, 0, 'light');
  $('mRecapOk').onclick = () => $('fx').done();
  $('mRecapOk').focus({ preventScroll: true });   // 長いまとめでも 上から読めるように
  return p;
}
// The first time the app is opened in a new month: last month's まとめ, once (kept in the data).
let monthBusy = false;
function monthRecapCheck() {
  const month = S.growth?.recap;
  if (!month || monthBusy || busy || $('dialog').open) return;
  // the game scripts load after this one: the first render may come before they are there
  if ((typeof BT !== 'undefined' && BT) || (typeof RUN !== 'undefined' && RUN) || (typeof DR !== 'undefined' && DR) || (typeof DUEL !== 'undefined' && DUEL) || isMatchPlaying()) return;
  monthBusy = true;
  celebrate(async () => {
    try { if (await act('recap_seen', { month })) await monthRecapFx(S.growth.months.find(m => m.month === month)); } finally { monthBusy = false; }
  });
}
