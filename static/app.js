// Minibas v3 — screens for the redesigned UI (PC only, operated by a child).
// Shared state and helpers (S, act, modal, esc, image, name, tab, date, ...) come from legacy.js.
'use strict';

let practiceTab = 'videos', playTab = 'match', recordTab = 'calendar';
let buddyView = null, showAllTeam = false, playerId = null;
let undoTimer = null, undoAction = null, rewardTimer = null;

const SKILL_STEPS = [3, 7, 15];
const label = k => kinds.find(x => x[0] === k)[1];
const isMatchPlaying = () => !!(S.match && !S.match.done);
const ytThumb = v => v.kind === 'video' || !v.kind ? `https://i.ytimg.com/vi/${encodeURIComponent(v.youtube)}/mqdefault.jpg` : '';
const ytHref = v => v.kind === 'playlist' ? 'https://www.youtube.com/playlist?list=' + encodeURIComponent(v.youtube) : 'https://www.youtube.com/watch?v=' + encodeURIComponent(v.youtube);
const ytEmbed = v => v.kind === 'playlist' ? 'https://www.youtube.com/embed/videoseries?list=' + encodeURIComponent(v.youtube) : 'https://www.youtube.com/embed/' + encodeURIComponent(v.youtube);
const recordedOn = (videoId, type) => S.data.activities.some(a => a.video === videoId && a.type === type && a.date === date);
const practiceDays = videoId => new Set(S.data.activities.filter(a => a.video === videoId && a.type === 'practice').map(a => a.date)).size;
const jpDate = ds => `${Number(ds.slice(5, 7))}月${Number(ds.slice(8))}日（${'日月火水木金土'[new Date(ds + 'T00:00').getDay()]}）`;

/* ================= Shell ================= */
function render() {
  if (OP.audio && !$('dialog').open) opStop();
  document.body.classList.toggle('battle-mode', tab === 'play' && playTab === 'match' && !!S.match);
  const navTab = tab === 'gacha' ? 'buddy' : tab;   // ガチャ is a page of 相棒
  document.querySelectorAll('.side [data-tab]').forEach(b => b.classList.toggle('on', b.dataset.tab === navTab));
  $('parentBtn').classList.toggle('on', tab === 'settings');
  xmasTheme();
  hud();
  // tab 'settings' is the おうちの人 screen (the name is kept so the phone version's settings() still plugs in)
  ({ home, practice, buddy, play, gacha, record, settings: parentScreen, manager, event: eventScreen })[tab]();
  xmasSantaCheck();
  monthRecapCheck();
}
function goTab(to, sub) {
  if (busy) return;
  tab = to;
  if (to === 'play' && sub) playTab = sub;
  if (to === 'practice' && sub) practiceTab = sub;
  render();
  window.scrollTo({ top: 0 });
}
function hud() {
  const k = S.data.active, s = S.stats[k], e = S.economy, hat = hatOn();
  if (!$('hudBar') || $('hud').dataset.buddy !== k + hat) {
    $('hud').dataset.buddy = k + hat;
    const face = `<img class="face ${k}" id="hudFace" alt="">`;
    $('hud').innerHTML = `<div class="hud">
      ${hat ? `<span class="hatbox hb-face">${face}<span class="hatlayer"><span class="hat" id="hudHat">${hatPic()}</span></span></span>` : face}
      <div class="who"><b id="hudName"></b><small>${label(k)}</small></div>
      <div class="xp"><span class="lv" id="hudLv"></span><div class="xpbar"><div id="hudBar"></div></div><small id="hudNext"></small></div>
      <div class="grow"></div>
      <button class="pill bell" id="hudNews" title="アプリのお知らせ">🔔 お知らせ</button>
      <button class="pill sp" id="hudSp" title="SPはガチャで使うよ"></button>
      <button class="pill gp" id="hudGp" title="GPはゲームで使うよ"></button></div>`;
    $('hudGp').onclick = () => goTab('play');
    $('hudSp').onclick = () => goTab('gacha');
    $('hudNews').onclick = newsModal;
  }
  const newest = typeof newsList === 'function' && newsList()[0];
  $('hudNews').classList.toggle('new', !!newest && (new Date(today()) - new Date(newest.date)) / 864e5 <= 7);
  const c = S.coach, q = S.catalog.coach_quota;
  $('hudGp').textContent = `🪙 GP ${c.gp.available}`;
  $('hudFace').src = image(k);
  $('hudName').textContent = name(k);
  $('hudLv').textContent = 'Lv.' + s.level;
  $('hudBar').style.width = (s.xp % 20) * 5 + '%';
  $('hudNext').textContent = `次まで ${20 - s.xp % 20}`;
  $('hudSp').textContent = `💎 SP ${e.available}`;
  // Each point is also shown on the menu item where it is spent; Papa's weekly exercise moved off the bar to パパかんとく.
  $('navSp').textContent = `SP ${e.available}`;
  $('navGp').textContent = `GP ${c.gp.available}`;
  $('navCoach').textContent = `${Math.min(c.this_week, q)}/${q}`;
  $('navCoach').classList.toggle('ok', c.this_week >= q);
  $('navCoach').classList.toggle('warn', c.rebound);
  if ($('hudHat')) $('hudHat').style.cssText = hatVars(k + s.look);
  xmasChip();
}
function seg(attr, current, items) {
  return `<div class="seg">${items.map(([k, l]) => `<button data-${attr}="${k}" class="${k === current ? 'on' : ''}">${l}</button>`).join('')}</div>`;
}
// ガチャ lives under あいぼう: the two pages share one tab row.
let buddyPage = 'look';
const buddyTabs = () => seg('btab', tab === 'gacha' ? 'gacha' : buddyPage, [['look', '🐰 プロフィール'], ['gear', '👟 装備'], ['power', '📊 能力・技'], ['gacha', '🎁 ガチャ']]);
const practiceTabs = () => seg('prtab', practiceTab, [['videos', '📺 動画'], ['challenge', '📏 チャレンジ']]);
// Big cards instead of a small segmented control, so the mini games are easy to notice.
function playTabs() {
  const b = S.coach.battles, cost = S.catalog.run_cost, gp = S.coach.gp.available;
  const games = [   // [tab, icon, title, text, price, enough points to play]
    ['match', '⚔️', '3on3対戦', 'ライバルチームと試合', b.left ? `今日あと${b.left}回・勝つとGP` : '今日はおしまい', true],
    ['battle', '🐾', 'あいぼうバトル', '3人でターンバトル', `1回 ${cost}GP`, gp >= cost],
    ['run', '🏃', 'ドリブルラン', 'じゃまをかわしてゴールへ', `1回 ${cost}GP`, gp >= cost],
    ['shoot', '🏀', 'シュートラッシュ', 'ねらってシュート連発', `1回 ${cost}GP`, gp >= cost],
    ...(S.duel ? [['duel', '⛹️', '1on1', '5本先取・矢印キーで勝負', S.duel.today ? '今日のSPはゲット済み' : `勝つとSP＋${S.duel.sp}（1日1回）`, true]] : []),
    ...(S.quiz?.total ? [['quiz', '🧠', 'ルールクイズ', '練習・ルールカード', 'GPは使わない', true]] : [])];
  return `<div class="gamepick">${games.map(([k, i, t, d, n, ok]) => `<button data-pltab="${k}" class="${k === playTab ? 'on' : ''}">
    <i>${i}</i><span><b>${t}</b><small>${d}</small><em class="${ok ? '' : 'short'}">${n}</em></span></button>`).join('')}</div>`;
}
const recordTabs = () => seg('rtab', recordTab, [['calendar', '📅 カレンダー'], ['growth', '📈 ふりかえり'], ['best', '👑 ベスト'], ['matches', '🏆 試合'], ...(S.xmas?.years?.length ? [['xmas', '🎄 クリスマス']] : [])]);

/* ================= Rewards and quick undo ================= */
// Called by act() after every successful action. Returning true suppresses the plain toast.
function onActed(action, before, next) {
  if (action === 'record') {
    const known = new Set(before.data.activities.map(a => a.id));
    const added = next.data.activities.find(a => !known.has(a.id));
    if (!added) return false;
    const k = added.buddy, b = before.stats[k], n = next.stats[k], xp = added.type === 'watch' ? 1 : 5;
    const skillUps = Object.keys(n.skills).filter(s => n.skills[s] > b.skills[s]);
    // Big moments get a full-screen effect (evolution first, then each new/upgraded skill); the rest a small popup.
    if (n.stage > b.stage) celebrate(() => evolutionFx(k, b.stage, n.stage, n.level));
    else if (n.level > b.level) {
      reward(image(k), 'レベルアップ！', `${name(k)}が Lv.${n.level} になった！`, true);
      if (!reduceMotion.matches) confetti();
    } else if (!skillUps.length) reward(image(k), `＋${xp}`, '経験値とSPをゲット！');
    for (const s of skillUps) celebrate(() => skillFx(k, s, n.skills[s]));
    const news = [growthNews(before, next), xmasNews(before, next)].filter(Boolean).join('　');
    if (news) tell(news);
    celebrate(() => offerUndo(`${added.type === 'watch' ? '見た' : '練習'}を記録したよ`, () => act('undo', { id: added.id })));
    if (playerId && $('playerActs')) playerButtons();
    return true;
  }
  if (action === 'measure') {
    const known = new Set(before.data.measures.map(r => r.id));
    const added = next.data.measures.find(r => !known.has(r.id));
    if (added) offerUndo('チャレンジを記録したよ', () => act('unmeasure', { id: added.id }));
    const news = [growthNews(before, next), xmasNews(before, next)].filter(Boolean).join('　');
    if (news) { tell(next.message + '　' + news); return true; }
    return false;
  }
  if (action === 'scrimmage') {
    const k = next.data.active;
    reward(image(k), `SP＋${next.event.gain}`, '練習試合おつかれさま！', true);
    if (!reduceMotion.matches) confetti();
    offerUndo('練習試合を記録したよ', () => act('unscrimmage', { id: next.event.id }));
    const news = [growthNews(before, next), xmasNews(before, next)].filter(Boolean).join('　');   // in December a 練習試合 also opens the day's window
    if (news) tell(news);
    return true;
  }
  if (action === 'fuse') { celebrate(() => fuseFx(next.event)); return true; }
  if (action === 'recap_seen' || action === 'quiz_answer' || action === 'santa_gift') return true;   // the quiz and Santa's present show their own result
  if (action === 'xmas_open') {
    celebrate(() => xmasOpenFx(next.event));
    if (next.xmas?.now?.secret && !before.xmas?.now?.secret) celebrate(xmasSecretFx);   // the 10th window
    return true;
  }
  if (action === 'settings' && JSON.stringify(next.data.settings.video_sort) !== JSON.stringify(before.data.settings.video_sort)) return true;
  if (action === 'chore') {
    const known = new Set(before.data.coach.chores.map(r => r.id));
    const added = next.data.coach.chores.find(r => !known.has(r.id));
    if (!added) return false;
    const b = before.coach, n = next.coach, t = S.catalog.chores[added.chore];
    if (n.stage > b.stage) celebrate(() => coachFx(b.look, n.look, `監督が「${n.name}」に進化した！`, S.catalog.coach_stages[n.stage - 1].effect));
    else if (b.rebound && !n.rebound) celebrate(() => coachFx(b.look, n.look, 'リバウンドから復活！', '監督の効果がもどったよ'));
    else if (n.level > b.level) reward(coachImg(n.look), `監督 Lv.${n.level}`, `${t.name}で運動したよ！`, true);
    else if (n.gp.requests > b.gp.requests) reward(coachImg(n.look), `GP＋${t.gp + S.catalog.request_gp}`, `おねがい達成！ ${t.name}をやってくれた！`, true);
    else reward(coachImg(n.look), `GP＋${t.gp}`, n.total > b.total ? `${t.name} ／ 運動量＋1` : `${t.name} ／ 今日の運動量は上限`);
    n.badges.forEach((x, i) => { if (x.earned && !b.badges[i].earned) celebrate(() => badgeFx(x)); });
    if (before.xmas?.season && next.xmas?.season && next.xmas.tree.lights > before.xmas.tree.lights) tell('💡 パパの家事で、ツリーのライトが1つふえた！');
    celebrate(() => offerUndo(`${t.name}を記録しました`, () => act('chore_undo', { id: added.id })));
    return true;
  }
  if (action === 'request') { reward(coachImg(next.coach.look), '🙏', next.message); return true; }
  if (action === 'chore_undo') { hideUndo(); tell('取り消したよ'); return true; }
  if (action === 'undo' || action === 'unmeasure' || action === 'unscrimmage') {
    hideUndo();
    tell('取り消したよ');
    return true;
  }
  return false;
}
function reward(img, amount, msg, big = false) {
  const el = $('reward');
  $('rewardImg').src = img;
  $('rewardAmt').textContent = amount;
  $('rewardMsg').textContent = msg;
  el.classList.toggle('levelup', big);
  el.classList.add('on');
  clearTimeout(rewardTimer);
  rewardTimer = setTimeout(() => el.classList.remove('on'), big ? 2200 : 1200);
}
function offerUndo(msg, fn) {
  $('undoMsg').textContent = msg;
  undoAction = fn;
  $('undo').classList.add('on');
  clearTimeout(undoTimer);
  undoTimer = setTimeout(hideUndo, 8000);
}
function hideUndo() { $('undo').classList.remove('on'); undoAction = null; }

