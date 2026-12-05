// Minibas v3 — アプリの更新情報 (what's new).
// When the app is updated, add an entry at the TOP of APP_NEWS. Home always shows the newest one in a single line;
// 「くわしく」 there and 「設定」 open the whole list.
// need: 'xmas' = only where Christmas exists (the phone version does not have it yet).
'use strict';

const APP_NEWS = [
  { id: '2026-12-05-growth', date: '2026-12-05', title: '今日のおすすめ練習と 週の目標', short: 'おすすめ練習で SP＋2・1週間に4日 練習で SP＋5・バッジ・月のまとめ', items: [
    '🎯 ホームに「今日のおすすめ練習」。しばらく やっていない練習を 1つ えらんでくれるよ。やると SP＋2（1日1回）',
    '🏀 シュートと パスは 日曜日だけ おすすめに出るよ（ほかの日は 家で できる練習）',
    '📋 動画なしで できる「練習メニュー」が 12こ ふえたよ。「練習した！」を おすだけで 記録できる',
    '🐰 おすすめの練習が とくいな 相棒も おしえてくれるよ（うさぎ⚡・ねこ🎯・もふもふ🛡️）',
    '🗓️ 週の目標：1週間（月～日）に 4日 練習すると SP＋5。つづけると バッジ（ルーキー・レギュラー・エース・キャプテン）',
    '📏 チャレンジの日：その週に チャレンジを記録すると SP＋3。土曜日に まだだったら ホームで おしらせ',
    '📅 月が かわったら「きみの○月」で 先月の がんばりを ふりかえろう（「記録」→「📈 ふりかえり」でも 見られるよ）',
    '🎄 12月の サンタ指令は、今日の おすすめ練習と おなじに なったよ',
  ] },
  { id: '2026-12-05-fuse', date: '2026-12-05', title: '「練習試合した！」ボタンと 装備の合成', short: '試合の日も SPがもらえる・おなじ装備5こで 1つ上の装備に', items: [
    '🏆 ホームに「練習試合した！」ボタン。試合の日は 練習しなくても SP＋5（1日1回）',
    '🎄 12月は 練習試合の日も クリスマスのまどが あくよ（ツリーには オレンジのかざり）',
    '⚒️ 相棒の画面で 装備の合成。おなじ装備を5こ あつめると、1つ上の装備に なるよ（はじめのバッシュ×5 → きらめくバッシュ）',
    '装備中の1こも 合成に使えるよ。そのときは 新しい装備に つけかわる',
    '🎁 ガチャで 合成できる数が そろったら（あと1このときも）、おしえてくれるよ',
    '🎒 持ち物の「まとめて交換」は ★5のダブりだけに。★1～★4は 合成の材料として のこるよ',
  ] },
  { id: '2026-11-30-xmas', date: '2026-11-30', need: 'xmas', title: '12月は クリスマス！', short: 'まどあけカレンダー・れんしゅうツリー・サンタへのおねがい など', items: [
    '🎁 サンタのまどあけカレンダー：練習した日に まどが1つ あくよ。サンタセットの装備や サンタのぼうしも 入っているよ',
    '🎄 れんしゅうツリー：練習1つで かざりが1つ。サンタ指令を こなすと 金の星',
    '🎅 サンタへのおねがい：チャレンジの目標を きめて、かなうと サンタから てがみと SP＋20',
    '⛄ ゲームに 雪だるまが 出てくるよ。あいぼうバトルに クリスマスステージ（練習した日は 1回むりょう）',
    '🌟 25日には なにかが おこるかも…？',
  ] },
  { id: '2026-11-28-timing', date: '2026-11-28', title: 'あいぼうバトルに タイミングバー', short: '', items: [
    '攻撃と ガードのときに バーが出るよ。タイミングよく おすと、ダメージが かわる',
  ] },
  { id: '2026-11-27-battle', date: '2026-11-27', title: 'ミニゲーム「あいぼうバトル」', short: '', items: [
    '育てた3人で たたかう ターンバトル。わざ・こうたい・どうぐ を えらんで 勝とう（1回 3GP）',
    '練習で おぼえた技（★）が とくいわざに なるよ',
  ] },
  { id: '2026-11-18-gacha', date: '2026-11-18', title: '10連ガチャと ★4・★5の装備', short: '', items: [
    '10連ガチャは 最後の1こが ★3以上 かくてい',
  ] },
  { id: '2026-11-12-games', date: '2026-11-12', title: 'ミニゲーム「シュートラッシュ」「ドリブルラン」', short: '', items: [
    'GPで あそべる ミニゲームが 2つ ふえたよ',
  ] },
];
const newsList = () => APP_NEWS.filter(n => !n.need || (n.need === 'xmas' && S.catalog.xmas));
// One line at the top of Home: the newest update (always shown).
function newsBar() {
  const n = newsList()[0];
  if (!n) return '';
  return `<div class="newsbar"><span class="newstag">🆕 アップデート</span><span class="newstext"><b>${esc(n.title)}</b>${n.short ? ' ' + esc(n.short) : ''}</span>
    <button class="newsmore" data-news="open">くわしく</button></div>`;
}
function newsModal() {
  modal('🆕 アプリの更新情報', newsList().map(n => `<section class="newsitem"><h3>${esc(n.title)} <small>${jpDate(n.date)}</small></h3>
    <ul>${n.items.map(i => `<li>${esc(i)}</li>`).join('')}</ul></section>`).join(''));
}
