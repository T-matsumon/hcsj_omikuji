import assert from 'node:assert/strict';
import test from 'node:test';
import {
  finalizeCharacters,
  parseRarityTable,
  parseUnifiedTable,
  verifyCharacters,
} from '../src/tools/game8Parser.js';

const MOCK_UNIFIED_HTML = `
<!doctype html>
<html lang="ja">
<head><title>【放置少女】キャラ（副将）一覧｜ゲームエイト</title></head>
<body>
  <script>
    const fake = '<table><tr><th>副将名</th><th>レア度</th><th>職業</th></tr><tr><td><a href="https://game8.jp/houchishoujo/999999">スクリプト偽物</a></td><td>EX</td><td>武将</td></tr></table>';
  </script>

  <!-- サイドバー / 人気記事 / 目次（一切読んでいけない） -->
  <aside class="sidebar">
    <a href="https://game8.jp/houchishoujo/111111">サイドバー最強キャラ</a>
    <table>
      <tr><th>順位</th><th>キャラ</th><th>評価</th></tr>
      <tr><td>1</td><td><a href="https://game8.jp/houchishoujo/111112">ランキング誤爆</a></td><td>10点</td></tr>
    </table>
  </aside>

  <!-- カテゴリ別リンク表（除外対象） -->
  <table>
    <tr><th>職業別</th><th>リンク</th></tr>
    <tr><td><a href="https://game8.jp/houchishoujo/208554">武将</a></td><td><a href="https://game8.jp/houchishoujo/208555">謀士</a></td></tr>
  </table>

  <!-- メインテーブル: 「副将名」「レア度」「職業」を含む唯一の表 -->
  <table class="a-table a-table">
    <thead>
      <tr><th>副将名</th><th>レア度</th><th>職業</th></tr>
    </thead>
    <tbody>
      <!-- 画像<a> と テキスト<a> が分離しているケース -->
      <tr>
        <td>
          <a href="/houchishoujo/700001"><img alt="魔・呂布の画像" src="data:image/gif;base64,R0lGODlhAQAB" data-src="https://img.game8.jp/1/ryofu.webp/show" /></a>
          <a href="/houchishoujo/700001">魔・呂布</a>
        </td>
        <td>EX</td>
        <td>武将</td>
      </tr>
      <!-- 単一<a> 内に <img> とテキストが同居しているケース -->
      <tr>
        <td><a href="https://game8.jp/houchishoujo/700002#top"><img alt="神・曹操の画像" src="https://img.game8.jp/2/sousou.png/show" />神・曹操</a></td>
        <td>EX</td>
        <td>謀士</td>
      </tr>
      <!-- MR聖・MR(聖) の正規化 -->
      <tr>
        <td><a href="/houchishoujo/700003"><img alt="黄帝の画像" data-src="https://img.game8.jp/3/koutei.png/show" />黄帝</a></td>
        <td>MR聖</td>
        <td>武将</td>
      </tr>
      <tr>
        <td><a href="/houchishoujo/700004"><img alt="マーリンの画像" data-src="https://img.game8.jp/4/merlin.png/show" />マーリン</a></td>
        <td>MR(聖)</td>
        <td>謀士</td>
      </tr>
      <!-- UR・閃 の正規化 -->
      <tr>
        <td><a href="/houchishoujo/700005"><img alt="最上義光の画像" data-src="https://img.game8.jp/5/mogami.png/show" />最上義光</a></td>
        <td>UR・閃</td>
        <td>武将</td>
      </tr>
      <!-- UR / SSR / SR -->
      <tr>
        <td><a href="/houchishoujo/700006"><img alt="劉備の画像" data-src="https://img.game8.jp/6/ryubi.png/show" />劉備</a></td>
        <td>UR</td>
        <td>武将</td>
      </tr>
      <tr>
        <td><a href="/houchishoujo/700007"><img alt="曹操の画像" data-src="https://img.game8.jp/7/soso.png/show" />曹操</a></td>
        <td>UR</td>
        <td>謀士</td>
      </tr>
      <tr>
        <td><a href="/houchishoujo/700008"><img alt="鮑三娘の画像" data-src="https://img.game8.jp/8/hosan.png/show" />鮑三娘(SSR)</a></td>
        <td>SSR</td>
        <td>弓将</td>
      </tr>
      <tr>
        <td><a href="/houchishoujo/700009"><img alt="孫尚香の画像" data-src="https://img.game8.jp/9/sonsho.png/show" />孫尚香</a></td>
        <td>SR</td>
        <td>弓将</td>
      </tr>
      <tr>
        <td><a href="/houchishoujo/700010"><img alt="甄姫の画像" data-src="https://img.game8.jp/10/shinki.png/show" />甄姫</a></td>
        <td>SR</td>
        <td>謀士</td>
      </tr>
      <!-- R副将（採用） -->
      <tr>
        <td><a href="/houchishoujo/700011"><img alt="黄月英の画像" src="data:image/gif;base64,R0lGODlhAQAB" data-src="https://img.game8.jp/11/kougetsuei.png/show" />黄月英</a></td>
        <td>R</td>
        <td>謀士</td>
      </tr>
      <tr>
        <td><a href="/houchishoujo/700012"><img alt="張星彩の画像" src="data:image/gif;base64,R0lGODlhAQAB" data-src="https://img.game8.jp/12/choseisai.png/show" />張星彩</a></td>
        <td>R</td>
        <td>武将</td>
      </tr>
      <!-- 除外対象: レア度に「アバター」を含む（名前が［始まりでなくても除外） -->
      <tr>
        <td><a href="/houchishoujo/800001">仮アバター副将</a></td>
        <td>UR閃アバター</td>
        <td>武将</td>
      </tr>
      <tr>
        <td><a href="/houchishoujo/800002">［気まずい絶景］董卓</a></td>
        <td>MRアバター</td>
        <td>武将</td>
      </tr>
      <!-- 除外対象: 名前が［ / [ で始まる（レア度にアバターと書いてなくても除外） -->
      <tr>
        <td><a href="/houchishoujo/800003">［旅立ち］星嵐</a></td>
        <td>MR</td>
        <td>-</td>
      </tr>
      <tr>
        <td><a href="/houchishoujo/800004">[限定]テスト</a></td>
        <td>UR</td>
        <td>弓将</td>
      </tr>
      <!-- 除外対象: 職業 '-' の非副将（星嵐など） -->
      <tr>
        <td><a href="/houchishoujo/800005"><img alt="星嵐の画像" data-src="https://img.game8.jp/13/seiran.jpeg/show" />星嵐</a></td>
        <td>R</td>
        <td>-</td>
      </tr>
      <!-- 除外対象: コラボ副将 -->
      <tr>
        <td><a href="/houchishoujo/800006"><img alt="ミリム・ナーヴァの画像" data-src="https://img.game8.jp/14/milim.png/show" />ミリム・ナーヴァ</a></td>
        <td>EX</td>
        <td>武将</td>
      </tr>
      <tr>
        <td><a href="/houchishoujo/800007"><img alt="中野五月の画像" data-src="https://img.game8.jp/15/itsuki.png/show" />中野五月</a></td>
        <td>MR</td>
        <td>謀士</td>
      </tr>
      <tr>
        <td><a href="/houchishoujo/800008"><img alt="エルザの画像" data-src="https://img.game8.jp/16/erza.png/show" />エルザ</a></td>
        <td>UR閃</td>
        <td>武将</td>
      </tr>
      <tr>
        <td><a href="/houchishoujo/800009"><img alt="孫策伯符の画像" data-src="https://img.game8.jp/17/sonsaku.png/show" />孫策伯符</a></td>
        <td>UR閃</td>
        <td>武将</td>
      </tr>
      <tr>
        <td><a href="/houchishoujo/800010"><img alt="照井有栖の画像" data-src="https://img.game8.jp/18/alice.png/show" />照井有栖</a></td>
        <td>MR</td>
        <td>弓将</td>
      </tr>
      <!-- 除外対象: 重複URL -->
      <tr>
        <td><a href="https://game8.jp/houchishoujo/700003">黄帝</a></td>
        <td>MR聖</td>
        <td>武将</td>
      </tr>
    </tbody>
  </table>
</body>
</html>
`;