/* ================= Home ================= */
function nextGoals(k) {
  const s = S.stats[k], goals = [];
  for (const [key, t] of Object.entries(S.catalog.skills)) {
    const days = s.counts[t.category], step = SKILL_STEPS.find(x => x > days);
    if (step === undefined) continue;
    const prev = SKILL_STEPS[SKILL_STEPS.indexOf(step) - 1] || 0, rank = s.skills[key] + 1;
    goals.push({ name: `${t.name} ${'★'.repeat(rank)}`, skill: t.name, rank, cat: t.category, left: step - days, now: days, need: step, pct: (days - prev) / (step - prev) * 100 });
  }
  return goals.sort((a, b) => a.left - b.left || b.pct - a.pct);
}
function bubbleText(k) {
  const did = S.data.activities.some(a => a.date === today() && a.type === 'practice' && a.buddy === k);
  const g = nextGoals(k)[0];
  const pk = S.growth?.pick, head = did ? '今日も練習したね！ すごい！' : pk && !pk.done ? `今日の おすすめは「${pk.category}」だよ！` : '今日も一緒にがんばろう！';
  if (!g) return [head, 'ぜんぶの技が★★★！ 最強だね！'];
  return [head, `あと${g.left}日${g.cat}を練習すると「${g.skill}」が${g.rank === 1 ? '使えるようになる' : '★' + g.rank + 'になる'}よ`];
}
function recentVideos(n) {
  const last = {};
  for (const a of S.data.activities) if (a.video && (!last[a.video] || a.date > last[a.video])) last[a.video] = a.date;
  const vs = S.data.videos.filter(v => !v.hidden);
  const used = vs.filter(v => last[v.id]).sort((a, b) => last[b.id].localeCompare(last[a.id]));
  const fresh = vs.filter(v => !last[v.id]).reverse();
  return [...used, ...fresh].slice(0, n);
}
function thumbHTML(v) {
  if (v.kind === 'menu') return '📝';
  if (v.kind === 'playlist') return '🎞️';
  return `<img src="${ytThumb(v)}" alt="" loading="lazy" onerror="this.replaceWith('🎬')">`;
}
function recordButtons(v) {
  const w = recordedOn(v.id, 'watch'), p = recordedOn(v.id, 'practice');
  const watch = v.kind === 'menu' ? '<span></span>' : `<button class="${w ? 'done' : 'watch'}" data-rec="watch" data-video="${v.id}" ${w ? 'disabled' : ''}>${w ? '✓ 見た' : '見た！ ＋1'}</button>`;
  // SUN's videos are the team's own game records: watching them counts, "practiced" does not apply.
  if (isTeamVideo(v)) return watch + '<span></span>';
  const prac = `<button class="${p ? 'done' : 'primary'}" data-rec="practice" data-video="${v.id}" ${p ? 'disabled' : ''}>${p ? '✓ 練習した' : '練習した！ ＋5'}</button>`;
  return watch + prac;
}
const isTeamVideo = v => v.category === "SUN's";

/* ================= きろくシート: the one place where practice is recorded ================= */
// Opened from きょう, れんしゅう and チャレンジ. The day is today unless "ちがう日にする" is used;
// it goes back to today when the sheet (or the video player) closes. One record closes the sheet,
// so the reward and the まちがえた button show on the page behind it.
let sheetTab = 'video', sheetOn = false, sheetQuery = '', sheetOtherDay = false;
const SHEET_TABS = [['video', '📺', '動画', '最近見たもの'], ['menu', '📝', 'メニュー', '練習メニュー'], ['free', '🏃', '動画なし', '種類を選ぶ'], ['game', '🏆', '試合の日', '練習試合'], ['measure', '📏', 'チャレンジ', '数をはかった']];
function openSheet(to) {
  if (busy || isMatchPlaying()) return;
  if (to) sheetTab = to;
  sheetQuery = '';
  sheetOtherDay = date !== today();
  modal('何を練習した？', '<div id="sheet" class="sheet"></div>');
  $('dialog').classList.add('wide');
  sheetOn = true;
  drawSheet();
}
function sheetRow(v, kind) {
  const w = recordedOn(v.id, 'watch'), p = recordedOn(v.id, 'practice');
  const watch = kind === 'menu' ? '<span></span>' : `<button class="${w ? 'done' : 'watch'}" data-srec="watch" data-video="${v.id}" ${w ? 'disabled' : ''}>${w ? '✓ 見た' : '見た！ ＋1'}</button>`;
  const prac = isTeamVideo(v) ? '<span></span>' : `<button class="${p ? 'done' : 'primary'}" data-srec="practice" data-video="${v.id}" ${p ? 'disabled' : ''}>${p ? '✓ 練習した' : '練習した！ ＋5'}</button>`;
  return `<div class="qrow"><button class="qthumb" data-play="${v.id}" title="${kind === 'menu' ? 'やり方を見る' : '再生'}">${thumbHTML(v)}</button><div class="t"><b title="${esc(v.title)}">${esc(v.title)}</b><span class="tag">${esc(v.category)}</span></div>${watch}${prac}</div>`;
}
// the found videos / menus under the search box. Typing redraws only this part, so the search box itself
// stays and Japanese input (ｓｙ→シュート) is not cut off in the middle.
function sheetResults() {
  const menu = sheetTab === 'menu', q = sheetQuery.toLowerCase();
  const all = recentVideos(Infinity).filter(v => (v.kind === 'menu') === menu);
  const list = q ? all.filter(v => `${v.title} ${v.memo} ${v.category}`.toLowerCase().includes(q)).slice(0, 12) : all.slice(0, menu ? 30 : 6);
  return `<div class="sheetlist">${list.map(v => sheetRow(v, menu ? 'menu' : 'video')).join('') || `<p class="empty">${q ? '見つからなかったよ' : `まだ ${menu ? 'メニュー' : '動画'}がないよ`}</p>`}</div>
      ${!q && !menu && all.length > list.length ? `<p class="muted small">ほかの動画は探すか、「練習」から開いてね（全部で${all.length}本）</p>` : ''}`;
}
function sheetBody() {
  if (sheetTab === 'video' || sheetTab === 'menu') {
    const menu = sheetTab === 'menu';
    return `<input class="search" id="sheetSearch" placeholder="🔍 ${menu ? 'メニュー' : '動画'}を探す" value="${esc(sheetQuery)}" aria-label="探す">
      <div id="sheetResults">${sheetResults()}</div>`;
  }
  if (sheetTab === 'free') {
    const did = S.data.activities.some(a => a.date === date && a.type === 'practice' && !a.video && a.category === category);
    return `<p class="muted">動画やメニューを見ないで練習したときは、種類を選んでね。</p>
      <div class="chips">${cats.filter(c => c !== "SUN's").map(c => `<button class="chip ${c === category ? 'on' : ''}" data-scat="${esc(c)}">${esc(c)}</button>`).join('')}</div>
      <button class="primary sheetgo" id="sheetFree">${esc(category)}を練習した！ ＋5</button>
      ${did ? `<p class="muted small">${jpDate(date)}はもう${esc(category)}を記録しているよ（何回でも記録できるよ）</p>` : ''}`;
  }
  if (sheetTab === 'game') return scrimBox();
  const C = S.catalog.measures, t = C[mtype], mb = S.catalog.measure_bonus;
  return `<p class="muted">練習のなかで数をはかったら記録しよう。はじめての記録で SP＋${mb.first}、自己ベストを更新したら SP＋${mb.pb}！</p>
    <div class="row"><select id="sheetMType" aria-label="種目">${Object.entries(C).map(([k, c]) => `<option value="${k}" ${k === mtype ? 'selected' : ''}>${esc(c.name)}</option>`).join('')}</select>
      <input id="sheetMValue" type="number" inputmode="numeric" min="0" max="${t.max}" step="1" placeholder="0" aria-label="記録" class="mvalue"><b>${esc(t.unit)}</b>
      <button class="primary" id="sheetMSave">記録する</button></div>
    <p class="muted">📏 ${esc(t.hint)}（0〜${t.max}${esc(t.unit)}）</p>`;
}
const wireSheetRows = () => $('sheet').querySelectorAll('[data-srec]').forEach(b => b.onclick = () => sheetAct('record', { type: b.dataset.srec, video: b.dataset.video }));
function drawSheet() {
  const box = $('sheet');
  if (!box) return;
  const now = today();
  box.innerHTML = `<div class="sheetday">${sheetOtherDay
      ? `📅 <input type="date" id="sheetDate" max="${now}" value="${esc(date)}" aria-label="記録する日"> <span class="muted">${jpDate(date)}の記録</span>${date !== now ? '<button class="small" id="sheetToday">今日にもどす</button>' : ''}`
      : `📅 <b>今日 ${jpDate(now)}</b> <button class="small" id="sheetOther">ちがう日にする</button>`}</div>
    <div class="opts">${SHEET_TABS.map(([k, i, t, s]) => `<button class="opt ${k === sheetTab ? 'on' : ''}" data-stab="${k}"><i>${i}</i>${t}<small>${s}</small></button>`).join('')}</div>
    <div class="sheetbody">${sheetBody()}</div>`;
  box.querySelectorAll('[data-stab]').forEach(b => b.onclick = () => { sheetTab = b.dataset.stab; sheetQuery = ''; drawSheet(); });
  if ($('sheetOther')) $('sheetOther').onclick = () => { sheetOtherDay = true; drawSheet(); $('sheetDate').focus(); };
  if ($('sheetToday')) $('sheetToday').onclick = () => { date = today(); sheetOtherDay = false; drawSheet(); };
  if ($('sheetDate')) $('sheetDate').onchange = e => { date = e.target.value && e.target.value <= now ? e.target.value : now; drawSheet(); };
  if ($('sheetSearch')) $('sheetSearch').oninput = e => { sheetQuery = e.target.value; $('sheetResults').innerHTML = sheetResults(); wireSheetRows(); };
  wireSheetRows();
  box.querySelectorAll('[data-scat]').forEach(b => b.onclick = () => { category = b.dataset.scat; drawSheet(); });
  if ($('sheetFree')) $('sheetFree').onclick = () => sheetAct('record', { type: 'practice', video: null, category });
  if ($('scrimBtn')) $('scrimBtn').onclick = () => sheetAct('scrimmage', {});
  if ($('sheetMType')) $('sheetMType').onchange = e => { mtype = e.target.value; drawSheet(); };
  if ($('sheetMValue')) {
    const save = () => { const v = $('sheetMValue').value.trim(); if (!/^\d+$/.test(v)) return tell('記録を数字で入れてね'); sheetAct('measure', { type: mtype, value: Number(v) }); };
    $('sheetMSave').onclick = save;
    $('sheetMValue').onkeydown = e => { if (e.key === 'Enter') save(); };
    $('sheetMValue').focus();
  }
}
// Close first (the day goes back to today), then record on the day that was chosen.
function sheetAct(action, p) {
  if (busy) return;
  const day = date;
  closeModal();
  act(action, { ...p, date: day });
}
const watchCount = id => S.data.activities.filter(a => a.video === id && a.type === 'watch').length;
// What was recorded today, newest first, in one short line (the sheet adds records; きろく undoes them).
function todaySummary() {
  const ds = today(), C = S.catalog.measures;
  const items = [
    ...S.data.activities.filter(a => a.date === ds).map(a => { const v = S.data.videos.find(x => x.id === a.video); return `${a.type === 'watch' ? '👀' : '🏀'} ${v ? v.title : a.category + '（動画なし）'}`; }),
    ...(scrimOn(ds) ? ['🏆 試合'] : []),
    ...S.data.measures.filter(r => r.date === ds).map(r => `📏 ${C[r.type].name} ${r.value}${C[r.type].unit}`),
  ].reverse();
  return items.length ? items[0] + (items.length > 1 ? ` ほか${items.length - 1}個` : '') : '';
}
// きょうのミッション: everything a day asks for, one row each. A new daily feature adds a row here, never a card.
// Rows not done yet come first. [done (true / false / null = not a checkbox), icon, title, sub, button html]
function missions() {
  const C = S.catalog, ds = today(), rows = [];
  const practiced = S.data.activities.some(a => a.date === ds && a.type === 'practice') || !!scrimOn(ds);
  const sum = todaySummary();
  rows.push([practiced, '🏀', '練習を1つ記録する', practiced ? sum : sum ? `${sum} ・ 練習したら記録しよう` : '練習したらすぐ記録しよう',
    `<button class="${practiced ? '' : 'primary'}" data-sheet="video">${practiced ? 'もう1つ' : '記録'}</button>`]);
  const p = pickOn(ds);
  if (p) rows.push([p.done, '🎯', `おすすめ：${p.category}`, p.done ? `達成！ SP＋${C.pick_sp}` : `${S.growth.pick?.since == null ? 'まだ一度もやっていないよ' : `${S.growth.pick.since}日ぶり`} ・ やると SP＋${C.pick_sp}${S.xmas?.season ? ' ・ サンタ指令' : ''}`,
    `<button data-pickopen="1">やり方</button>`]);
  const z = S.quiz;
  if (z && z.total) {
    const n = z.answered.length, set = C.quiz.set, refills = Math.floor((z.limit - n) / set);
    const label = !z.next ? 'おしまい' : n === 0 ? '解く' : n % set ? '続き' : `おかわり（あと${refills}）`;
    rows.push([n >= set, '🧠', `ルールクイズ ${Math.min(n, set)}/${set}`, n ? `${z.right}問正解（SP＋${z.right * C.quiz.sp}）` : `正解で SP＋${C.quiz.sp}`,
      `<button class="${n < set && z.next ? 'primary' : ''}" data-quiz="1" ${z.next ? '' : 'disabled'}>${label}</button>`]);
  }
  if (S.growth.challenge.remind) rows.push([false, '📏', '今日はチャレンジの日', `数をはかって記録すると SP＋${C.challenge_week_sp}`, '<button class="primary" data-gochallenge="1">はかる</button>']);
  const ready = XM()?.windows.filter(w => w.state === 'ready').length;
  if (ready) rows.push([false, '🎁', 'クリスマスのまどをあけよう', `あけられるまどが${ready}個あるよ`, '<button class="primary" data-event="1">あける</button>']);
  if (XM()?.gift_ready && XM().santa_seen) rows.push([false, '🎅', 'サンタのプレゼントを選ぼう', '好きなレジェンドの装備が1つもらえるよ（12/31まで）', '<button class="primary" data-xgift="1">選ぶ</button>']);
  for (const r of S.coach.requests.filter(r => r.status === 'open')) {
    const t = C.chores[r.chore];
    rows.push([null, '🙏', `パパにおねがい中：${t.name}`, r.until === ds ? '今日まで' : '明日まで', '<button data-gotab="manager">見る</button>']);
  }
  return rows.sort((a, b) => (a[0] === true) - (b[0] === true));
}
function home() {
  const d = S.data, k = d.active, s = S.stats[k], [say, hint] = bubbleText(k);
  const list = missions(), checks = list.filter(r => r[0] !== null), done = checks.filter(r => r[0]).length;
  $('content').innerHTML = `<div class="homegrid">
    <div class="hero ${k}">
      <div class="switcher">${kinds.map(([b, l]) => `<button class="${b === k ? 'on' : ''}" data-switch="${b}" title="${esc(name(b))}（${l}）" ${isMatchPlaying() ? 'disabled' : ''}><img src="${image(b)}" alt="${l}"></button>`).join('')}</div>
      <div class="bubble">${esc(say)}<span class="muted">${esc(hint)}</span></div>
      <div class="duo">${withHat(`<img class="big-img" src="${image(k)}" alt="${esc(name(k))}">`, k + s.look, 'hb-hero')}${coachMini()}</div>
      <div class="nm">${esc(name(k))}<small>${label(k)} ・ 練習 ${s.days}日</small></div>
    </div>
    <section class="card missions">
      <h2>✅ 今日のミッション <small>${done === checks.length ? '🎉 全部できた！' : `${done} / ${checks.length} できた`}</small></h2>
      <div class="mlist">${list.map(([ok, i, t, sub, btn]) => `<div class="mrow ${ok ? 'ok' : ''}"><span class="mbox ${ok === null ? 'info' : ''}">${ok ? '✓' : ok === null ? i : ''}</span>
        <div class="mt"><b>${ok === null ? '' : i + ' '}${esc(t)}</b><small>${esc(sub)}</small></div>${btn}</div>`).join('')}</div>
      <button class="primary bigrec" data-sheet="video">🏀 練習を記録する</button>
    </section>
  </div>
  <div class="homebands ${XM() ? '' : 'one'}">${weekBand()}${xmasBand()}</div>`;
  $('coachMini').onclick = () => goTab('manager');
}
// イベント: the season's own screen: its own menu item (only in season) and the band on ホーム.
function eventScreen() {
  if (!XM()) { tab = 'home'; return render(); }
  $('content').innerHTML = `<div class="eventhead"><h1>🎄 クリスマス</h1><button data-gotab="home">ホームへ</button></div>${xmasHome()}`;
}
// The おすすめ練習 card, opened from its mission row (it lists the menus to do and records them).
function pickModal() {
  modal('今日のおすすめ練習', `<div class="pickmodal">${pickCard()}</div>`);
  $('dialog').classList.add('wide');
}
// 練習試合: on a game day there is no time to practice, so one press gives SP (no XP). Once a day.
const scrimOn = ds => (S.data.scrimmages || []).find(r => r.date === ds);
function scrimBox() {
  const done = scrimOn(date), sp = S.catalog.scrimmage_sp;
  return `<div class="scrim"><div><b>🏆 練習試合の日</b><small>練習する時間がなかった日も、練習試合をがんばったら SP＋${sp}${S.xmas?.season ? '。12月はクリスマスのまどもあくよ' : ''}</small></div>
    <button class="${done ? 'done' : 'primary'}" id="scrimBtn" ${done ? 'disabled' : ''}>${done ? '✓ 記録したよ' : `練習試合をがんばった！ ＋${sp}`}</button></div>`;
}
function scrimRow(r) {
  return `<div class="entry row between"><div><b>${jpDate(r.date)} · 🏆 練習試合</b><p class="muted">SP＋${S.catalog.scrimmage_sp}</p></div><button class="danger" data-unscrim="${r.id}">取り消す</button></div>`;
}
function coachMini() {
  const c = S.coach, q = S.catalog.coach_quota;
  const ask = c.requests.find(r => r.status === 'open');
  const say = c.rebound ? 'パパ、うんどうして…' : ask ? `🙏 ${S.catalog.chores[ask.chore].name}まだ？` : c.this_week >= q ? `今週達成！${c.streak.current > 1 ? ` ${c.streak.current}週れんぞく` : ''}` : `今週 ${c.this_week}/${q}`;
  return `<button class="coachmini ${c.rebound ? 'warn' : ''}" id="coachMini" title="監督（パパ）"><span class="say">${esc(say)}</span>${withHat(`<img src="${coachImg(c.look)}" alt="監督">`, 'coach' + c.look, 'hb-coach')}<small>監督 Lv.${c.level}</small></button>`;
}
function goalList(k) {
  const s = S.stats[k], out = nextGoals(k).slice(0, 2).map(g =>
    `<div class="g"><b>${esc(g.name)}</b><span class="muted">${esc(g.cat)} ${g.now}/${g.need}日</span><div class="gbar"><div style="width:${g.pct}%"></div></div></div>`);
  if (s.stage < 3) {
    const target = s.stage === 1 ? 5 : 10, from = s.stage === 1 ? 0 : 80, need = (target - 1) * 20;
    out.push(`<div class="g"><b>${s.stage === 1 ? '1回目の進化' : '2回目の進化'}（Lv.${target}）</b><span class="muted">Lv.${s.level}</span><div class="gbar"><div style="width:${Math.min(100, (s.xp - from) / (need - from) * 100)}%"></div></div></div>`);
  }
  return out.join('') || '<p class="muted">ぜんぶ達成！</p>';
}
// weekCard() is in growth.js (the weekly goal).
function radar(v) {
  const keys = Object.keys(S.catalog.stats), L = keys.map(x => S.catalog.stats[x]), V = keys.map(x => v[x]);
  const M = Math.max(60, Math.ceil(Math.max(...V) / 10) * 10), c = 120, R = 80;
  const pt = (i, r) => [c + r * Math.sin(i * Math.PI / 3), c - r * Math.cos(i * Math.PI / 3)].map(n => n.toFixed(1));
  let s = `<svg viewBox="0 0 240 240" role="img" aria-label="能力のグラフ">`;
  for (const f of [1, .66, .33]) s += `<polygon points="${L.map((_, i) => pt(i, R * f).join(',')).join(' ')}" fill="${f === 1 ? '#fbf5ee' : 'none'}" stroke="#eadfce"/>`;
  s += `<polygon points="${V.map((x, i) => pt(i, R * x / M).join(',')).join(' ')}" fill="#f07a3644" stroke="#f07a36" stroke-width="2.5" stroke-linejoin="round"/>`;
  L.forEach((l, i) => { const [x, y] = pt(i, R + 24); s += `<text x="${x}" y="${y - 2}" text-anchor="middle" font-size="11" fill="#7a8496">${l}</text><text x="${x}" y="${+y + 12}" text-anchor="middle" font-size="13" font-weight="900" fill="#2f3b52">${V[i]}</text>`; });
  return s + '</svg>';
}

