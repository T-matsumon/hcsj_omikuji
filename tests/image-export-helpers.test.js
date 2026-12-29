import assert from 'node:assert/strict';
import test from 'node:test';
import { settings } from '../config/settings.js';
import {
  buildCorsImageCandidates,
  dataUrlToBlob,
  detectEnvironment,
} from '../src/logic/imageExport.js';

test('buildCorsImageCandidates supports proxy array, single template, and raw fallback', () => {
  const raw = 'https://img.game8.jp/12391441/84176c80810b1837e59d0e2a8da4c927.webp/show';
  const multiCandidates = buildCorsImageCandidates(raw, settings.exportImage.corsImageProxies);

  assert.deepEqual(multiCandidates, [
    `https://wsrv.nl/?url=${encodeURIComponent(raw)}&w=120&h=120&fit=cover&output=png`,
    `https://images.weserv.nl/?url=${encodeURIComponent(raw)}&w=120&h=120&fit=cover&output=png`,
    raw,
  ]);

  const singleCandidates = buildCorsImageCandidates(raw, settings.exportImage.corsImageProxy);
  assert.deepEqual(singleCandidates, [
    `https://wsrv.nl/?url=${encodeURIComponent(raw)}&w=120&h=120&fit=cover&output=png`,
    raw,
  ]);
});

test('buildCorsImageCandidates skips proxy for data URLs or when no proxy is configured', () => {
  assert.deepEqual(
    buildCorsImageCandidates('data:image/png;base64,abc', settings.exportImage.corsImageProxies),
    [],
  );
  assert.deepEqual(
    buildCorsImageCandidates('https://img.game8.jp/a.png', ''),
    ['https://img.game8.jp/a.png'],
  );
  assert.deepEqual(buildCorsImageCandidates('', settings.exportImage.corsImageProxies), []);
});

test('detectEnvironment classifies iOS WebView, iOS Safari, iOS Chrome, Android, and Desktop', () => {
  const xWebView = detectEnvironment(
    {
      userAgent:
        'Mozilla/5.0 (iPhone; CPU iPhone OS 18_2 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Mobile/15E148 Twitter for iPhone',
      platform: 'iPhone',
      maxTouchPoints: 5,
    },
    { innerWidth: 390, matchMedia: () => ({ matches: true }) },
  );
  assert.deepEqual(xWebView, {
    isIOS: true,
    isAndroid: false,
    isIOSWebView: true,
    isMobile: true,
  });

  const iosSafari = detectEnvironment(
    {
      userAgent:
        'Mozilla/5.0 (iPhone; CPU iPhone OS 18_2 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.2 Mobile/15E148 Safari/604.1',
      platform: 'iPhone',
      maxTouchPoints: 5,
    },
    { innerWidth: 390, matchMedia: () => ({ matches: true }) },
  );
  assert.deepEqual(iosSafari, {
    isIOS: true,
    isAndroid: false,
    isIOSWebView: false,
    isMobile: true,
  });

  const iosChrome = detectEnvironment(
    {
      userAgent:
        'Mozilla/5.0 (iPhone; CPU iPhone OS 18_2 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) CriOS/131.0.0.0 Mobile/15E148 Safari/604.1',
      platform: 'iPhone',
      maxTouchPoints: 5,
    },
    { innerWidth: 390, matchMedia: () => ({ matches: true }) },
  );
  assert.deepEqual(iosChrome, {
    isIOS: true,
    isAndroid: false,
    isIOSWebView: false,
    isMobile: true,
  });

  const androidChrome = detectEnvironment(
    {
      userAgent:
        'Mozilla/5.0 (Linux; Android 14; Pixel 8) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Mobile Safari/537.36',
      platform: 'Linux armv8l',
      maxTouchPoints: 5,
    },
    { innerWidth: 412, matchMedia: () => ({ matches: true }) },
  );
  assert.deepEqual(androidChrome, {
    isIOS: false,
    isAndroid: true,
    isIOSWebView: false,
    isMobile: true,
  });

  const desktopChrome = detectEnvironment(
    {
      userAgent:
        'Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36',
      platform: 'Linux x86_64',
      maxTouchPoints: 0,
    },
    { innerWidth: 1280, matchMedia: () => ({ matches: false }) },
  );
  assert.deepEqual(desktopChrome, {
    isIOS: false,
    isAndroid: false,
    isIOSWebView: false,
    isMobile: false,
  });
});

test('dataUrlToBlob converts valid base64 PNG data URL and rejects invalid strings', () => {
  const oneByOnePng =
    'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNk+A8AAQUBAScY42YAAAAASUVORK5CYII=';
  const blob = dataUrlToBlob(oneByOnePng);
  assert.ok(blob instanceof Blob);
  assert.equal(blob.type, 'image/png');
  assert.ok(blob.size > 0);

  assert.equal(dataUrlToBlob(''), null);
  assert.equal(dataUrlToBlob('https://example.com/a.png'), null);
  assert.equal(dataUrlToBlob('data:image/png,not-base64'), null);
  assert.equal(dataUrlToBlob('data:image/png;base64,%%%invalid%%%'), null);
});

test('buildCorsImageCandidates does not double-proxy wsrv.nl or images.weserv.nl URLs', () => {
  const wsrvUrl = 'https://wsrv.nl/?url=https%3A%2F%2Fhouti-wiki.com%2Ftest.jpg&w=420&output=png';
  const expectedAlt =
    'https://images.weserv.nl/?url=https%3A%2F%2Fhouti-wiki.com%2Ftest.jpg&w=420&output=png';

  assert.deepEqual(
    buildCorsImageCandidates(wsrvUrl, settings.exportImage.corsImageProxies),
    [wsrvUrl, expectedAlt],
  );
  assert.deepEqual(
    buildCorsImageCandidates(expectedAlt, settings.exportImage.corsImageProxies),
    [expectedAlt, wsrvUrl],
  );
});