test('parseUnifiedTable extracts main table rows including R combatants and image URLs while excluding avatars, non-combatants, and collabs', () => {
  const { entries, stats } = parseUnifiedTable(MOCK_UNIFIED_HTML);

  assert.equal(entries.length, 12);
  assert.equal(stats.excludedAvatarRarity, 2);
  assert.equal(stats.excludedAvatarName, 2);
  assert.equal(stats.excludedNonCombatant, 1);
  assert.equal(stats.excludedCollab, 5);
  assert.equal(stats.excludedRarity, 0);
  assert.equal(stats.excludedDuplicateUrl, 1);

  const names = entries.map((e) => e.name);
  assert.ok(!names.includes('スクリプト偽物'));
  assert.ok(!names.includes('サイドバー最強キャラ'));
  assert.ok(!names.includes('ランキング誤爆'));
  assert.ok(!names.includes('武将'));
  assert.ok(!names.includes('仮アバター副将'));
  assert.ok(!names.includes('［気まずい絶景］董卓'));
  assert.ok(!names.includes('［旅立ち］星嵐'));
  assert.ok(!names.includes('[限定]テスト'));
  assert.ok(!names.includes('星嵐'));
  assert.ok(!names.includes('ミリム・ナーヴァ'));
  assert.ok(!names.includes('中野五月'));
  assert.ok(!names.includes('エルザ'));
  assert.ok(!names.includes('孫策伯符'));
  assert.ok(!names.includes('照井有栖'));
  assert.ok(names.includes('黄月英'));
  assert.ok(names.includes('張星彩'));

  const finalized = finalizeCharacters(entries, [
    { id: 'old_1', name: '黄帝', rarity: 'MR', url: 'https://game8.jp/houchishoujo/700003', votes: 1234 },
  ]);

  assert.equal(finalized.length, 12);
  assert.equal(finalized[0].id, 'char_001');
  assert.equal(finalized.find((c) => c.name === '魔・呂布').image, 'https://img.game8.jp/1/ryofu.webp/show');
  assert.equal(finalized.find((c) => c.name === '神・曹操').url, 'https://game8.jp/houchishoujo/700002');
  assert.equal(finalized.find((c) => c.name === '神・曹操').image, 'https://img.game8.jp/2/sousou.png/show');
  assert.equal(finalized.find((c) => c.name === '黄帝').rarity, 'MR');
  assert.equal(finalized.find((c) => c.name === '黄帝').votes, 1234);
  assert.equal(finalized.find((c) => c.name === 'マーリン').rarity, 'MR');
  assert.equal(finalized.find((c) => c.name === '最上義光').rarity, 'UR閃');
  assert.equal(finalized.find((c) => c.name === '黄月英').rarity, 'R');
  assert.equal(finalized.find((c) => c.name === '黄月英').image, 'https://img.game8.jp/11/kougetsuei.png/show');
  assert.equal(finalized.find((c) => c.name === '張星彩').rarity, 'R');
  assert.equal(finalized.find((c) => c.name === '劉備').votes, null);

  const report = verifyCharacters(finalized);
  assert.equal(report.ok, true);
  assert.equal(report.avatarViolations.length, 0);
  assert.equal(report.collabViolations.length, 0);
  assert.equal(report.invalidRarityCount, 0);
  assert.equal(report.invalidUrlCount, 0);
  assert.equal(report.duplicateUrlCount, 0);
  assert.equal(report.missingImageCount, 0);
  assert.deepEqual(report.countsByRarity, {
    EX: 2,
    MR: 2,
    UR閃: 1,
    UR: 2,
    SSR: 1,
    SR: 2,
    R: 2,
  });

  // verifyCharacters fails when a collab character slips in
  const tainted = verifyCharacters([
    ...finalized,
    { id: 'char_999', name: 'エルザ', rarity: 'UR閃', url: 'https://game8.jp/houchishoujo/999991', image: 'https://img.game8.jp/x.png', votes: null },
  ]);
  assert.equal(tainted.ok, false);
  assert.equal(tainted.collabViolations.length, 1);
});