/* ================= Practice: videos ================= */
function teamMatch(v) {
  const t = v.title.replace(/\s+/g, ' ');
  const dm = t.match(/(\d{4})[.\/-](\d{1,2})[.\/-](\d{1,2})/);
  const rest = dm ? t.slice(dm.index + dm[0].length).trim() : t;
  const score = /(\d+)\s*[-−ー－]+\s*(\d+)/.source;
  let sm = rest.match(new RegExp('vs\\.?\\s*(.+?)\\s*' + score, 'i')), what = '';
  if (sm) what = rest.slice(0, sm.index).replace(/SUN.?s\s*$/i, '').trim();
  else if ((sm = rest.match(new RegExp('^(.*?)\\s*' + score)))) {
    // "練習試合④グローリアス 49-25": the label and the opponent are written together.
    const lm = sm[1].match(/^((?:練習試合|公式戦|交流戦)[①-⑳➀-➉]?)\s*(.+)$/);
    if (lm) { what = lm[1]; sm = [sm[0], lm[2], sm[2], sm[3]]; } else sm = null;
  }
  const sub = sm && rest.match(/[（(]([^)）]*)[)）]\s*$/);
  const key = dm ? `${dm[1]}-${dm[2].padStart(2, '0')}-${dm[3].padStart(2, '0')}` : '';
  return { key, date: dm ? `${dm[1]}.${dm[2]}.${dm[3]}` : '', what, rest, opp: sm && sm[1].trim(), us: sm && +sm[2], them: sm && +sm[3], sub: sub ? sub[1] : '' };
}
function practice() {
  if (practiceTab === 'challenge') {
    challenge();
    const seg = document.querySelector('#content .seg');
    if (seg) seg.insertAdjacentHTML('afterend', xmasWishStrip());
    return;
  }
  const counts = c => S.data.videos.filter(v => !v.hidden && v.category === c).length;
  if (filter === '非表示') filter = 'すべて';   // the hidden list is in おうちの人 now
  $('content').innerHTML = practiceTabs() + `
  <div class="tools">
    <input class="search" id="search" placeholder="🔍 動画をさがす" value="${esc(query)}">
    <span class="sortbox muted">並び順
      <select id="sortKey">${Object.entries(SORTS).map(([k, s]) => `<option value="${k}" ${k === videoSort().key ? 'selected' : ''}>${s.label}</option>`).join('')}</select>
      <button id="sortDir" title="昇順・降順を切り替え">${sortDirLabel()}</button></span>
    <button id="addVideoKid" style="margin-left:auto">＋ 動画・練習メニューを追加</button>
    <button class="primary" data-sheet="video">🏀 練習を記録する</button>
  </div>
  <div class="chips" style="margin:-6px 0 18px">${['すべて', ...cats].map(c => `<button class="chip ${c === filter ? 'on' : ''}" data-filter="${esc(c)}">${esc(c)}<em>${c === 'すべて' ? S.data.videos.filter(v => !v.hidden).length : counts(c)}</em></button>`).join('')}</div>
  <div id="vlist"></div>`;
  $('search').oninput = e => { query = e.target.value; videoList(); };
  $('addVideoKid').onclick = () => edit();   // children may add videos; editing / hiding stays in おうちの人
  $('sortKey').onchange = e => saveSort({ key: e.target.value, dir: SORTS[e.target.value].dir });
  $('sortDir').onclick = () => { const s = videoSort(); saveSort({ key: s.key, dir: s.dir === 'asc' ? 'desc' : 'asc' }); };
  document.querySelectorAll('[data-filter]').forEach(b => b.onclick = () => { filter = b.dataset.filter; practice(); });
  videoList();
}
function videoList() {
  const q = query.toLowerCase();
  const visible = S.data.videos.filter(v => filter === '非表示' ? v.hidden : !v.hidden);
  const list = visible.filter(v => (filter === 'すべて' || filter === '非表示' || v.category === filter) && `${v.title} ${v.memo}`.toLowerCase().includes(q));
  const sorted = sortVideos(list), how = `${SORTS[videoSort().key].label}・${sortDirLabel()}`;
  const team = sorted.filter(isTeamVideo).map(v => ({ v, m: teamMatch(v) }));
  const drills = sorted.filter(v => !isTeamVideo(v));
  const shownTeam = showAllTeam || q ? team : team.slice(0, 9);
  $('vlist').innerHTML = `
  ${drills.length ? `<div class="sec">🏀 練習動画 <small>${drills.length}本 ・ ${how}</small></div><div class="vgrid">${drills.map(videoCard).join('')}</div>` : ''}
  ${team.length ? `<div class="sec">🌞 SUN'sの試合・練習 <small>${team.length}本 ・ ${how}</small></div><div class="plgrid">${shownTeam.map(({ v, m }) => teamCard(v, m)).join('')}</div>${shownTeam.length < team.length ? `<button class="more" id="more">もっと見る（あと${team.length - shownTeam.length}本）</button>` : ''}` : ''}
  ${!drills.length && !team.length ? `<div class="card empty">${S.data.videos.length ? '見つかりませんでした' : '動画や練習メニューを追加しよう！'}</div>` : ''}`;
  if ($('more')) $('more').onclick = () => { showAllTeam = true; videoList(); };
}
// Sort order is saved per category tab in data/minibas.json (settings.video_sort), so it survives restarts and backups.
// "Views" / "practiced" count the 見た / 練習した records made in this app (YouTube's own counts are not available offline).
const SORTS = {
  added: { label: '登録順', dir: 'desc', names: { asc: '古い順', desc: '新しい順' } },
  title: { label: 'タイトル順', dir: 'asc', names: { asc: '昇順（0→9・A→Z・あ→ん）', desc: '降順（ん→あ・Z→A・9→0）' } },
  views: { label: '再生回数順（見た回数）', dir: 'desc', names: { asc: '少ない順', desc: '多い順' } },
  practice: { label: '練習した回数順', dir: 'desc', names: { asc: '少ない順', desc: '多い順' } },
};
function sortMap() {
  const m = S.data.settings.video_sort;
  return m && typeof m.key === 'string' ? { 'すべて': m } : (m || {});   // the first format kept one order for everything
}
function videoSort() {
  const s = sortMap()[filter];
  return s && SORTS[s.key] && ['asc', 'desc'].includes(s.dir) ? s : { key: 'added', dir: 'desc' };
}
const sortDirLabel = () => { const s = videoSort(); return (s.dir === 'asc' ? '▲ ' : '▼ ') + SORTS[s.key].names[s.dir]; };
function saveSort(s) { showAllTeam = false; act('settings', { video_sort: { scope: filter, ...s } }); }
function sortVideos(list) {
  const { key, dir } = videoSort(), order = new Map(S.data.videos.map((v, i) => [v.id, i]));
  const byAdded = (a, b) => order.get(a.id) - order.get(b.id);
  const cmp = key === 'title' ? (a, b) => a.title.localeCompare(b.title, 'ja', { numeric: true, sensitivity: 'base' }) || byAdded(a, b)
    : key === 'views' ? (a, b) => watchCount(a.id) - watchCount(b.id) || byAdded(a, b)
    : key === 'practice' ? (a, b) => practiceDays(a.id) - practiceDays(b.id) || byAdded(a, b)
    : byAdded;
  return [...list].sort((a, b) => dir === 'asc' ? cmp(a, b) : cmp(b, a));
}
function adminButtons(v) {
  return `<div class="acts admin"><button data-edit="${v.id}">編集</button><button data-hide="${v.id}">${v.hidden ? '一覧に戻す' : '一覧から外す'}</button></div>`;
}
const openLabel = v => v.kind === 'playlist' ? '🎞️ YouTubeで見る ↗' : v.kind === 'menu' ? '📝 やり方を見る' : '▶ 見る';
function videoCard(v) {
  const n = practiceDays(v.id), w = watchCount(v.id), badge = v.kind === 'menu' ? '練習メニュー' : v.kind === 'playlist' ? '再生リスト' : v.category;
  const cnt = [n ? `練習 ${n}日` : '', w ? `見た ${w}回` : ''].filter(Boolean).join(' ・ ');
  return `<div class="vcard"><button class="th" data-play="${v.id}" title="${v.kind === 'menu' ? 'メニューを見る' : v.kind === 'playlist' ? 'YouTubeでプレイリストを開く' : '再生'}">${v.kind === 'menu' || v.kind === 'playlist' ? `<span class="menuicon">${v.kind === 'menu' ? '📝' : '🎞️'}</span>` : `<img src="${ytThumb(v)}" alt="" loading="lazy" onerror="this.remove()"><span class="play">▶</span>`}<span class="badge tag">${esc(badge)}</span>${cnt ? `<span class="cnt">${cnt}</span>` : ''}</button>
    <div class="bd"><b title="${esc(v.title)}">${esc(v.title)}</b><div class="acts"><button class="open" data-play="${v.id}">${openLabel(v)}</button></div></div></div>`;
}
function teamCard(v, m) {
  const w = watchCount(v.id);
  const head = `<div class="top"><span>${esc(m.date)} ${esc(m.opp ? m.what : '')}</span><span>${esc(m.sub)}${w ? ` ・ 見た${w}回` : ''}</span></div>`;
  const body = m.opp ? `<div class="sc"><span>SUN's</span><strong class="${m.us > m.them ? 'win' : ''}">${m.us} - ${m.them}</strong><span title="${esc(m.opp)}">${esc(m.opp)}</span></div>` : `<div class="ttl" title="${esc(v.title)}">${esc(m.rest || v.title)}</div>`;
  return `<div class="tmcard">${head}${body}<div class="acts"><button class="open" data-play="${v.id}">${openLabel(v)}</button></div></div>`;
}
function openPlayer(id) {
  const v = S.data.videos.find(x => x.id === id);
  if (!v) return;
  // Playlists open on YouTube itself (the embedded playlist player is hard to use).
  if (v.kind === 'playlist') { window.open(ytHref(v), '_blank', 'noopener,noreferrer'); return; }
  playerId = id;
  sheetOn = false;   // the sheet's thumbnails open the player in the same dialog
  const media = v.kind === 'menu' ? '' : `<div class="vid"><iframe title="${esc(v.title)}" src="${ytEmbed(v)}" referrerpolicy="strict-origin-when-cross-origin" allow="accelerometer; autoplay; encrypted-media; gyroscope; picture-in-picture" allowfullscreen></iframe></div>`;
  modal(v.title, `<div class="player">${media}
    ${v.memo ? `<p class="memo">${esc(v.memo)}</p>` : ''}
    <div class="row section"><span class="tag">${esc(v.category)}</span><span class="muted">${date !== today() ? `<b>${jpDate(date)}の記録</b> ／ ` : ''}練習 ${practiceDays(v.id)}日</span><span style="flex:1"></span>
    <span class="acts" id="playerActs" style="min-width:300px"></span>
    ${v.kind === 'menu' ? '' : `<a href="${ytHref(v)}" target="_blank" rel="noopener noreferrer">YouTubeで開く ↗</a>`}</div></div>`);
  $('dialog').classList.add('wide');
  playerButtons();
}
function playerButtons() {
  const v = S.data.videos.find(x => x.id === playerId);
  if (v && $('playerActs')) $('playerActs').innerHTML = recordButtons(v);
}

