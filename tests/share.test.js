import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import test from 'node:test';
import { settings } from '../config/settings.js';
import { drawOmikuji } from '../src/logic/lottery.js';
import {
  buildResultShareUrl,
  buildTweetText,
  buildXIntentUrl,
  countXWeight,
  decodeResultParam,
  encodeResultParam,
  normalizeQuoteTweetUrl,
  resolveAppUrl,
} from '../src/logic/share.js';

const QUOTE_URL = 'https://x.com/matsumon_houchi/status/2138651650936193372';

function makeSampleResult(names, fortuneLabel = '大吉') {
  return {
    fortune: { label: fortuneLabel },
    subFortunes: [
      { shortLabel: '願い返し', symbol: '◎' },
      { shortLabel: '同盟', symbol: '〇' },
      { shortLabel: 'ガチャ', symbol: '◎' },
      { shortLabel: '育成', symbol: '〇' },
    ],
    lineup: names.map((name, i) => ({
      id: `char_${i}`,
      name,
      rarity: 'MR',
      url: `https://game8.jp/houchishoujo#${i}`,
      votes: null,
    })),
  };
}

test('countXWeight counts ASCII as 1, full-width and emoji as 2, and any URL as 23', () => {
  assert.equal(countXWeight('abc123\n'), 7);
  assert.equal(countXWeight('放置少女'), 8);
  assert.equal(countXWeight('◎〇△'), 6);
  assert.equal(countXWeight('🎍'), 2);
  assert.equal(countXWeight('https://example.com/'), 23);

  const longUrl = 'https://example.com/' + 'a'.repeat(150);
  assert.equal(countXWeight(longUrl), 23);
  assert.equal(countXWeight(`#放置占い2027\n${longUrl}`), 13 + 1 + 23);
});

test('resolveAppUrl prefers configured URL and falls back when empty', () => {
  assert.equal(resolveAppUrl('https://my-site.jp/', 'https://fallback.jp/'), 'https://my-site.jp/');
  assert.equal(resolveAppUrl('', 'https://fallback.jp/'), 'https://fallback.jp/');
  assert.equal(resolveAppUrl('   ', 'https://fallback.jp/'), 'https://fallback.jp/');
});

test('normalizeQuoteTweetUrl canonicalizes X/Twitter status URLs and strips query params', () => {
  assert.equal(
    normalizeQuoteTweetUrl('https://x.com/matsumon_houchi/status/2138651650936193372?M5=OamV_EUWGrNKVmLjg9Q&s=46'),
    QUOTE_URL,
  );
  assert.equal(
    normalizeQuoteTweetUrl('https://twitter.com/matsumon_houchi/status/2138651650936193372?s=20'),
    QUOTE_URL,
  );
  assert.equal(
    normalizeQuoteTweetUrl('https://mobile.twitter.com/matsumon_houchi/status/2138651650936193372/photo/1'),
    QUOTE_URL,
  );
  assert.equal(normalizeQuoteTweetUrl(''), '');
  assert.equal(normalizeQuoteTweetUrl('   '), '');
  assert.equal(normalizeQuoteTweetUrl('not-a-url'), '');
  assert.equal(normalizeQuoteTweetUrl('javascript:alert(1)'), '');
});

test('buildTweetText includes exact format, quote URL, and all 11 names when within 280 weight', () => {
  const names = [
    'マーリン',
    '呂布',
    '張角',
    '妲己',
    '卑弥呼',
    '劉備',
    '関羽',
    '趙雲',
    '曹操',
    '孫策',
    '大喬',
  ];
  const result = makeSampleResult(names, '大吉');
  const testSettings = { ...settings, appUrl: 'https://example.com/' };
  const text = buildTweetText(result, testSettings);

  const lines = text.split('\n');
  assert.equal(lines.length, 6);
  assert.equal(lines[0], '【2027放置少女おみくじ】大吉！');
  assert.equal(lines[1], '願い返し◎ 同盟〇 ガチャ◎ 育成〇');
  assert.equal(lines[2], `開運副将：${names.join('・')}`);
  assert.equal(lines[3], '#放置占い2027');
  assert.equal(lines[4], 'https://example.com/');
  assert.equal(lines[5], QUOTE_URL);
  assert.ok(countXWeight(text) <= 280);

  const intentUrl = buildXIntentUrl(text);
  assert.ok(intentUrl.startsWith('https://twitter.com/intent/tweet?text='));
  assert.equal(decodeURIComponent(intentUrl.slice('https://twitter.com/intent/tweet?text='.length)), text);
});

test('buildTweetText omits quote line when quoteTweetUrl is empty', () => {
  const result = makeSampleResult(['マーリン', '呂布'], '大吉');
  const text = buildTweetText(result, { ...settings, appUrl: 'https://example.com/', quoteTweetUrl: '' });
  const lines = text.split('\n');
  assert.equal(lines.length, 5);
  assert.equal(lines[3], '#放置占い2027');
  assert.equal(lines[4], 'https://example.com/');
});

