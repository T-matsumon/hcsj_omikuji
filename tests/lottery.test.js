import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import test from 'node:test';
import { settings } from '../config/settings.js';
import {
  calcCharacterWeight,
  drawLineupByRarity,
  drawOmikuji,
  weightedSampleWithoutReplacement,
} from '../src/logic/lottery.js';

function createSeededRng(seed = 123456789) {
  let s = seed >>> 0;
  return () => {
    s = (1664525 * s + 1013904223) >>> 0;
    return s / 0x100000000;
  };
}

test('calcCharacterWeight returns baseWeight for null, zero, negative, and invalid votes', () => {
  assert.equal(calcCharacterWeight({ votes: null }, settings.voteWeight), 1);
  assert.equal(calcCharacterWeight({ votes: undefined }, settings.voteWeight), 1);
  assert.equal(calcCharacterWeight({ votes: 0 }, settings.voteWeight), 1);
  assert.equal(calcCharacterWeight({ votes: -50 }, settings.voteWeight), 1);
  assert.equal(calcCharacterWeight({ votes: Number.NaN }, settings.voteWeight), 1);
});

test('calcCharacterWeight applies log10(votes + 10) * coefficient for positive votes', () => {
  const w90 = calcCharacterWeight({ votes: 90 }, settings.voteWeight);
  assert.ok(Math.abs(w90 - 2) < 1e-12, `Expected log10(100)=2, got ${w90}`);

  const scaled = calcCharacterWeight(
    { votes: 990 },
    { enabled: true, baseWeight: 1, logOffset: 10, coefficient: 1.5 },
  );
  assert.ok(Math.abs(scaled - 4.5) < 1e-12, `Expected 3 * 1.5 = 4.5, got ${scaled}`);

  const disabled = calcCharacterWeight(
    { votes: 100000 },
    { enabled: false, baseWeight: 2, logOffset: 10, coefficient: 1 },
  );
  assert.equal(disabled, 2);
});

test('drawLineupByRarity draws exact 11 unique characters in configured rarity order', async () => {
  const raw = await readFile(
    new URL('../data/characters.json', import.meta.url),
    'utf8',
  );
  const characters = JSON.parse(raw);

  assert.ok(characters.length >= 11);
  for (const ch of characters) {
    assert.equal(typeof ch.id, 'string');
    assert.equal(typeof ch.name, 'string');
    assert.equal(typeof ch.rarity, 'string');
    assert.equal(typeof ch.url, 'string');
    assert.ok(ch.image === null || ch.image === undefined || typeof ch.image === 'string');
    assert.ok(ch.votes === null || typeof ch.votes === 'number');
  }

  const rng = createSeededRng(42);
  const lineup = drawLineupByRarity(
    characters,
    settings.raritySlots,
    settings.voteWeight,
    rng,
  );

  assert.equal(lineup.length, 11);

  const ids = new Set(lineup.map((ch) => ch.id));
  assert.equal(ids.size, 11, 'All drawn characters must be unique');

  const counts = lineup.reduce((acc, ch) => {
    acc[ch.rarity] = (acc[ch.rarity] || 0) + 1;
    return acc;
  }, {});
  assert.equal(counts.EX, 1);
  assert.equal(counts.MR, 4);
  assert.equal(counts['UR閃'], 2);
  assert.equal(counts.UR, 2);
  assert.equal(counts.SSR, 1);
  assert.equal((counts.SR || 0) + (counts.R || 0), 1);

  // Verify rarity ordering matches settings.raritySlots (including shared array slots)
  const orderMap = new Map();
  settings.raritySlots.forEach((s, i) => {
    const keys = Array.isArray(s.rarity) ? s.rarity : [s.rarity];
    for (const key of keys) {
      orderMap.set(key, i);
    }
  });
  for (let i = 1; i < lineup.length; i += 1) {
    assert.ok(orderMap.get(lineup[i - 1].rarity) <= orderMap.get(lineup[i].rarity));
  }

  // Verify shared ['SR', 'R'] slot yields both SR and R across repeated draws
  const seenLowRarities = new Set();
  const sampleRng = createSeededRng(2027);
  for (let i = 0; i < 60; i += 1) {
    const drawn = drawLineupByRarity(
      characters,
      settings.raritySlots,
      settings.voteWeight,
      sampleRng,
    );
    seenLowRarities.add(drawn[drawn.length - 1].rarity);
  }
  assert.deepEqual([...seenLowRarities].sort(), ['R', 'SR']);
});