/* ================= Buddy ================= */
function buddy() {
  const d = S.data, k = buddyView || d.active, s = S.stats[k], b = d.buddies[k], playing = isMatchPlaying();
  const owner = id => kinds.find(([x]) => Object.values(d.buddies[x].equipment).includes(id))?.[0];
  const pick = `<div class="bpick">${kinds.map(([x, l]) => `<button class="${x === k ? 'on' : ''}" data-view="${x}"><img class="${x}" src="${image(x)}" alt="">${esc(name(x))}<span class="tag ${d.active === x ? '' : 'gray'}">${d.active === x ? '育成中' : d.buddies[x].started ? 'おやすみ中' : 'まだ育てていない'}</span></button>`).join('')}</div>`;
  const pages = {
    look: () => `    <section class="card bprofile wide ${k}"><div class="bpl">
      ${withHat(`<img class="sprite" src="${image(k)}" alt="${esc(name(k))}">`, k + s.look, 'hb-sprite')}
      <div class="looks">${[1, 2, 3].map(n => n <= s.stage ? `<button class="${s.look === n ? 'on' : ''}" data-look="${n}" title="${n}段階目"><img src="assets/${k}${n}.png" alt="${n}段階目"></button>` : `<button class="lock" disabled>Lv.${n === 2 ? 5 : 10}<br>で解放</button>`).join('')}</div>
      ${b.look ? '<button class="chip" data-look="">いつも最新の姿にする</button>' : '<p class="muted" style="margin:2px 0">いつも最新の姿を表示中</p>'}
      </div><div class="bpr">
      <div class="row section"><input class="name" id="buddyName" maxlength="16" placeholder="名前をつけてね" value="${esc(b.name)}" aria-label="名前"><button id="saveName">名前を保存</button></div>
      <div class="row between section"><b class="big">Lv.${s.level}</b><span>${label(k)} ・ 練習 ${s.days}日</span></div>
      <div class="xpbar"><div style="width:${s.xp % 20 * 5}%"></div></div>
      <p class="muted">次のレベルまで ${20 - s.xp % 20} ／ 技は1試合${s.stage}回</p>
      <button class="primary" id="switchBuddy" style="width:100%" ${d.active === k || playing ? 'disabled' : ''}>${d.active === k ? '育成中' : b.started ? 'この子の育成に戻る' : 'この子をLv.1から育てる'}</button>
    </div></section>`,
    gear: () => `      <section class="card"><h2>👟 装備 <small>枠をタップして変更</small></h2>
        ${playing ? '<p class="danger">試合中は変更できません</p>' : ''}
        ${d.game.gear.some(i => S.catalog.gear[i.key].limited) ? `<p class="xset ${s.santa === 5 ? 'on' : ''}">🎅 サンタセット ${s.santa}/5 ${s.santa === 5 ? `― 全能力＋${S.catalog.xmas.set_bonus} はつどう中！` : `：5つぜんぶつけると 全能力＋${S.catalog.xmas.set_bonus}`}</p>` : ''}
        <div class="slots">${Object.entries(S.catalog.slots).map(([slot, l]) => { const cur = d.game.gear.find(i => i.id === b.equipment[slot]), t = cur && S.catalog.gear[cur.key];
          return `<button class="slot ${t ? 'filled' : ''}" data-slot="${slot}" ${playing ? 'disabled' : ''}><span class="slotlabel">${l}</span>${t ? `<img src="assets/${t.image}" alt=""><span>${esc(t.name)}</span><small>${esc(bonusText(t))}</small>` : '<span class="none">＋</span><small>なし</small>'}</button>`; }).join('')}</div>
      </section>
      ${inventoryCard(k)}
      ${fuseCard()}`,
    power: () => `<div class="grid two"><section class="card"><h2>📊 能力 <small>装備こみ。緑の数字は装備の分</small></h2><div class="statwrap">${statgrid(s.values, s.bonus)}<div class="radar">${radar(s.values)}</div></div></section>
      <section class="card"><h2>🎯 次の目標</h2><div class="goal">${goalList(k)}</div></section></div>
      <section class="card section"><h2>✨ 技 <small>同じ種類を3日・7日・15日練習すると★が増える</small></h2>
        <div class="skilllist">${Object.entries(S.catalog.skills).map(([key, t]) => { const r = s.skills[key], n = s.counts[t.category], step = SKILL_STEPS.find(x => x > n);
          return `<div class="skillbox ${r ? '' : 'locked'}"><span class="muted">${esc(t.category)} ${n}日</span><b>${esc(t.name)}</b><span class="stars">${r ? '★'.repeat(r) : ''}</span> <span class="muted">${step ? `あと${step - n}日で${r ? '★' + (r + 1) : '解放'}` : '最高ランク！'}</span></div>`; }).join('')}</div>
      </section>`,
  };
  $('content').innerHTML = buddyTabs() + pick + pages[buddyPage]();
  document.querySelectorAll('[data-view]').forEach(x => x.onclick = () => { buddyView = x.dataset.view; buddy(); });
  document.querySelectorAll('[data-look]').forEach(x => x.onclick = () => act('look', { buddy: k, look: x.dataset.look ? Number(x.dataset.look) : null }));
  document.querySelectorAll('[data-slot]').forEach(x => x.onclick = () => pickGear(k, x.dataset.slot, owner));
  if ($('saveName')) $('saveName').onclick = () => act('rename', { buddy: k, name: $('buddyName').value });
  if ($('switchBuddy')) $('switchBuddy').onclick = () => act('switch', { buddy: k });
  if (buddyPage === 'gear') { wireInventory(k); wireFuse(); }
}
// 合成: fuse_count pieces of the same equipment -> one piece of the next tier. One worn piece may be used (the server
// then puts the new piece on that buddy). The Santa set and the top tier cannot be fused.
function fuseList() {
  const d = S.data, G = S.catalog.gear, n = S.catalog.fuse_count, top = S.catalog.gear_tiers.length;
  const worn = new Set(Object.values(d.buddies).flatMap(b => Object.values(b.equipment)).filter(Boolean)), by = {};
  for (const i of d.game.gear) {
    const t = G[i.key];
    if (t.limited || t.tier >= top) continue;
    const x = by[i.key] || (by[i.key] = { key: i.key, all: 0, free: 0, next: `${t.slot}_${t.tier + 1}` });
    x.all++; if (!worn.has(i.id)) x.free++;
  }
  return Object.values(by).map(x => ({ ...x, ok: x.all >= n && x.free >= n - 1 }))
    .sort((a, b) => b.ok - a.ok || Math.min(b.all, n) - Math.min(a.all, n) || G[b.key].tier - G[a.key].tier);
}
function fuseCard() {
  const list = fuseList(), n = S.catalog.fuse_count, G = S.catalog.gear, playing = isMatchPlaying();
  if (!list.length) return '';
  const ready = list.filter(x => x.ok).length;
  return `<section class="card section"><h2>⚒️ 装備の合成 <small>おなじ装備を${n}こ あつめると、1つ上の装備に！</small></h2>
    ${ready ? `<p class="fuseready">✨ いま ${ready}しゅるい 合成できるよ！</p>` : ''}
    <div class="fuselist">${list.map(x => { const a = G[x.key], b = G[x.next], have = Math.min(x.all, n);
      const note = x.ok ? (x.free < n ? `<small class="muted">装備中の1こも使うよ（${esc(b.name)}に つけかわる）</small>` : '')
        : x.all >= n ? '<small class="danger">装備中のものを外すと 合成できるよ</small>' : `<small class="muted">あと${n - x.all}こ</small>`;
      return `<div class="fuse ${x.ok ? 'ok' : ''}">
        <div class="fusepair"><span class="fusefrom"><img src="assets/${a.image}" alt=""><em>×${n}</em></span><i>➜</i><span class="fuseto"><img src="assets/${b.image}" alt=""></span></div>
        <b>${esc(a.name)} <span class="rarity">${'★'.repeat(a.tier)}</span></b>
        <span class="fusenext">➜ ${esc(b.name)} <span class="rarity">${'★'.repeat(b.tier)}</span></span>
        <div class="gbar"><div style="width:${have / n * 100}%"></div></div>
        <span class="fusecount"><b>${x.all}</b> / ${n}こ</span>
        ${x.ok ? `<button class="primary" data-fuse="${x.key}" ${playing ? 'disabled' : ''}>合成する！</button>` : ''}
        ${note}</div>`; }).join('')}</div>
    <p class="muted">ダブった装備は、SPに交換するか、${n}個集めて合成できるよ。サンタセットと ${'★'.repeat(S.catalog.gear_tiers.length)} の装備は合成できないよ。</p></section>`;
}
function wireFuse() {
  document.querySelectorAll('[data-fuse]').forEach(b => b.onclick = () => {
    const a = S.catalog.gear[b.dataset.fuse], t = S.catalog.gear[`${a.slot}_${a.tier + 1}`];
    if (confirm(`${a.name}を${S.catalog.fuse_count}こ使って、${t.name}を作りますか？ 元には戻せません。`)) act('fuse', { key: b.dataset.fuse });
  });
}
function fuseFx(e) {
  const a = S.catalog.gear[e.from], b = S.catalog.gear[e.key], t = b.tier, n = S.catalog.fuse_count;
  if (!reduceMotion.matches) setTimeout(confetti, 1500);
  const p = fxPlay(`<div class="rays t${t} fuserays"></div>
    <div class="fusefx">
      <div class="fring">${Array.from({ length: n }, (_, i) => `<img src="assets/${a.image}" alt="" style="--a:${i * 360 / n}deg">`).join('')}</div>
      <div class="evoflash"></div>
      <div class="gres t${t}" data-keep>
        <span class="tag">${e.new ? '✨ はじめて手に入れた！' : '合成 せいこう！'}</span>
        <img src="assets/${b.image}" alt="${esc(b.name)}">
        <p class="rarity">${'★'.repeat(t)}</p>
        <h2>${esc(b.name)}</h2>
        <p>${esc(bonusText(b))}</p>
        <p class="muted">${e.buddy ? `${esc(name(e.buddy))}の${esc(S.catalog.slots[b.slot])}が パワーアップ！` : '持ち物に入れたよ'}</p>
        <div class="row" style="justify-content:center"><button class="primary" id="fuseOk">OK</button></div>
      </div>
    </div>`, 0, 'light');
  $('fuseOk').onclick = () => $('fx').done();
  $('fuseOk').focus();
  return p;
}
function pickGear(k, slot, owner) {
  const d = S.data, mine = d.game.gear.filter(i => S.catalog.gear[i.key].slot === slot).sort((a, b) => S.catalog.gear[b.key].tier - S.catalog.gear[a.key].tier);
  modal(`${name(k)}の${S.catalog.slots[slot]}を選ぶ`, `
    <button class="pickitem" data-gear="">🚫 <b>何もつけない</b></button>
    ${mine.map(i => { const t = S.catalog.gear[i.key], o = owner(i.id), other = o && o !== k;
      return `<button class="pickitem ${d.buddies[k].equipment[slot] === i.id ? 'selected' : ''}" data-gear="${i.id}" ${other ? 'disabled' : ''}><img src="assets/${t.image}" alt=""><span><b>${esc(t.name)}</b> <span class="rarity">${'★'.repeat(t.tier)}</span><br><span class="small">${esc(bonusText(t))}</span>${o ? `<br><span class="tag">${esc(name(o))}が装備中</span>` : ''}</span></button>`; }).join('') || '<p class="empty">この部位の装備はまだないよ。ガチャで手に入れよう！</p>'}`);
  document.querySelectorAll('[data-gear]').forEach(b => b.onclick = async () => { if (await act('equip', { buddy: k, slot, id: b.dataset.gear || null })) closeModal(); });
}
// The bulk exchange takes only the duplicates of the top tier (★5): every lower piece is material for fusing, so it is
// kept (a single piece can still be exchanged with its own button).
function duplicateGear() {
  const d = S.data, owner = id => kinds.find(([b]) => Object.values(d.buddies[b].equipment).includes(id))?.[0], extras = [];
  const top = S.catalog.gear_tiers.length;
  for (const key of new Set(d.game.gear.map(i => i.key).filter(key => !S.catalog.gear[key].limited && S.catalog.gear[key].tier === top))) {
    const same = d.game.gear.filter(i => i.key === key), keep = same.find(i => owner(i.id)) || same[0];
    extras.push(...same.filter(i => i !== keep && !owner(i.id)));
  }
  return { extras, sp: extras.reduce((n, i) => n + S.catalog.gear[i.key].tier, 0), owner };
}
// 持ち物: one tile per kind of item. Pressing a tile shows what it does, who wears it, and lets the child put it on the
// buddy being looked at or exchange a free piece for SP (the 20-odd exchange buttons used to sit on every piece).
function inventoryCard(k) {
  const d = S.data, { extras, sp, owner } = duplicateGear(), playing = isMatchPlaying(), G = S.catalog.gear, top = S.catalog.gear_tiers.length;
  const kindsOf = [...new Set(d.game.gear.map(i => i.key))].sort((a, b) => G[b].tier - G[a].tier || G[a].slot.localeCompare(G[b].slot));
  const tiles = kindsOf.map(key => { const t = G[key], same = d.game.gear.filter(i => i.key === key), worn = same.map(i => owner(i.id)).filter(Boolean);
    return `<button class="itile ${worn.length ? 'worn' : ''}" data-item="${key}" title="${esc(t.name)}"><img src="assets/${t.image}" alt="${esc(t.name)}"><span class="rarity">${'★'.repeat(t.tier)}</span>${same.length > 1 ? `<em>×${same.length}</em>` : ''}${worn.length ? `<small>${worn.map(o => esc(name(o))).join('・')}</small>` : ''}</button>`; }).join('');
  const tools = Object.entries(S.catalog.tools).map(([key, t]) => `<button class="itile tool" data-tool-info="${key}" title="${esc(t.name)}"><img src="assets/${t.image}" alt="${esc(t.name)}"><span class="rarity">道具</span><em>×${d.game.tools[key]}</em></button>`).join('');
  return `<section class="card section"><div class="row between"><h2>🎒 持ち物 <small>装備${d.game.gear.length}個 ・ アイテムを押すとくわしく見られるよ</small></h2>
    <button id="exchangeDup" ${playing || !extras.length ? 'disabled' : ''}>${extras.length ? `${'★'.repeat(top)}のダブり${extras.length}個をSPに交換（＋${sp}）` : `${'★'.repeat(top)}のダブりはありません`}</button></div>
    <div class="inv">${tiles}${tools}</div>
    ${d.game.gear.length ? '' : '<p class="empty">ガチャで装備を手に入れよう！</p>'}
    <p class="muted small">装備は★1つにつきSP1に交換できるよ（装備中のものは交換できない）。${'★'.repeat(top - 1)}までは合成の材料になるので、まとめて交換では残すよ。</p></section>`;
}
function itemModal(key, k) {
  const d = S.data, t = S.catalog.gear[key], { owner } = duplicateGear(), playing = isMatchPlaying();
  const same = d.game.gear.filter(i => i.key === key), mine = same.find(i => owner(i.id) === k), free = same.filter(i => !owner(i.id));
  const n = S.catalog.fuse_count, fusable = !t.limited && t.tier < S.catalog.gear_tiers.length;
  modal(t.name, `<div class="itemdetail"><img src="assets/${t.image}" alt=""><div>
      <p class="rarity big">${'★'.repeat(t.tier)}</p><p><b>${esc(S.catalog.slots[t.slot])}</b> ／ ${esc(bonusText(t))}</p>
      <p class="muted">持っている数 <b>${same.length}</b>個${fusable ? ` ／ ${n}個で合成できるよ` : ''}${t.limited ? ' ／ 🎄 クリスマス限定' : ''}</p>
      ${same.map(i => owner(i.id)).filter(Boolean).map(o => `<span class="tag">${esc(name(o))}が装備中</span>`).join(' ')}</div></div>
    <div class="row section">
      ${mine ? `<span class="tag">✓ ${esc(name(k))}が装備中</span>` : `<button class="primary" id="itemWear" ${playing || !free.length ? 'disabled' : ''}>${esc(name(k))}につける</button>`}
      ${!t.limited && free.length ? `<button id="itemSell" ${playing ? 'disabled' : ''}>1個をSP＋${t.tier}に交換</button>` : ''}
    </div>${!free.length && !mine ? '<p class="muted small">全部ほかの子が装備中だよ</p>' : ''}`);
  if ($('itemWear')) $('itemWear').onclick = async () => { if (await act('equip', { buddy: k, slot: t.slot, id: free[0].id })) closeModal(); };
  if ($('itemSell')) $('itemSell').onclick = async () => { if (await exchangeOne(free[0].id)) closeModal(); };
}
function exchangeOne(id) {
  const key = S.data.game.gear.find(i => i.id === id).key, t = S.catalog.gear[key];
  // warn when this kind is close to fusing (3 or more of the 5 collected)
  const n = S.catalog.fuse_count, have = S.data.game.gear.filter(i => i.key === key).length;
  const near = t.tier < S.catalog.gear_tiers.length && have >= n - 2
    ? (have >= n ? `${t.name}は いま${have}個。合成できるよ！\n` : `${t.name}は あと${n - have}個で合成できるよ。\n`) : '';
  return confirm(`${near}${t.name}をSP${t.tier}に交換しますか？ 元には戻せません。`) ? act('exchange', { ids: [id] }) : false;
}
function wireInventory(k) {
  const { extras, sp } = duplicateGear();
  $('exchangeDup').onclick = () => { if (confirm(`${'★'.repeat(S.catalog.gear_tiers.length)}のダブり${extras.length}個をSP${sp}に交換しますか？ 元には戻せません。`)) act('exchange', { ids: extras.map(i => i.id) }); };
  document.querySelectorAll('[data-item]').forEach(b => b.onclick = () => itemModal(b.dataset.item, k));
  document.querySelectorAll('[data-tool-info]').forEach(b => b.onclick = () => { const t = S.catalog.tools[b.dataset.toolInfo];
    modal(t.name, `<div class="itemdetail"><img src="assets/${t.image}" alt=""><div><p><b>試合で使う道具</b> ／ ${S.data.game.tools[b.dataset.toolInfo]}個</p><p>${esc(t.description)}</p></div></div>`); });
}

