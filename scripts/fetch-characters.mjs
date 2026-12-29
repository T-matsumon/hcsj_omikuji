import { execFileSync } from 'node:child_process';
import { readFile, writeFile } from 'node:fs/promises';
import { resolve } from 'node:path';
import {
  ALLOWED_RARITIES,
  finalizeCharacters,
  parseRarityTable,
  parseUnifiedTable,
  verifyCharacters,
} from '../src/tools/game8Parser.js';

const UNIFIED_URL = 'https://game8.jp/houchishoujo/208518';
const MIN_UNIFIED_COUNT = 400;

const FALLBACK_SOURCES = [
  { rarity: 'EX', url: 'https://game8.jp/houchishoujo/753744' },
  { rarity: 'MR', url: 'https://game8.jp/houchishoujo/544798', label: 'MR(聖)' },
  { rarity: 'MR', url: 'https://game8.jp/houchishoujo/395691', label: 'MR' },
  { rarity: 'UR閃', url: 'https://game8.jp/houchishoujo/208548' },
  { rarity: 'UR', url: 'https://game8.jp/houchishoujo/208549' },
  { rarity: 'SSR', url: 'https://game8.jp/houchishoujo/208550' },
  { rarity: 'SR', url: 'https://game8.jp/houchishoujo/208551' },
];

const DEFAULT_OUTPUT = resolve(process.cwd(), 'data/characters.json');

function parseArgs(argv) {
  const args = { htmlPath: null, outputPath: DEFAULT_OUTPUT, verifyOnly: false };
  for (let i = 0; i < argv.length; i += 1) {
    const token = argv[i];
    if (token === '--verify-only') {
      args.verifyOnly = true;
    } else if (token === '--html') {
      args.htmlPath = argv[i + 1] ? resolve(process.cwd(), argv[i + 1]) : null;
      i += 1;
    } else if (token === '--out') {
      args.outputPath = argv[i + 1] ? resolve(process.cwd(), argv[i + 1]) : DEFAULT_OUTPUT;
      i += 1;
    }
  }
  return args;
}