test('drawLineupByRarity gracefully handles rarities with fewer or zero characters', () => {
  const sparse = [
    { id: 'ex_1', name: 'EX1', rarity: 'EX', url: 'https://game8.jp/houchishoujo#1', votes: null },
    { id: 'mr_1', name: 'MR1', rarity: 'MR', url: 'https://game8.jp/houchishoujo#2', votes: null },
    { id: 'mr_2', name: 'MR2', rarity: 'MR', url: 'https://game8.jp/houchishoujo#3', votes: null },
    // Duplicate ID across rarities must not be selected twice
    { id: 'mr_1', name: 'MR1-dup', rarity: 'UR', url: 'https://game8.jp/houchishoujo#4', votes: null },
  ];

  const lineup = drawLineupByRarity(sparse, settings.raritySlots, settings.voteWeight, createSeededRng(7));
  assert.equal(lineup.length, 3);
  assert.equal(new Set(lineup.map((c) => c.id)).size, 3);
});

test('weightedSampleWithoutReplacement favors higher log-weighted characters', () => {
  const items = [
    { id: 'popular', votes: 100000 }, // log10(100010) ≈ 5.00
    { id: 'unvoted', votes: null },   // 1.00
  ];
  const rng = createSeededRng(2027);
  let popularWins = 0;
  const trials = 4000;

  for (let i = 0; i < trials; i += 1) {
    const [picked] = weightedSampleWithoutReplacement(
      items,
      1,
      (ch) => calcCharacterWeight(ch, settings.voteWeight),
      rng,
    );
    if (picked.id === 'popular') {
      popularWins += 1;
    }
  }

  const winRate = popularWins / trials;
  // Expected ≈ 5 / 6 ≈ 0.833
  assert.ok(winRate > 0.78 && winRate < 0.89, `Unexpected win rate: ${winRate}`);
});

test('drawOmikuji returns fortune, 4 subFortunes with valid symbols, and 11 lineup entries', async () => {
  const raw = await readFile(
    new URL('../data/characters.json', import.meta.url),
    'utf8',
  );
  const characters = JSON.parse(raw);
  const result = drawOmikuji(characters, settings, createSeededRng(99));

  assert.ok(result.fortune?.label);
  assert.equal(result.subFortunes.length, 4);
  for (const sf of result.subFortunes) {
    assert.ok(['◎', '〇', '△'].includes(sf.symbol));
  }
  assert.equal(result.lineup.length, 11);
});

test('chokaku_daikichi has exact 1% probability, guaranteed all ◎, and ［お正月］張角 artwork', async () => {
  const totalWeight = settings.fortunes.reduce((sum, f) => sum + f.weight, 0);
  const chokaku = settings.fortunes.find((f) => f.id === 'chokaku_daikichi');
  assert.ok(chokaku);
  assert.equal(chokaku.weight / totalWeight, 0.01);
  assert.equal(chokaku.artwork?.url, 'https://game8.jp/houchishoujo/251369');

  const raw = await readFile(
    new URL('../data/characters.json', import.meta.url),
    'utf8',
  );
  const characters = JSON.parse(raw);
  const result = drawOmikuji(characters, settings, () => 0);

  assert.equal(result.fortune.id, 'chokaku_daikichi');
  assert.equal(result.fortune.label, '張角大吉');
  assert.equal(result.fortune.theme, 'special');
  assert.equal(result.subFortunes.length, 4);
  for (const sf of result.subFortunes) {
    assert.equal(sf.symbolId, 'doubleCircle');
    assert.equal(sf.symbol, '◎');
  }
  assert.equal(result.lineup.length, 11);
});