/* ================= Play ================= */
function play() { if (playTab === 'quiz') { $('content').innerHTML = playTabs() + quizCard(); return; } if (playTab === 'duel' && S.duel) return duelMenu(); return playTab === 'run' ? drMenu() : playTab === 'shoot' ? runMenu() : playTab === 'battle' ? btMenu() : matchscreen(); }
function gacha() {
  const g = S.data.game, e = S.economy, cost = S.catalog.gacha_cost, multi = S.catalog.multi_count;
  const picks = [['random', 'おまかせ（装備・道具すべて）'], ...Object.entries(S.catalog.slots), ['tool', '道具']];
  $('content').innerHTML = `${buddyTabs()}
  <div class="grid two">
    <section class="gachabox">
      <span class="capsule">🎁</span><h2 style="justify-content:center">わくわくアイテムガチャ</h2>
      <p>練習でためたSPで、装備や道具を手に入れよう！</p>
      <p class="big">💎 SP ${e.available}</p>
      <p class="muted">あと ${Math.floor(e.available / cost)} 回まわせるよ</p>
      <label class="row" style="justify-content:center">出す種類 <select id="pick">${picks.map(([k, l]) => `<option value="${k}" ${k === pick ? 'selected' : ''}>${esc(l)}</option>`).join('')}</select></label>
      <div class="row" style="justify-content:center">
        <button class="primary drawbtn" id="draw" ${e.available < cost ? 'disabled' : ''}>ガチャを回す（SP${cost}）</button>
        <button class="primary drawbtn multi" id="draw10" ${e.available < cost * multi ? 'disabled' : ''}>${multi}連ガチャ（SP${cost * multi}）<small>${'★'.repeat(S.catalog.multi_min_tier)}以上1個確定！</small></button>
      </div>
      ${e.available < cost ? `<p class="muted">あと SP${cost - e.available} で回せるよ。練習して集めよう！</p>` : ''}
      ${e.debt ? `<p class="danger">実績取り消し分の精算待ち：${e.debt}SP</p>` : ''}
      <p><button id="catalog">出るアイテム・確率</button></p>
      <p class="muted">経験値1＝SP1。1回につき必ず1個。課金はありません。</p>
    </section>
    <section class="card"><h2>ガチャの履歴 <small>${g.draws + (g.choice_draws || 0)}回</small></h2>
      <div class="history">${g.gacha_log.map(l => { const i = itemData(l.key); return `<div class="entry row"><img class="itemimg" src="assets/${i.image}" alt=""><div><b>${esc(i.name)}</b><p class="muted">${l.date} ／ ${i.tier ? '★'.repeat(i.tier) : '道具'}</p></div></div>`; }).join('') || '<p class="empty">最初のガチャを回してみよう！</p>'}</div>
      ${g.legacy_board_log.length ? '<button id="legacyHistory">旧すごろくの獲得履歴</button>' : ''}
    </section>
  </div>`;
  $('pick').onchange = ev => pick = ev.target.value;
  $('draw').onclick = () => act('gacha', { pick });
  $('draw10').onclick = () => act('gacha', { pick, count: multi });
  $('catalog').onclick = catalog;
  if ($('legacyHistory')) $('legacyHistory').onclick = () => modal('旧すごろくの履歴', g.legacy_board_log.map(l => `<p>${esc(l.date)} ／ ${esc(l.reward)}</p>`).join(''));
}

/* ================= まとめて追加: paste "title line + URL line" pairs (e.g. a LINE message with match videos) ================= */
// a YouTube URL → ['playlist' | 'video', id], or null. Only for the preview; the server checks the URL again.
function ytKind(url) {
  try {
    const u = new URL(url), list = u.searchParams.get('list'), host = u.hostname.replace(/^www\.|^m\./, '');
    if (!/(^|\.)youtube\.com$|^youtu\.be$/.test(host)) return null;
    if (u.pathname.startsWith('/playlist')) return list ? ['playlist', list] : null;
    const v = u.searchParams.get('v') || (host === 'youtu.be' ? u.pathname.slice(1) : (u.pathname.match(/^\/(?:shorts|embed|live)\/([\w-]{11})/) || [])[1]);
    if (v && /^[\w-]{11}$/.test(v)) return ['video', v];
    return list ? ['playlist', list] : null;
  } catch (e) { return null; }
}
// Each URL takes the text in front of it on the same line, or else the nearest line above it that is not a URL.
function parseBulk(text) {
  const out = []; let title = '';
  for (const raw of text.split(/\r?\n/)) {
    const line = raw.trim(); if (!line) continue;
    const m = line.match(/https?:\/\/\S+/);
    if (!m) { title = line; continue; }
    const before = line.slice(0, m.index).trim();
    const t = (before || title).replace(/^[▶️►▶・\-*•\s]+/u, '').replace(/[\s　]+/g, ' ').trim();
    out.push({ title: t.slice(0, 120), url: m[0] }); title = '';
  }
  return out;
}
function bulkAdd() {
  modal('📋 まとめて追加', `<p class="muted">LINEなどの「題名の行」と「YouTubeのURLの行」をそのまま貼りつけてね。URLの前の行（または同じ行のURLの前）が題名になるよ。</p>
    <textarea id="bulkText" rows="8" placeholder="▶️2026.11.22 練習試合① SUN's vs 日の出 44-28&#10;https://youtube.com/playlist?list=…" style="width:100%"></textarea>
    <div id="bulkPreview"></div>`);
  const draw = () => {
    const items = parseBulk($('bulkText').value);
    const known = new Set(S.data.videos.map(v => (v.kind || 'video') + ':' + v.youtube));
    const rows = items.map((it, i) => { const k = ytKind(it.url), dup = k && known.has(k[0] + ':' + k[1]);
      it.can = !!k && !dup;
      return `<div class="bulkrow ${it.can ? '' : 'off'}"><span class="tag ${k ? '' : 'gray'}">${!k ? 'URLエラー' : dup ? '登録済み' : k[0] === 'playlist' ? '再生リスト' : '動画'}</span>
        <input data-bulkt="${i}" value="${esc(it.title)}" maxlength="120" placeholder="題名" aria-label="題名" ${k && !dup ? '' : 'disabled'}></div>`; }).join('');
    const ready = () => items.filter(it => it.can && it.title.trim()), n = ready().length;
    const cat = $('bulkCat')?.value || (items.some(it => /SUN.?s/i.test(it.title)) ? "SUN's" : S.data.settings.video_category || 'ドリブル');
    $('bulkPreview').innerHTML = items.length ? `<div class="bulklist">${rows}</div>
      <div class="row section"><label>カテゴリー <select id="bulkCat">${cats.map(c => `<option ${c === cat ? 'selected' : ''}>${esc(c)}</option>`).join('')}</select></label>
      <button class="primary" id="bulkGo" ${n ? '' : 'disabled'} style="margin-left:auto">${n}本を追加</button></div>` : '';
    document.querySelectorAll('[data-bulkt]').forEach(inp => inp.oninput = () => { items[inp.dataset.bulkt].title = inp.value; const k = ready().length; $('bulkGo').textContent = `${k}本を追加`; $('bulkGo').disabled = !k; });
    if ($('bulkGo')) $('bulkGo').onclick = async () => {
      if (await act('videos', { items: ready().map(({ title, url }) => ({ title, url })), category: $('bulkCat').value })) closeModal();
    };
  };
  $('bulkText').oninput = draw;
  $('bulkText').focus();
}