test('buildTweetText auto-truncates long 11-name lineup to maximum fit within 280 weight', () => {
  const longNames = Array.from({ length: 11 }, (_, i) => `とても長い副将名前テスト${i + 1}`);
  const result = makeSampleResult(longNames, '張角大吉');
  const testSettings = { ...settings, appUrl: 'https://example.com/' };
  const text = buildTweetText(result, testSettings);

  const weight = countXWeight(text);
  assert.ok(weight <= 280, `Expected weight <= 280, got ${weight}`);

  const lines = text.split('\n');
  assert.equal(lines.at(-3), '#放置占い2027');
  assert.equal(lines.at(-2), 'https://example.com/');
  assert.equal(lines.at(-1), QUOTE_URL);
  assert.match(lines[2], /…ほか\d+名 続きはリンクで$/);

  // Verify the chosen count k is strictly maximal (k+1 would exceed 280)
  const omittedMatch = lines[2].match(/…ほか(\d+)名 続きはリンクで$/);
  const omitted = Number(omittedMatch[1]);
  const kept = longNames.length - omitted;
  assert.ok(kept >= 1 && kept < 11);

  const nextCandidateLine3 = `開運副将：${longNames.slice(0, kept + 1).join('・')}${
    kept + 1 === longNames.length ? '' : `…ほか${longNames.length - (kept + 1)}名 続きはリンクで`
  }`;
  const nextCandidate = [lines[0], lines[1], nextCandidateLine3, ...lines.slice(3)].join('\n');
  assert.ok(
    countXWeight(nextCandidate) > 280,
    `Expected k+1 (${kept + 1}) to exceed 280, but got ${countXWeight(nextCandidate)}`,
  );
});

test('buildTweetText handles a 150-character URL as 23 weight and preserves footer lines', () => {
  const longUrl = 'https://example.com/path/' + 'x'.repeat(125);
  const longNames = Array.from({ length: 11 }, (_, i) => `超長名前キャラクターテスト${i + 1}`);
  const result = makeSampleResult(longNames, '中吉');
  const testSettings = { ...settings, appUrl: longUrl };
  const text = buildTweetText(result, testSettings);

  assert.ok(countXWeight(text) <= 280);
  const lines = text.split('\n');
  assert.equal(lines.at(-3), '#放置占い2027');
  assert.equal(lines.at(-2), longUrl);
  assert.equal(lines.at(-1), QUOTE_URL);
});

test('encodeResultParam and decodeResultParam roundtrip real dataset results accurately', async () => {
  const raw = await readFile(new URL('../data/characters.json', import.meta.url), 'utf8');
  const characters = JSON.parse(raw);

  const result = drawOmikuji(characters, settings);
  const encoded = encodeResultParam(result, settings);
  assert.match(encoded, /^v1\.[0-9a-z]+\.[0-9a-z]+\.[0-9a-z-]+$/i);

  const decoded = decodeResultParam(encoded, characters, settings);
  assert.ok(decoded);
  assert.equal(decoded.isShared, true);
  assert.equal(decoded.fortune.id, result.fortune.id);
  assert.deepEqual(
    decoded.subFortunes.map((s) => s.symbol),
    result.subFortunes.map((s) => s.symbol),
  );
  assert.deepEqual(
    decoded.lineup.map((c) => c.url),
    result.lineup.map((c) => c.url),
  );

  const shareUrl = buildResultShareUrl('https://t-matsumon.github.io/hcsj_omikuji/', result, settings);
  assert.ok(shareUrl.startsWith('https://t-matsumon.github.io/hcsj_omikuji/?r=v1.'));
  const tweetText = buildTweetText(result, { ...settings, appUrl: shareUrl });
  assert.ok(countXWeight(tweetText) <= 280);
  assert.equal(tweetText.split('\n').at(-2), shareUrl);
  assert.equal(tweetText.split('\n').at(-1), QUOTE_URL);

  assert.equal(decodeResultParam('', characters, settings), null);
  assert.equal(decodeResultParam('invalid-data', characters, settings), null);
  assert.equal(decodeResultParam('v1.zz.0000.abc', characters, settings), null);
  assert.equal(decodeResultParam('v1.0.0000.notexists', characters, settings), null);
});

test('chokaku_daikichi tweet uses special tweetLabel and share URL restores special artwork', async () => {
  const raw = await readFile(new URL('../data/characters.json', import.meta.url), 'utf8');
  const characters = JSON.parse(raw);
  const result = drawOmikuji(characters, settings, () => 0);

  assert.equal(result.fortune.id, 'chokaku_daikichi');
  const shareUrl = buildResultShareUrl('https://t-matsumon.github.io/hcsj_omikuji/', result, settings);
  assert.ok(shareUrl.startsWith('https://t-matsumon.github.io/hcsj_omikuji/?r=v1.0.0000.'));

  const text = buildTweetText(result, { ...settings, appUrl: shareUrl });
  const lines = text.split('\n');
  assert.equal(lines[0], '【2027放置少女おみくじ】★激レア1%★張角大吉！');
  assert.equal(lines[1], '願い返し◎ 同盟◎ ガチャ◎ 育成◎');
  assert.equal(lines.at(-3), '#放置占い2027');
  assert.equal(lines.at(-2), shareUrl);
  assert.equal(lines.at(-1), QUOTE_URL);
  assert.ok(countXWeight(text) <= 280);

  const param = new URL(shareUrl).searchParams.get('r');
  const decoded = decodeResultParam(param, characters, settings);
  assert.ok(decoded);
  assert.equal(decoded.fortune.id, 'chokaku_daikichi');
  assert.equal(decoded.fortune.theme, 'special');
  assert.equal(decoded.fortune.artwork?.url, 'https://game8.jp/houchishoujo/251369');
});