async function readExistingJson(filePath) {
  try {
    const text = await readFile(filePath, 'utf8');
    const parsed = JSON.parse(text);
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

async function fetchHtml(url) {
  const res = await fetch(url, {
    headers: {
      'User-Agent': 'Mozilla/5.0 (compatible; hcsj-omikuji-data-sync/1.0)',
      Accept: 'text/html,application/xhtml+xml',
      'Accept-Language': 'ja,en;q=0.8',
    },
    signal: AbortSignal.timeout(20000),
  });
  if (!res.ok) {
    throw new Error(`HTTP ${res.status} (${url})`);
  }
  return res.text();
}

function printReport(report, label = 'data/characters.json') {
  console.log(`\n=== ${label} 検証レポート ===`);
  console.log(`合計件数: ${report.total} 件`);
  console.log('レアリティ別件数:');
  for (const r of ALLOWED_RARITIES) {
    console.log(`  - ${r}: ${report.countsByRarity[r]} 件`);
  }
  console.log('代表キャラ照合:');
  for (const check of report.spotChecks) {
    const actual = check.actualRarities.length > 0 ? check.actualRarities.join(', ') : '未検出';
    const mark = check.ok ? 'OK' : 'NG';
    console.log(`  - [${mark}] ${check.name}: 期待=${check.expectedRarity} / 実際=${actual}`);
  }
  console.log(`アバター混入: ${report.avatarViolations.length} 件`);
  if (report.avatarViolations.length > 0) {
    console.log('  例:', report.avatarViolations.slice(0, 5));
  }
  console.log(`コラボ混入: ${report.collabViolations?.length ?? 0} 件`);
  if (report.collabViolations?.length > 0) {
    console.log('  例:', report.collabViolations.slice(0, 5));
  }
  console.log(`対象外レアリティ: ${report.invalidRarityCount} 件`);
  console.log(`不正URL（仮URL#含む）: ${report.invalidUrlCount} 件`);
  console.log(`重複URL: ${report.duplicateUrlCount} 件`);
  console.log(`画像URL欠損: ${report.missingImageCount} 件`);
  console.log(`総合判定: ${report.ok ? 'PASS' : 'FAIL'}\n`);
}

function readWebarchiveHtml(filePath) {
  const pyCode = [
    'import plistlib, sys',
    'with open(sys.argv[1], "rb") as f:',
    '    plist = plistlib.load(f)',
    'main = plist.get("WebMainResource") or {}',
    'data = main.get("WebResourceData")',
    'if not isinstance(data, (bytes, bytearray)):',
    '    raise SystemExit("WebMainResource.WebResourceData が見つかりませんでした。")',
    'encoding = main.get("WebResourceTextEncodingName") or "utf-8"',
    'sys.stdout.buffer.write(data.decode(encoding, errors="replace").encode("utf-8"))',
  ].join('\n');

  return execFileSync('python3', ['-c', pyCode, filePath], {
    encoding: 'utf8',
    maxBuffer: 64 * 1024 * 1024,
  });
}

async function readLocalHtml(filePath) {
  if (filePath.toLowerCase().endsWith('.webarchive')) {
    return readWebarchiveHtml(filePath);
  }
  return readFile(filePath, 'utf8');
}

async function main() {
  const args = parseArgs(process.argv.slice(2));

  if (args.verifyOnly) {
    const characters = await readExistingJson(args.outputPath);
    const report = verifyCharacters(characters);
    printReport(report, args.outputPath);
    process.exitCode = report.ok ? 0 : 1;
    return;
  }

  let rawEntries = [];
  let sourceSummary = '';

  if (args.htmlPath) {
    console.log(`ローカルファイルを読み込みます: ${args.htmlPath}`);
    const html = await readLocalHtml(args.htmlPath);
    const parsed = parseUnifiedTable(html, UNIFIED_URL);
    rawEntries = parsed.entries;
    sourceSummary = `ローカルファイル (${args.htmlPath})`;
    console.log('統合テーブル抽出結果:', parsed.stats);
  } else {
    console.log(`統合一覧ページを取得します: ${UNIFIED_URL}`);
    const unifiedHtml = await fetchHtml(UNIFIED_URL);
    const unified = parseUnifiedTable(unifiedHtml, UNIFIED_URL);
    console.log('統合テーブル抽出結果:', unified.stats);

    if (unified.entries.length >= MIN_UNIFIED_COUNT) {
      rawEntries = unified.entries;
      sourceSummary = UNIFIED_URL;
    } else {
      console.warn(
        `統合一覧ページの抽出件数が ${unified.entries.length} 件（目安 ${MIN_UNIFIED_COUNT} 件未満）のため、各レアリティ別一覧ページへフォールバックします。`,
      );
      const combined = [];
      for (const src of FALLBACK_SOURCES) {
        console.log(`  取得中 [${src.label || src.rarity}]: ${src.url}`);
        const html = await fetchHtml(src.url);
        const parsed = parseRarityTable(html, src.rarity, src.url);
        console.log(`    抽出 ${parsed.entries.length} 件`, parsed.stats);
        combined.push(...parsed.entries);
      }
      rawEntries = combined;
      sourceSummary = 'レアリティ別一覧ページ（フォールバック）';
    }
  }

  const existing = await readExistingJson(args.outputPath);
  const finalized = finalizeCharacters(rawEntries, existing);
  await writeFile(args.outputPath, `${JSON.stringify(finalized, null, 2)}\n`, 'utf8');

  console.log(`保存完了: ${args.outputPath}（取得元: ${sourceSummary}）`);
  const report = verifyCharacters(finalized);
  printReport(report, args.outputPath);
  if (!report.ok) {
    process.exitCode = 1;
  }
}

main().catch((error) => {
  console.error('\n[ERROR] キャラクターデータの取得・検証に失敗しました。');
  console.error(error?.message || error);
  if (error?.cause) {
    console.error('原因:', error.cause.message || error.cause);
  }
  console.error('\nネットワーク制限環境では、以下のいずれかをご利用ください:');
  console.error('  1) ローカルPCで実行: npm run fetch:characters');
  console.error('  2) ブラウザで保存した 208518 のHTMLを指定: node scripts/fetch-characters.mjs --html <保存したHTMLファイル>\n');
  process.exitCode = 1;
});