/* ================= Record ================= */
function record() {
  const d = S.data;
  if (recordTab === 'activities') recordTab = 'calendar';
  if (recordTab === 'xmas' && !S.xmas?.years?.length) recordTab = 'calendar';
  if (recordTab === 'xmas') { $('content').innerHTML = recordTabs() + xmasArchive(); return; }
  if (recordTab === 'growth') { $('content').innerHTML = recordTabs() + weekCard() + '<div class="section"></div>' + growthArchive(); return; }
  if (recordTab === 'best') { $('content').innerHTML = recordTabs() + bestCard(); return; }
  if (recordTab === 'calendar') {
    $('content').innerHTML = recordTabs() + calendarCard().replace('class="card section"', 'class="card"')
      + `<div class="row section"><button id="allRecords">📝 全部の記録を見る（取り消しもここ）</button><span class="muted small">日にちを押すと、その日の記録が出るよ</span></div>`;
    wireCalendar();
    $('allRecords').onclick = allRecordsModal;
    return;
  }
  // しあい: the real 練習試合 days and the game's matches, side by side
  const sc = [...(d.scrimmages || [])].sort((a, b) => b.date.localeCompare(a.date));
  $('content').innerHTML = recordTabs() + `<div class="grid two">
    <section class="card"><h2>🏆 練習試合 <small>${sc.length}回</small></h2>
      <div class="history" style="max-height:none">${sc.map(scrimRow).join('') || '<p class="empty">練習試合の日は、記録シートの「試合の日」からつけよう</p>'}</div></section>
    <section class="card"><h2>🎮 ゲームの試合 <small>${d.matches.length}試合 ／ ${d.matches.filter(m => m.score[0] > m.score[1]).length}勝</small></h2>
      <div class="history" style="max-height:none">${d.matches.map(m => `<details class="entry"><summary>${m.date} 対 ${esc(m.enemy)} <b>${m.score.join('－')}</b> ${m.score[0] > m.score[1] ? '<span class="tag">勝ち</span>' : ''}</summary>${m.logs.map(l => `<p class="small">${esc(l)}</p>`).join('')}</details>`).join('') || '<p class="empty">「ゲーム」で初めての試合に挑戦しよう！</p>'}</div></section></div>`;
  wireUndo();
}
// every practice / watch record and 練習試合, newest day first (a day's 練習試合 above its practices)
function allRecordsModal() {
  const d = S.data, list = [...d.activities.map(a => [a.date, 0, activityRow(a)]), ...(d.scrimmages || []).map(r => [r.date, 1, scrimRow(r)])].sort((a, b) => b[0].localeCompare(a[0]) || b[1] - a[1]);
  modal(`📝 全部の記録（${list.length}件）`, `<p class="muted small">取り消すと経験値・SP・能力・技を計算し直すよ。使ったSPより減った分は、次にもらうSPから引くよ。</p>
    <div class="history" style="max-height:60vh">${list.map(x => x[2]).join('') || '<p class="empty">最初の一歩を記録しよう！</p>'}</div>`);
  wireUndo();
}
// ベスト: each challenge's personal best, when it was made and how far it has grown since the first day
function bestCard() {
  const C = S.catalog.measures;
  const rows = Object.entries(C).map(([k, c]) => { const rs = S.data.measures.filter(r => r.type === k);
    if (!rs.length) return `<div class="bestrow none"><b>${esc(c.name)}</b><span class="muted">まだ記録がないよ</span><span></span><button data-bestgo="${k}">はかる</button></div>`;
    const best = Math.max(...rs.map(r => r.value)), day = rs.filter(r => r.value === best).map(r => r.date).sort()[0], days = dailyBest(k), grow = days.length > 1 ? best - days[0].value : 0;
    return `<div class="bestrow"><b>${esc(c.name)}</b><span class="bestv">👑 ${best}<small>${esc(c.unit)}</small></span><span class="muted small">${jpDate(day)} ／ ${rs.length}回はかった${grow > 0 ? ` ／ 最初より <b class="up">＋${grow}</b>` : ''}</span><button data-bestgo="${k}">はかる</button></div>`; }).join('');
  setTimeout(() => document.querySelectorAll('[data-bestgo]').forEach(b => b.onclick = () => { mtype = b.dataset.bestgo; openSheet('measure'); }));
  return `<section class="card"><div class="row between"><h2>👑 チャレンジの自己ベスト</h2><button data-gotab="practice" data-psub="challenge">📈 グラフを見る</button></div><div class="bestlist">${rows}</div></section>`;
}
function activityRow(a) {
  const v = S.data.videos.find(x => x.id === a.video);
  return `<div class="entry row between"><div><b>${jpDate(a.date)} · ${a.type === 'watch' ? '👀 見た' : '🏀 練習した'} · ${esc(a.category)}</b><p class="muted">${esc(name(a.buddy))} ／ ${esc(v?.title || '動画なしの練習')}</p></div><button class="danger" data-undo="${a.id}">取り消す</button></div>`;
}
function wireUndo() {
  document.querySelectorAll('[data-undo]').forEach(b => b.onclick = async () => { if (confirm('この記録を取り消しますか？')) { await act('undo', { id: b.dataset.undo }); if ($('dialog').open && b.closest('dialog')) closeModal(); } });
  document.querySelectorAll('[data-unscrim]').forEach(b => b.onclick = async () => { if (confirm('この練習試合の記録を取り消しますか？')) { await act('unscrimmage', { id: b.dataset.unscrim }); if ($('dialog').open && b.closest('dialog')) closeModal(); } });
}
// Calendar day detail (overrides nothing in legacy.js: the original was removed there).
function dayDetail(ds) {
  const acts = S.data.activities.filter(a => a.date === ds), ms = S.data.measures.filter(r => r.date === ds), C = S.catalog.measures, F = S.measures.flags;
  const g = scrimOn(ds);
  modal(`${jpDate(ds)}のがんばり`, `${g ? scrimRow(g) : ''}${acts.map(activityRow).join('')}${ms.map(r => `<p class="entry">📏 ${esc(C[r.type].name)} <b>${r.value}${esc(C[r.type].unit)}</b> ${F[r.id] === 'pb' ? '👑 自己ベスト更新' : F[r.id] === 'first' ? '⭐ はじめての記録' : ''}</p>`).join('')}`);
  wireUndo();
}

/* ================= Manager (coach = Papa's house chores) ================= */
// Everyone can see the coach; only Mama (password) can record chores. The server keeps the lock (5 minutes).
const coachImg = look => `assets/coach${look}.png`;
let managerTimer = null;
function battleQuota() {
  const b = S.coach.battles;
  return `<p class="quota ${b.left ? '' : 'empty'}">⚔️ 今日の対戦 <b>あと${b.left}回</b> <span class="muted">（1日${b.limit}回まで。始めた時点で1回。監督がスーパーコーチなら5回）</span></p>`;
}
function manager() {
  const c = S.coach, C = S.catalog, st = C.coach_stages, q = C.coach_quota;
  const from = st[c.stage - 1].need, pct = c.next == null ? 100 : (c.total - from) / (c.next - from) * 100;
  const open = c.requests.filter(r => r.status === 'open'), asked = new Set(open.map(r => r.chore));
  const askLeft = C.requests_per_day - c.requests_today;
  const reqRows = [...c.requests].reverse().slice(0, 8).map(r => { const t = C.chores[r.chore];
    return `<div class="entry row between"><div><b>${t.icon} ${esc(t.name)}</b> <span class="muted">${jpDate(r.date)}</span></div>${r.status === 'done' ? `<span class="tag">✅ やってくれた！ GP＋${C.request_gp}</span>` : r.status === 'expired' ? '<span class="tag gray">期限切れ</span>' : `<span class="row"><span class="tag gp">${r.until === today() ? '今日まで' : '明日まで'}</span><button class="small" data-reqcancel="${r.id}">取り消す</button></span>`}</div>`; }).join('');
  const s = c.streak;
  const badges = C.badges.map((b, i) => `<div class="badge ${c.badges[i].earned ? 'got' : ''}"><span>${c.badges[i].earned ? b.icon : '🔒'}</span><b>${esc(b.name)}</b><small>${b.weeks}週れんぞく ／ GP＋${b.gp}</small></div>`).join('');
  const next = C.badges.find((b, i) => !c.badges[i].earned);
  const effects = st.map((s, i) => {
    const n = i + 1, state = n === 1 || n <= c.power ? 'on' : n <= c.stage ? 'sleep' : 'lock';
    return `<li class="${state}"><span>${state === 'on' ? '✅' : state === 'sleep' ? '💤' : '🔒'}</span><div><b>${esc(s.name)}</b> <small class="muted">運動量${s.need}〜</small><br><small>${esc(s.effect)}${state === 'sleep' ? '（リバウンド中はお休み）' : ''}</small></div></li>`;
  }).join('');
  $('content').innerHTML = `
  <div class="grid two">
    <section class="card coachcard ${c.rebound ? 'warn' : ''}">
      ${withHat(`<img class="coachbig" src="${coachImg(c.look)}" alt="監督">`, 'coach' + c.look, 'hb-coachbig')}
      <div class="coachinfo">
        <h2>🐻 ${esc(c.rebound ? st[c.look - 1].name : c.name)} <small>Lv.${c.level}</small></h2>
        ${c.rebound ? `<p class="danger">リバウンド中！ 先週の運動量が ${c.last_week}/${q} だったので、監督の効果はお休み。今週 ${q} になったら元にもどるよ。</p>` : ''}
        <div class="meter"><span>今週の運動量</span><b>${c.this_week}/${q}</b><div class="gbar"><div style="width:${Math.min(100, c.this_week / q * 100)}%"></div></div></div>
        <div class="meter"><span>今日の運動量</span><b>${c.today}/${C.coach_cap}</b><span class="muted">家事 ${c.today_chores}回</span></div>
        <div class="meter"><span>${c.next == null ? '最高の姿！' : '次の進化まで'}</span><b>${c.next == null ? '' : `あと${c.next - c.total}`}</b><div class="gbar"><div style="width:${pct}%"></div></div></div>
        <p class="muted">累計の運動量 ${c.total} ／ 運動量${C.coach_per_level}ごとにレベルアップ。毎週 ${q} 以上うんどうしないとリバウンドします。</p>
      </div>
    </section>
    <section class="card"><h2>🎖️ 監督の効果</h2><ul class="effects">${effects}</ul>
      <p class="gpline">🪙 GP <b>${c.gp.available}</b> <span class="muted">家事 ${c.gp.chores} ／ おねがい ${c.gp.requests} ／ バッジ ${c.gp.badges} ／ 対戦の勝利 ${c.gp.wins}${c.gp.spent ? ` ／ 使った ${c.gp.spent}` : ''}。ミニゲーム1回 ${C.run_cost}GP（準備中）</span></p></section>
  </div>
  <div class="grid two section">
    <section class="card"><h2>🙏 パパにおねがい <small>だれでも押せるよ</small></h2>
      <p class="muted">やってほしい家事を押してね。パパが今日か明日やってくれたら GP＋${C.request_gp}！ ${askLeft > 0 ? `今日はあと${askLeft}回おねがいできるよ。` : '今日のおねがいはおしまい。'}</p>
      <div class="askgrid">${Object.entries(C.chores).map(([k, t]) => `<button class="askbtn ${asked.has(k) ? 'asked' : ''}" data-ask="${k}" ${asked.has(k) || askLeft <= 0 ? 'disabled' : ''}><i>${t.icon}</i>${esc(t.name)}${asked.has(k) ? '<small>おねがい中</small>' : ''}</button>`).join('')}</div>
      <div class="history" style="max-height:none;margin-top:10px">${reqRows || '<p class="empty">まだおねがいしていないよ</p>'}</div>
    </section>
    <section class="card"><h2>🏅 れんぞく達成バッジ <small>1週間の運動量${q}以上がつづくと</small></h2>
      <p class="streak">いま <b>${s.current}</b>週れんぞく <span class="muted">／ さいこう記録 ${s.best}週${next ? ` ／ 次の「${esc(next.name)}」まで あと${Math.max(0, next.weeks - s.best)}週` : ''}</span></p>
      <div class="weekdots" title="最近の週（左が古い）">${s.weeks.map((ok, i) => `<span class="${ok ? 'ok' : i === s.weeks.length - 1 ? 'now' : ''}">${ok ? '✔' : i === s.weeks.length - 1 ? '…' : ''}</span>`).join('')}</div>
      <div class="badges">${badges}</div>
      <p class="muted">バッジは一度とったら消えません。とったときにGPももらえます。</p>
    </section>
  </div>`;
  document.querySelectorAll('[data-ask]').forEach(b => b.onclick = () => act('request', { chore: b.dataset.ask }));
  document.querySelectorAll('[data-reqcancel]').forEach(b => b.onclick = () => { if (confirm('このおねがいを取り消しますか？')) act('request_cancel', { id: b.dataset.reqcancel }); });
}
function badgeFx(b) {
  if (!reduceMotion.matches) confetti();
  return fxPlay(`<div class="rays t3"></div>
    <div class="gres t3"><span class="tag">${b.weeks}週れんぞく達成！</span>
      <p class="badgebig">${b.icon}</p><h2>${esc(b.name)}をゲット！</h2>
      <p>パパが${b.weeks}週つづけてがんばったよ ／ GP＋${b.gp}</p></div>`, 4200, 'light');
}
function coachFx(from, to, title, sub) {
  if (!reduceMotion.matches) setTimeout(confetti, 1500);
  return fxPlay(`<div class="rays"></div>
    <div class="evo">
      <img class="old" src="${coachImg(from)}" alt="">
      <img class="new" src="${coachImg(to)}" alt="監督">
      <div class="evoflash"></div>
      <p class="evotext">${esc(title)}</p>
      <p class="evosub">${esc(sub)}</p>
    </div>`, 5200, 'light');
}