test('parseUnifiedTable rejects HTML with missing or ambiguous main tables', () => {
  assert.throws(() => parseUnifiedTable('<html><body><table><tr><th>名前</th></tr></table></body></html>'));

  const duplicateTableHtml = `
    <table><tr><th>副将名</th><th>レア度</th><th>職業</th></tr><tr><td><a href="/houchishoujo/1">A</a></td><td>EX</td><td>武将</td></tr></table>
    <table><tr><th>副将名</th><th>レア度</th><th>職業</th></tr><tr><td><a href="/houchishoujo/2">B</a></td><td>EX</td><td>武将</td></tr></table>
  `;
  assert.throws(() => parseUnifiedTable(duplicateTableHtml));
});

test('parseRarityTable extracts only the main 副将/職業/評価 table, filters avatars and non-combatants, and captures images', () => {
  const html = `
    <aside><table><tr><th>順位</th><th>キャラ</th></tr><tr><td>1</td><td><a href="/houchishoujo/999">無視</a></td></tr></table></aside>
    <table>
      <tr><th>副将</th><th>職業</th><th>総合評価</th></tr>
      <tr><td><a href="/houchishoujo/100"><img data-src="https://img.game8.jp/a.png/show" />孫尚香</a></td><td>弓将</td><td>6.5/10</td></tr>
      <tr><td><a href="/houchishoujo/101"><img data-src="https://img.game8.jp/b.png/show" />甄姫</a></td><td>謀士</td><td>7/10</td></tr>
      <tr><td><a href="/houchishoujo/102">［夏］孫尚香</a></td><td>弓将</td><td>7/10</td></tr>
      <tr><td><a href="/houchishoujo/103">星嵐</a></td><td>-</td><td>-</td></tr>
    </table>
  `;
  const { entries, stats } = parseRarityTable(html, 'SR', 'https://game8.jp/houchishoujo/208551');
  assert.equal(entries.length, 2);
  assert.equal(stats.excludedAvatarName, 1);
  assert.equal(stats.excludedNonCombatant, 1);
  assert.deepEqual(entries.map((e) => ({ name: e.name, rarity: e.rarity, image: e.image })), [
    { name: '孫尚香', rarity: 'SR', image: 'https://img.game8.jp/a.png/show' },
    { name: '甄姫', rarity: 'SR', image: 'https://img.game8.jp/b.png/show' },
  ]);
});
