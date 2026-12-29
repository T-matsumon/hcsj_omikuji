import assert from 'node:assert/strict';
import test from 'node:test';
import { settings } from '../config/settings.js';
import { buildCorsImageCandidates } from '../src/logic/imageExport.js';

test('buildCorsImageCandidates puts wsrv.nl proxy first and raw Game8 URL second', () => {
  const raw = 'https://img.game8.jp/12391441/84176c80810b1837e59d0e2a8da4c927.webp/show';
  const candidates = buildCorsImageCandidates(raw, settings.exportImage.corsImageProxy);

  assert.equal(candidates.length, 2);
  assert.equal(
    candidates[0],
    `https://wsrv.nl/?url=${encodeURIComponent(raw)}&w=96&h=96&fit=cover&output=png`,
  );
  assert.equal(candidates[1], raw);
});

test('buildCorsImageCandidates skips proxy for data URLs or when no proxy is configured', () => {
  assert.deepEqual(buildCorsImageCandidates('data:image/png;base64,abc', settings.exportImage.corsImageProxy), []);
  assert.deepEqual(
    buildCorsImageCandidates('https://img.game8.jp/a.png', ''),
    ['https://img.game8.jp/a.png'],
  );
  assert.deepEqual(buildCorsImageCandidates('', settings.exportImage.corsImageProxy), []);
});