/* ================= Settings ================= */
function settings() {
  const e = S.economy;
  $('content').innerHTML = `
  <div class="grid two">
    <section class="card"><h2>💾 データ</h2>
      <p class="muted">記録はこのPCの data/minibas.json に自動で保存されます。PCの故障に備えて、時々USBメモリなどにもバックアップしてください。</p>
      <div class="row section"><button class="primary" id="backup">バックアップを保存</button><button id="restore">バックアップから復元</button></div>
      <p class="muted">復元すると、今の記録はすべて置き換わります。先にバックアップを保存してください。</p>
      <input type="file" id="file" accept=".json" hidden>
    </section>
    <section class="card"><h2>🎬 演出</h2>
      <label class="row"><input id="cutinSetting" type="checkbox" ${S.data.settings.cutin ? 'checked' : ''} style="width:22px;height:22px"> 試合で技を使ったときにカットインを表示する</label>
      ${S.xmas?.season ? `<label class="row"><input id="snowSetting" type="checkbox" ${S.data.settings.xmas_snow !== false ? 'checked' : ''} style="width:22px;height:22px"> ❄️ 12月は 画面に雪をふらせる</label>` : ''}
      ${S.data.xmas?.hat ? `<label class="row"><input id="hatSetting" type="checkbox" ${S.data.settings.santa_hat !== false ? 'checked' : ''} style="width:22px;height:22px"> 🎅 クリスマスのあとも、サンタのぼうしをかぶる</label>` : ''}
      <div class="row section"><button id="openingFromSettings">▶ オープニングを見る</button><span class="muted">約1分30秒・音が出ます</span></div>
      <div class="row"><button id="newsFromSettings">🆕 アプリの更新情報</button></div>
    </section>
    <section class="card"><h2>📊 SPの内訳</h2>
      <p>今のSP <b class="big" style="font-size:22px">${e.available}</b></p>
      <p class="muted">練習・視聴でもらったSP ${e.earned} ／ チャレンジのボーナス ${e.measure_bonus}${e.scrimmage_bonus ? ` ／ 練習試合 ${e.scrimmage_bonus}` : ''}${e.pick_bonus ? ` ／ おすすめ練習 ${e.pick_bonus}` : ''}${e.week_bonus + e.badge_bonus ? ` ／ 週の目標とバッジ ${e.week_bonus + e.badge_bonus}` : ''}${e.challenge_week_bonus ? ` ／ チャレンジの日 ${e.challenge_week_bonus}` : ''}${e.quiz_bonus ? ` ／ ルールクイズ ${e.quiz_bonus}` : ''}${e.duel_bonus ? ` ／ 1on1 ${e.duel_bonus}` : ''}${e.xmas_bonus ? ` ／ クリスマス ${e.xmas_bonus}` : ''} ／ 装備の交換 ${e.exchanged} ／ ガチャで使ったSP ${e.spent}${e.debt ? ` ／ 精算待ち ${e.debt}` : ''}</p>
    </section>
    <section class="card"><h2>⏻ アプリを終了</h2>
      <p class="muted">ブラウザーを閉じるだけでは終わりません。ここから終了してください。進行中の試合は保存されません。</p>
      <button class="danger" id="shutdown">アプリを終了する</button>
    </section>
  </div>`;
  $('cutinSetting').onchange = ev => act('settings', { cutin: ev.target.checked });
  if ($('snowSetting')) $('snowSetting').onchange = ev => act('settings', { xmas_snow: ev.target.checked });
  if ($('hatSetting')) $('hatSetting').onchange = ev => act('settings', { santa_hat: ev.target.checked });
  $('openingFromSettings').onclick = openOpening;
  $('newsFromSettings').onclick = newsModal;
  $('backup').onclick = backupData;
  $('restore').onclick = () => $('file').click();
  $('file').onchange = restoreData;
  $('shutdown').onclick = shutdownApp;
}
/* ================= おうちの人 (grown-ups only) ================= */
// Opened by holding the 🔒 button under the menu for 3 seconds (no password, so it cannot be forgotten).
// Everything a child should not press lives here: adding / editing / hiding videos, Mama's chore records
// (still behind Mama's own password), backup, restore and quitting. Leaving the screen closes it again.
let adminQuery = '', adminFilter = 'すべて';
function parentScreen() {
  settings();   // data, effects, SP breakdown, quit (the phone version swaps in its own settings())
  $('content').insertAdjacentHTML('afterbegin', `<div class="parenthead"><div><h1>🔓 おうちの人</h1>
    <p class="muted">動画の追加・編集、パパの家事の記録、データの管理をする画面です。子どもの画面には出ません。ほかの画面へ移ると閉じます。</p></div>
    <button id="parentExit">子どもの画面にもどる</button></div>${videoAdmin()}${choreAdmin()}`);
  $('content').insertAdjacentHTML('beforeend', `<section class="card section"><h2>ℹ️ このアプリについて</h2>
    <p>ミニバス練習ノート v3</p>
    <p class="muted">キャラクター・カットイン・アイテム画像はMicrosoft Copilotで生成。技・能力はゲーム内の表現で、実際の技術の習得判定ではありません。</p></section>`);
  $('parentExit').onclick = () => goTab('home');
  $('addVideo').onclick = () => edit();
  $('adminSearch').oninput = e => { adminQuery = e.target.value; $('adminList').innerHTML = adminRows(); };
  document.querySelectorAll('[data-afilter]').forEach(b => b.onclick = () => { adminFilter = b.dataset.afilter; parentScreen(); });
  wireChoreAdmin();
}
function videoAdmin() {
  const n = c => S.data.videos.filter(v => c === '非表示' ? v.hidden : !v.hidden && (c === 'すべて' || v.category === c)).length;
  return `<section class="card section"><h2>📺 動画・練習メニュー <small>子どもの「練習」に出る一覧</small></h2>
    <div class="tools"><input class="search" id="adminSearch" placeholder="🔍 題名・メモでさがす" value="${esc(adminQuery)}" aria-label="動画をさがす">
      <button class="primary" id="addVideo" style="margin-left:auto">＋ 動画・練習メニューを追加</button></div>
    <div class="chips">${['すべて', ...cats, '非表示'].map(c => `<button class="chip ${c === adminFilter ? 'on' : ''}" data-afilter="${esc(c)}">${esc(c)}<em>${n(c)}</em></button>`).join('')}</div>
    <div class="history adminlist" id="adminList">${adminRows()}</div></section>`;
}
function adminRows() {
  const q = adminQuery.toLowerCase();
  const list = S.data.videos.filter(v => (adminFilter === '非表示' ? v.hidden : !v.hidden && (adminFilter === 'すべて' || v.category === adminFilter)) && `${v.title} ${v.memo}`.toLowerCase().includes(q)).reverse();
  return list.map(v => `<div class="entry row between"><div><b>${esc(v.title)}</b><p class="muted">${v.kind === 'menu' ? '📝 練習メニュー' : v.kind === 'playlist' ? '🎞️ 再生リスト' : '▶ 動画'} ・ ${esc(v.category)} ・ 練習 ${practiceDays(v.id)}日 ・ 見た ${watchCount(v.id)}回</p></div>${adminButtons(v)}</div>`).join('')
    || `<p class="empty">${S.data.videos.length ? '見つかりませんでした' : 'まだ動画がありません'}</p>`;
}
// Papa's chores are recorded by Mama only: her password (kept by the server, locks after 5 minutes) still guards them here.
function choreAdmin() {
  const c = S.coach, M = S.manager, C = S.catalog;
  const asked = new Set(c.requests.filter(r => r.status === 'open').map(r => r.chore));
  const chores = [...S.data.coach.chores].reverse().slice(0, 40);
  // The chore grid is always visible; only Mama (unlocked) can press it.
  const choreGrid = `<div class="chores ${M.open ? '' : 'locked'}">${Object.entries(C.chores).map(([k, t]) => `<button class="chorebtn ${asked.has(k) ? 'asked' : ''}" data-chore="${k}" ${M.open ? '' : 'disabled title="ママがパスワードでひらくと記録できます"'}>${asked.has(k) ? '<span class="askedtag">🙏 おねがい中</span>' : ''}<i>${t.icon}</i><b>${esc(t.name)}</b><small>GP＋${t.gp} ／ 運動量＋1</small></button>`).join('')}</div>`;
  let mama;
  if (!M.has_password) mama = `<form id="pwSetup" class="pwform"><p>はじめに、<b>ママ</b>がパスワードを決めてください（4〜32文字）。家事の記録はこのパスワードを知っている人だけがつけられます。</p>
      <input type="password" id="pw1" autocomplete="new-password" maxlength="32" placeholder="パスワード" aria-label="パスワード">
      <input type="password" id="pw2" autocomplete="new-password" maxlength="32" placeholder="もう一度" aria-label="もう一度">
      <button class="primary">パスワードを設定</button></form>${choreGrid}`;
  else if (!M.open) mama = `<form id="pwUnlock" class="pwform"><p>🔒 家事の記録は<b>ママだけ</b>がつけられます。</p>
      <input type="password" id="pw" autocomplete="current-password" maxlength="64" placeholder="パスワード" aria-label="パスワード">
      <button class="primary">ひらく</button></form>${choreGrid}`;
  else mama = `<div class="row between"><span class="muted">🔓 ひらいています（操作しないと5分でロック）</span><span class="row"><span class="date muted">記録する日 ${datebox()}</span><button id="pwLock">ロックする</button></span></div>
      ${choreGrid}
      <p class="muted">同じ家事を1日に何回でも記録できます（GPは毎回）。運動量は1日${C.coach_cap}まで。</p>
      <div class="trialbox"><div><b>🎮 ミニゲームのためし遊び</b><br><small class="muted">GP・道具を使わず、スコアもステージの解放も記録しません。全ステージをためせます。</small></div>
        <select id="trialGame" aria-label="ゲーム"><option value="shoot">🏀 シュートラッシュ</option><option value="run">🏃 ドリブルラン</option><option value="battle">🐾 あいぼうバトル</option></select><select id="trialStage" aria-label="ステージ">${Array.from({ length: C.run_stages }, (_, i) => `<option value="${i + 1}">ステージ${i + 1}</option>`).join('')}${XM() ? `<option value="${C.xmas.battle_stage}">🎄 クリスマス（あいぼうバトル）</option>` : ''}</select><button class="primary" id="trialGo">ためす</button></div>
      ${xmasLetterBox()}
      <details><summary>パスワードを変える</summary><form id="pwChange" class="pwform"><input type="password" id="pwOld" maxlength="64" placeholder="いまのパスワード" aria-label="いまのパスワード"><input type="password" id="pwNew" maxlength="32" placeholder="新しいパスワード（4〜32文字）" aria-label="新しいパスワード"><button>変更する</button></form></details>`;
  return `<section class="card section"><h2>📋 パパの家事を記録する <small>ママ専用</small></h2>${mama}</section>
  <section class="card section"><h2>🧾 家事の記録 <small>最近の${chores.length}件</small></h2>
    <div class="history" style="max-height:320px">${chores.map(r => { const t = C.chores[r.chore]; return `<div class="entry row between"><div><b>${jpDate(r.date)} · ${t.icon} ${esc(t.name)}</b> <span class="muted">GP＋${t.gp}</span></div>${M.open ? `<button class="danger" data-chundo="${r.id}">取り消す</button>` : ''}</div>`; }).join('') || '<p class="empty">まだ記録がありません</p>'}</div></section>`;
}
function wireChoreAdmin() {
  const M = S.manager;
  if ($('pwSetup')) $('pwSetup').onsubmit = e => { e.preventDefault(); if ($('pw1').value !== $('pw2').value) return tell('2つのパスワードがちがいます'); act('manager_setup', { password: $('pw1').value }); };
  if ($('pwUnlock')) { $('pwUnlock').onsubmit = e => { e.preventDefault(); act('manager_unlock', { password: $('pw').value }); }; }
  if ($('pwChange')) $('pwChange').onsubmit = e => { e.preventDefault(); act('manager_password', { old: $('pwOld').value, new: $('pwNew').value }); };
  if ($('pwLock')) $('pwLock').onclick = () => act('manager_lock');
  if ($('xLetterSave')) $('xLetterSave').onclick = () => act('xmas_letter', { text: $('xLetter').value });
  if ($('trialGo')) $('trialGo').onclick = () => ({ run: drBegin, shoot: runBegin, battle: btBegin })[$('trialGame').value](true, Number($('trialStage').value));
  wiredate();
  if ($('date')) $('date').onchange = e => { date = e.target.value || today(); };
  document.querySelectorAll('[data-chore]').forEach(b => b.onclick = () => act('chore', { chore: b.dataset.chore, date }));
  document.querySelectorAll('[data-chundo]').forEach(b => b.onclick = () => { if (confirm('この家事の記録を取り消しますか？')) act('chore_undo', { id: b.dataset.chundo }); });
  // The server closes the lock after 5 minutes; redraw then so the screen does not look open.
  clearTimeout(managerTimer);
  if (M.open) managerTimer = setTimeout(async () => { try { S = await req('/api/state'); if (tab === 'settings') render(); } catch (e) { } }, (M.seconds + 1) * 1000);
}
function openOpening() {
  if (busy || isMatchPlaying()) return;
  modal('オープニング', opCard());
  $('dialog').classList.add('wide');
  opMount();
}
async function backupData() {
  try {
    const r = await fetch('/api/backup', { headers: { 'X-App-Token': TOKEN } });
    if (!r.ok) throw Error('バックアップできません');
    const u = URL.createObjectURL(await r.blob()), a = document.createElement('a');
    a.href = u; a.download = `minibas-v3-${today()}.json`; a.click();
    setTimeout(() => URL.revokeObjectURL(u), 1000);
  } catch (e) { tell(e.message); }
}
async function restoreData(e) {
  try {
    const f = e.target.files[0];
    if (!f) return;
    if (f.size > 16000000) throw Error('ファイルが大きすぎます');
    const d = JSON.parse((await f.text()).replace(/^﻿/, ''));
    if (confirm('現在の記録を置き換えます。先にバックアップしましたか？')) await act('restore', { data: d });
  } catch (err) { tell(err.message); }
  e.target.value = '';
}
async function shutdownApp() {
  if (!confirm('アプリを終了しますか？ 進行中の試合は保存されません。')) return;
  try {
    await req('/api/shutdown', {});
    showClosed('終了しました');
  } catch (e) { tell(e.message); }
}

/* ================= Celebration effects (evolution, skill unlock, gacha) ================= */
// Effects run one after another on a full-screen overlay. Click, Enter, Esc or Space skips the current one.
let fxChain = Promise.resolve();
function celebrate(fn) { fxChain = fxChain.then(fn).catch(() => {}); }
function fxPlay(html, ms, cls = '') {
  return new Promise(resolve => {
    const el = $('fx'), main = document.querySelector('main');
    el.className = 'fx ' + cls;
    el.innerHTML = html + (ms ? '<small class="fxhint">タップでとばす</small>' : '');
    main.inert = true;
    el.focus();
    let timer;
    const done = () => {
      clearTimeout(timer);
      el.onclick = el.onkeydown = null;
      el.className = 'fx hidden';
      el.innerHTML = '';
      main.inert = false;
      resolve();
    };
    el.done = done;
    el.onclick = e => { if (!e.target.closest('[data-keep]')) done(); };
    el.onkeydown = e => { if (['Enter', 'Escape', ' '].includes(e.key) && !e.target.closest('button')) { e.preventDefault(); done(); } };
    if (ms) timer = setTimeout(done, reduceMotion.matches ? Math.min(ms, 1800) : ms);
  });
}
function evolutionFx(k, from, to, level) {
  if (!reduceMotion.matches) setTimeout(confetti, 1500);
  return fxPlay(`<div class="rays"></div>
    <div class="evo">
      <img class="old" src="assets/${k}${from}.png" alt="">
      <img class="new" src="assets/${k}${to}.png" alt="${esc(name(k))}">
      <div class="evoflash"></div>
      <p class="evotext"><b>${esc(name(k))}</b>が進化した！</p>
      <p class="evosub">Lv.${level} ／ 試合で技を1試合${to}回使えるようになったよ</p>
    </div>`, 5200, 'light');
}
function skillFx(k, key, rank) {
  const t = S.catalog.skills[key], look = S.stats[k].look;
  return fxPlay(`<div class="fxpanel">
      <img src="assets/cutin_${k}${look}.png" alt="">
      <div class="fxtext">
        <p>${esc(name(k))}が${rank === 1 ? '新しい技を覚えた！' : '技がパワーアップ！'}</p>
        <h2>${esc(t.name)}</h2>
        <div class="fxstars">${Array.from({ length: rank }, (_, i) => `<span style="animation-delay:${0.45 + i * 0.25}s">★</span>`).join('')}</div>
        <small>${esc(t.category)}を${[3, 7, 15][rank - 1]}日練習した ／ ${esc(t.description)}</small>
      </div></div>`, 3200, 'dark');
}
const tierOf = key => itemData(key).tier || 0;   // 0 = tool
// Called by act() (legacy.js) before the gacha result is rendered.
function gachaAnimation(e) {
  const tier = tierOf(e.key);
  const msg = tier === 5 ? '虹色にかがやいてる…！！！' : tier === 4 ? 'まぶしい…！！ これは…！？' : tier === 3 ? 'すごい予感…！！' : tier === 2 ? 'あれ？ 光ってる…！' : '何が出るかな？';
  return fxPlay(`<div class="capwrap"><div class="cap t${tier}"><i class="top"></i><i class="bot"></i></div><p class="capmsg">${msg}</p></div>`, tier === 5 ? 2800 : tier === 4 ? 2300 : tier === 3 ? 1900 : tier === 2 ? 1500 : 1100, 'light');
}
// On a gacha result: the kinds just drawn that can now be fused, or that need one more piece.
function fuseNews(keys) {
  const n = S.catalog.fuse_count, list = fuseList(), out = [];
  for (const key of new Set(keys)) {
    const x = list.find(f => f.key === key), nm = S.catalog.gear[key]?.name;
    if (!x) continue;
    if (x.ok) out.push({ ok: true, text: `⚒️ ${nm}が ${n}こ そろった！ 合成できるよ` });
    else if (x.all >= n) out.push({ ok: false, text: `⚒️ ${nm}が ${n}こ そろった！ 装備中のものを外すと 合成できるよ` });
    else if (x.all === n - 1) out.push({ ok: false, text: `⚒️ ${nm}は あと1こで 合成できる！` });
  }
  return out.sort((a, b) => b.ok - a.ok);
}
function fuseNewsHTML(news) {
  if (!news.length) return '';
  return `<div class="gfuse">${news.slice(0, 3).map(x => `<p>${esc(x.text)}</p>`).join('')}${news.length > 3 ? `<p>ほか ${news.length - 3}しゅるい</p>` : ''}</div>`;
}
const fuseGoBtn = news => news.some(x => x.ok) ? '<button id="gachaFuse">⚒️ 合成しにいく</button>' : '';
function wireFuseGo() {
  if ($('gachaFuse')) $('gachaFuse').onclick = () => {
    $('fx').done();
    buddyView = null;
    goTab('buddy');
    document.querySelector('.fuselist')?.closest('section')?.scrollIntoView({ block: 'start' });
  };
}
// 10連: one card per item, best tier decides the background
function gachaMultiResult(e) {
  const top = Math.max(...e.results.map(r => tierOf(r.key))), cost = S.catalog.gacha_cost * S.catalog.multi_count, again = S.economy.available >= cost, news = fuseNews(e.results.map(r => r.key));
  if (top >= 3 && !reduceMotion.matches) { confetti(); if (top === 5) setTimeout(confetti, 600); }
  const p = fxPlay(`${top >= 2 ? `<div class="rays t${top}"></div>` : ''}
    <div class="gres multi t${top}" data-keep>
      <h2>${S.catalog.multi_count}連ガチャの結果！</h2>
      <div class="mgrid">${e.results.map((r, n) => { const i = itemData(r.key), t = tierOf(r.key); return `<div class="mcard t${t}" style="animation-delay:${n * 0.08}s">${r.new ? '<span class="mnew">NEW</span>' : ''}<img src="assets/${i.image}" alt=""><span class="rarity">${t ? '★'.repeat(t) : '道具'}</span><b>${esc(i.name)}</b></div>`; }).join('')}</div>
      <p class="muted">持ち物に入れたよ</p>
      ${fuseNewsHTML(news)}
      <div class="row" style="justify-content:center"><button class="primary" id="gachaOk">OK</button>${fuseGoBtn(news)}${again ? `<button class="open" id="gachaAgain">もう1回${S.catalog.multi_count}連（SP${cost}）</button>` : ''}</div>
    </div>`, 0, 'light');
  $('gachaOk').onclick = () => $('fx').done();
  wireFuseGo();
  if ($('gachaAgain')) $('gachaAgain').onclick = () => { $('fx').done(); act('gacha', { pick: e.pick, count: S.catalog.multi_count }); };
  $('gachaOk').focus();
  return p;
}
// Called by act() (legacy.js) after the new state is rendered.
function gachaResult(e) {
  const i = itemData(e.key), tier = tierOf(e.key), cost = S.catalog.gacha_cost, again = S.economy.available >= cost, news = fuseNews([e.key]);
  if (tier >= 3 && !reduceMotion.matches) { confetti(); if (tier === 5) setTimeout(confetti, 600); }
  const p = fxPlay(`${tier >= 2 ? `<div class="rays t${tier}"></div>` : ''}
    <div class="gres t${tier}" data-keep>
      <span class="tag">${e.new ? '✨ はじめて手に入れた！' : '追加で獲得！'}</span>
      <img src="assets/${i.image}" alt="${esc(i.name)}">
      <p class="rarity">${tier ? '★'.repeat(tier) : '試合で使える道具'}</p>
      <h2>${esc(i.name)}</h2>
      <p>${esc(bonusText(i))}</p>
      <p class="muted">持ち物に入れたよ</p>
      ${fuseNewsHTML(news)}
      <div class="row" style="justify-content:center"><button class="primary" id="gachaOk">OK</button>${fuseGoBtn(news)}${again ? `<button class="open" id="gachaAgain">もう1回まわす（SP${cost}）</button>` : ''}</div>
    </div>`, 0, 'light');
  $('gachaOk').onclick = () => $('fx').done();
  wireFuseGo();
  if ($('gachaAgain')) $('gachaAgain').onclick = () => { $('fx').done(); act('gacha', { pick }); };
  $('gachaOk').focus();
  return p;
}

/* ================= Wiring ================= */
$('side').onclick = e => { const b = e.target.closest('[data-tab]'); if (b) goTab(b.dataset.tab); };
$('content').addEventListener('click', e => {
  const t = e.target.closest('button,[data-play]');
  if (!t || t.disabled) return;
  if (t.dataset.sheet) return openSheet(t.dataset.sheet);
  if (t.dataset.pickopen) return pickModal();
  if (t.dataset.gotab) { if (t.dataset.rsub) recordTab = t.dataset.rsub; if (t.dataset.psub) practiceTab = t.dataset.psub; return goTab(t.dataset.gotab); }
  if (t.dataset.event) return goTab('event');
  if (t.dataset.btab) { if (t.dataset.btab !== 'gacha') buddyPage = t.dataset.btab; return goTab(t.dataset.btab === 'gacha' ? 'gacha' : 'buddy'); }
  if (t.dataset.prtab) { practiceTab = t.dataset.prtab; return render(); }
  if (t.dataset.pltab) { playTab = t.dataset.pltab; return render(); }
  if (t.dataset.rtab) { recordTab = t.dataset.rtab; return render(); }
  if (t.dataset.play) return openPlayer(t.dataset.play);
  if (t.dataset.rec) return act('record', { type: t.dataset.rec, video: t.dataset.video, date });
  if (t.dataset.switch) return act('switch', { buddy: t.dataset.switch });
  if (t.dataset.pickfree) return act('record', { type: 'practice', video: null, category: t.dataset.pickfree, date });
  if (t.dataset.gochallenge) return openSheet('measure');
  if (t.dataset.quiz) return quizStart();
  if (t.dataset.quizbook) return quizBook();
  if (t.dataset.quizprac) return quizPractice();
  if (t.dataset.news) return newsModal();
  if (t.dataset.xopen) return act('xmas_open', { day: Number(t.dataset.xopen) });
  if (t.dataset.xwish) return xmasWishModal();
  if (t.dataset.xletter) return xmasLetterFx();
  if (t.dataset.xrecap) return xmasRecapFx();
  if (t.dataset.xgift) return celebrate(xmasGiftFx);
  if (t.dataset.edit) return edit(S.data.videos.find(v => v.id === t.dataset.edit));
  if (t.dataset.hide) { if (confirm('表示状態を変更しますか？ 実績は残ります。')) act('hide', { id: t.dataset.hide }); }
});
$('modal').addEventListener('click', e => {
  const pk = e.target.closest('.pickmodal button');
  if (pk && !pk.disabled && (pk.dataset.rec || pk.dataset.pickfree || pk.dataset.switch)) {
    closeModal();
    if (pk.dataset.switch) return act('switch', { buddy: pk.dataset.switch });
    return act('record', pk.dataset.rec ? { type: pk.dataset.rec, video: pk.dataset.video, date } : { type: 'practice', video: null, category: pk.dataset.pickfree, date });
  }
  if (e.target.closest('.pickmodal [data-play]')) return openPlayer(e.target.closest('[data-play]').dataset.play);
  const t = e.target.closest('[data-rec]');
  if (t && !t.disabled) act('record', { type: t.dataset.rec, video: t.dataset.video, date });
  const pl = e.target.closest('#sheet [data-play]');
  if (pl) openPlayer(pl.dataset.play);
});
$('dialog').addEventListener('close', () => {
  if ($('dialog').open) return;   // already reopened (close() then modal() in one go): leave the new dialog alone
  if (OP.audio) opStop();
  if (sheetOn || playerId) date = today();   // a day chosen in the sheet is only for that sheet
  sheetOn = false;
  playerId = null;
  $('dialog').classList.remove('wide');
  $('modal').innerHTML = '';   // stops an embedded YouTube player
});
$('undoBtn').onclick = () => { const fn = undoAction; hideUndo(); if (fn) fn(); };
// 🔒 おうちの人: hold for 3 seconds (mouse, touch, Enter or Space). A short press only says how to open it.
(() => {
  const b = $('parentBtn'), HOLD = 2000;
  let timer = null;
  const start = () => {
    if (timer || busy || isMatchPlaying() || tab === 'settings') return;
    b.classList.add('holding');
    timer = setTimeout(() => { timer = null; b.classList.remove('holding'); goTab('settings'); }, HOLD);
  };
  const stop = () => {
    if (!timer) return;
    clearTimeout(timer); timer = null;
    b.classList.remove('holding');
    tell('おうちの人の画面は、🔒を2秒長押しすると開くよ');
  };
  b.addEventListener('pointerdown', e => { if (e.button === 0) start(); });
  ['pointerup', 'pointerleave', 'pointercancel'].forEach(t => b.addEventListener(t, stop));
  b.addEventListener('keydown', e => { if ((e.key === 'Enter' || e.key === ' ') && !e.repeat) { e.preventDefault(); start(); } });
  b.addEventListener('keyup', e => { if (e.key === 'Enter' || e.key === ' ') stop(); });
  b.addEventListener('blur', stop);
  b.addEventListener('contextmenu', e => e.preventDefault());   // a long touch must not open the menu
})();

function showClosed(title) {
  clearInterval(helloTimer);
  $('content').innerHTML = `<section class="card"><h2>${title}</h2><p>このタブを閉じてください。また遊ぶときは、アプリをもう一度起動してください。</p></section>`;
  ['side', 'hud'].forEach(id => $(id).classList.add('hidden'));
}

