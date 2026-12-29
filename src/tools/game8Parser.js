/**
 * Game8「放置少女」一覧ページ専用 厳格HTMLテーブルパーサー & 検証モジュール（ゼロ依存）
 *
 * 方針:
 * - ページ全体から <a> を走査せず、必ずヘッダー行（<th>）の列名条件でメイン <table> 1つだけを特定する
 * - 統合一覧ページ（208518）: <th> に「副将名」「レア度」「職業」を含むメインテーブル
 * - レアリティ別ページ（フォールバック）: <th> に「副将」「職業」「評価」を含むメインテーブル
 * - アバター（「アバター」含むレア度、または「［」「[」で始まる副将名）と R 以下を除外
 * - MR聖 / MR(聖) / MR・聖 は "MR" に正規化、UR・閃 は "UR閃" に正規化
 */

import { isCollabName } from './collabCharacters.js';

export const ALLOWED_RARITIES = ['EX', 'MR', 'UR閃', 'UR', 'SSR', 'SR', 'R'];

const RARITY_ORDER = new Map(ALLOWED_RARITIES.map((r, idx) => [r, idx]));

export const SPOT_CHECKS = [
  { name: '魔・呂布', expectedRarity: 'EX' },
  { name: '神・曹操', expectedRarity: 'EX' },
  { name: '黄帝', expectedRarity: 'MR' },
  { name: 'マーリン', expectedRarity: 'MR' },
  { name: '劉備', expectedRarity: 'UR' },
  { name: '曹操', expectedRarity: 'UR' },
  { name: '孫尚香', expectedRarity: 'SR' },
  { name: '甄姫', expectedRarity: 'SR' },
  { name: '黄月英', expectedRarity: 'R' },
  { name: '張星彩', expectedRarity: 'R' },
];

const NAMED_ENTITIES = {
  amp: '&',
  lt: '<',
  gt: '>',
  quot: '"',
  apos: "'",
  nbsp: ' ',
};

export function decodeHtmlEntities(input) {
  return String(input ?? '').replace(
    /&(#x[0-9a-fA-F]+|#[0-9]+|[a-zA-Z]+);/g,
    (match, entity) => {
      if (entity[0] === '#') {
        const isHex = entity[1] === 'x' || entity[1] === 'X';
        const codePoint = Number.parseInt(entity.slice(isHex ? 2 : 1), isHex ? 16 : 10);
        if (Number.isInteger(codePoint) && codePoint >= 0 && codePoint <= 0x10ffff) {
          return String.fromCodePoint(codePoint);
        }
        return match;
      }
      return Object.prototype.hasOwnProperty.call(NAMED_ENTITIES, entity)
        ? NAMED_ENTITIES[entity]
        : match;
    },
  );
}

function normalizeWhitespace(text) {
  return decodeHtmlEntities(text).replace(/\u00a0/g, ' ').replace(/\s+/g, ' ').trim();
}

function parseAttributes(rawAttrs) {
  const attrs = {};
  const attrRegex = /([a-zA-Z_:][a-zA-Z0-9_.:-]*)(?:\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s"'=<>`]+)))?/g;
  let match;
  while ((match = attrRegex.exec(rawAttrs)) !== null) {
    const key = match[1].toLowerCase();
    const val = match[2] ?? match[3] ?? match[4] ?? '';
    attrs[key] = decodeHtmlEntities(val);
  }
  return attrs;
}

/**
 * 開始タグの '>' 位置を探す（クォート内の '>' を無視する）。
 */
function findTagEnd(html, startIndex) {
  let quote = null;
  for (let i = startIndex + 1; i < html.length; i += 1) {
    const ch = html[i];
    if (quote) {
      if (ch === quote) {
        quote = null;
      }
    } else if (ch === '"' || ch === "'") {
      quote = ch;
    } else if (ch === '>') {
      return i;
    }
  }
  return -1;
}

/**
 * ステートマシンで HTML 内の全 <table> を構造化する。
 * - <script>, <style>, <!-- ... --> は完全にスキップ
 * - ネストされた <table> もスタック管理で分離し、各テーブル直下の <tr>/<th>/<td> のみを収集する
 */
export function extractTables(html) {
  const source = String(html ?? '');
  const len = source.length;
  const completedTables = [];
  const tableStack = [];

  let i = 0;
  let activeSkipTag = null;

  const appendText = (text) => {
    if (!text || tableStack.length === 0) {
      return;
    }
    const currentTable = tableStack[tableStack.length - 1];
    const currentCell = currentTable.currentCell;
    if (!currentCell) {
      return;
    }
    currentCell.rawText += text;
    if (currentCell.currentLink) {
      currentCell.currentLink.rawText += text;
    }
  };

  while (i < len) {
    if (activeSkipTag) {
      const closeRegex = new RegExp(`</\\s*${activeSkipTag}\\s*>`, 'ig');
      closeRegex.lastIndex = i;
      const closeMatch = closeRegex.exec(source);
      if (!closeMatch) {
        break;
      }
      i = closeMatch.index + closeMatch[0].length;
      activeSkipTag = null;
      continue;
    }

    const lt = source.indexOf('<', i);
    if (lt === -1) {
      appendText(source.slice(i));
      break;
    }

    if (lt > i) {
      appendText(source.slice(i, lt));
    }

    // コメントスキップ
    if (source.startsWith('<!--', lt)) {
      const commentEnd = source.indexOf('-->', lt + 4);
      if (commentEnd === -1) {
        break;
      }
      i = commentEnd + 3;
      continue;
    }

    // <!DOCTYPE ...> や <?...?> スキップ
    if (source[lt + 1] === '!' || source[lt + 1] === '?') {
      const end = source.indexOf('>', lt + 2);
      if (end === -1) {
        break;
      }
      i = end + 1;
      continue;
    }

    const tagEnd = findTagEnd(source, lt);
    if (tagEnd === -1) {
      break;
    }

    const rawTagBody = source.slice(lt + 1, tagEnd).trim();
    i = tagEnd + 1;

    if (!rawTagBody) {
      continue;
    }

    const isClosing = rawTagBody[0] === '/';
    const cleanBody = isClosing ? rawTagBody.slice(1).trim() : rawTagBody;
    const isSelfClosing = !isClosing && cleanBody.endsWith('/');
    const bodyNoSlash = isSelfClosing ? cleanBody.slice(0, -1).trim() : cleanBody;

    const nameMatch = bodyNoSlash.match(/^([a-zA-Z][a-zA-Z0-9:-]*)/);
    if (!nameMatch) {
      continue;
    }

    const tagName = nameMatch[1].toLowerCase();
    const rawAttrs = bodyNoSlash.slice(nameMatch[0].length);

    if (!isClosing && !isSelfClosing && (tagName === 'script' || tagName === 'style' || tagName === 'noscript' || tagName === 'textarea')) {
      activeSkipTag = tagName;
      continue;
    }

    if (tagName === 'table') {
      if (!isClosing && !isSelfClosing) {
        tableStack.push({
          rows: [],
          currentRow: null,
          currentCell: null,
        });
      } else if (isClosing && tableStack.length > 0) {
        const finished = tableStack.pop();
        if (finished.currentCell && finished.currentRow) {
          finalizeCell(finished.currentCell, finished.currentRow);
        }
        if (finished.currentRow) {
          finished.rows.push(finished.currentRow);
        }
        completedTables.push(finished.rows);
      }
      continue;
    }

    if (tableStack.length === 0) {
      continue;
    }

    const table = tableStack[tableStack.length - 1];

    if (tagName === 'tr') {
      if (!isClosing && !isSelfClosing) {
        if (table.currentCell && table.currentRow) {
          finalizeCell(table.currentCell, table.currentRow);
          table.currentCell = null;
        }
        if (table.currentRow) {
          table.rows.push(table.currentRow);
        }
        table.currentRow = { cells: [] };
      } else if (isClosing && table.currentRow) {
        if (table.currentCell) {
          finalizeCell(table.currentCell, table.currentRow);
          table.currentCell = null;
        }
        table.rows.push(table.currentRow);
        table.currentRow = null;
      }
      continue;
    }

    if (tagName === 'th' || tagName === 'td') {
      if (!isClosing && !isSelfClosing) {
        if (!table.currentRow) {
          table.currentRow = { cells: [] };
        }
        if (table.currentCell) {
          finalizeCell(table.currentCell, table.currentRow);
        }
        table.currentCell = {
          type: tagName,
          rawText: '',
          links: [],
          images: [],
          currentLink: null,
        };
      } else if (isClosing && table.currentCell && table.currentRow) {
        finalizeCell(table.currentCell, table.currentRow);
        table.currentCell = null;
      }
      continue;
    }

    if (!table.currentCell) {
      continue;
    }

    if (tagName === 'br') {
      appendText(' ');
      continue;
    }

    if (tagName === 'img' && !isClosing) {
      const attrs = parseAttributes(rawAttrs);
      const dataSrc = (attrs['data-src'] || '').trim();
      const src = (attrs.src || '').trim();
      const candidate = dataSrc || (src && !src.startsWith('data:') ? src : '');
      if (candidate) {
        table.currentCell.images.push(candidate);
      }
      continue;
    }

    if (tagName === 'a') {
      if (!isClosing && !isSelfClosing) {
        const attrs = parseAttributes(rawAttrs);
        // もし前の <a> が未クローズなら確定
        if (table.currentCell.currentLink) {
          finalizeLink(table.currentCell);
        }
        table.currentCell.currentLink = {
          href: attrs.href || '',
          rawText: '',
        };
      } else if (isClosing && table.currentCell.currentLink) {
        finalizeLink(table.currentCell);
      }
    }
  }

  // 万一閉じタグが欠けていた場合の回収
  while (tableStack.length > 0) {
    const unfinished = tableStack.pop();
    if (unfinished.currentCell && unfinished.currentRow) {
      finalizeCell(unfinished.currentCell, unfinished.currentRow);
    }
    if (unfinished.currentRow) {
      unfinished.rows.push(unfinished.currentRow);
    }
    if (unfinished.rows.length > 0) {
      completedTables.push(unfinished.rows);
    }
  }

  return completedTables;
}

function finalizeLink(cell) {
  if (!cell.currentLink) {
    return;
  }
  cell.links.push({
    href: cell.currentLink.href.trim(),
    text: normalizeWhitespace(cell.currentLink.rawText),
  });
  cell.currentLink = null;
}

function finalizeCell(cell, row) {
  if (cell.currentLink) {
    finalizeLink(cell);
  }
  row.cells.push({
    type: cell.type,
    text: normalizeWhitespace(cell.rawText),
    links: cell.links,
    images: cell.images,
  });
}

/**
 * Game8 の個別キャラページ URL を安全に絶対URL化する（hashは除去）。
 */
function resolveGame8Url(rawHref, baseUrl) {
  if (!rawHref) {
    return null;
  }
  try {
    const parsed = new URL(rawHref, baseUrl);
    if (parsed.protocol !== 'https:' && parsed.protocol !== 'http:') {
      return null;
    }
    if (parsed.hostname !== 'game8.jp' || !parsed.pathname.startsWith('/houchishoujo/')) {
      return null;
    }
    parsed.hash = '';
    return parsed.href;
  } catch {
    return null;
  }
}

/**
 * レアリティ文字列を正規化し、採用対象でなければ null を返す。
 * - 「アバター」を含む場合は除外（null）
 * - 「MR聖」「MR(聖)」「MR・聖」は "MR" に統一
 * - 「UR・閃」は "UR閃" に統一
 * - 採用対象は EX / MR / UR閃 / UR / SSR / SR のみ（R 等は除外）
 */
export function normalizeRarity(rawRarity) {
  const cleaned = normalizeWhitespace(rawRarity)
    .replace(/（/g, '(')
    .replace(/）/g, ')')
    .replace(/\s+/g, '');

  if (!cleaned || cleaned.includes('アバター')) {
    return null;
  }

  if (cleaned === 'MR聖' || cleaned === 'MR(聖)' || cleaned === 'MR・聖') {
    return 'MR';
  }
  if (cleaned === 'UR・閃') {
    return 'UR閃';
  }

  if (RARITY_ORDER.has(cleaned)) {
    return cleaned;
  }
  return null;
}

/**
 * キャラ名がアバター表記（「［」または「[」始まり）かを判定する。
 */
export function isAvatarName(name) {
  const trimmed = normalizeWhitespace(name);
  return trimmed.startsWith('［') || trimmed.startsWith('[');
}

/**
 * 1列目セルからキャラ名と URL を抽出する。
 * 画像だけの <a>（タグ除去後テキストが空）を飛ばし、実テキストを持つ最初の <a> を採用する。
 */
function extractNameAndUrlFromCell(cell, baseUrl) {
  if (!cell || !Array.isArray(cell.links)) {
    return null;
  }
  for (const link of cell.links) {
    const name = normalizeWhitespace(link.text);
    const url = resolveGame8Url(link.href, baseUrl);
    if (name && url) {
      return { name, url };
    }
  }
  return null;
}

function resolveImageUrl(rawSrc, baseUrl) {
  if (!rawSrc || String(rawSrc).startsWith('data:')) {
    return null;
  }
  try {
    const parsed = new URL(rawSrc, baseUrl);
    if (parsed.protocol === 'https:' || parsed.protocol === 'http:') {
      return parsed.href;
    }
    return null;
  } catch {
    return null;
  }
}

function extractImageFromCell(cell, baseUrl) {
  if (!cell || !Array.isArray(cell.images)) {
    return null;
  }
  for (const raw of cell.images) {
    const resolved = resolveImageUrl(raw, baseUrl);
    if (resolved) {
      return resolved;
    }
  }
  return null;
}

/**
 * 抽出された1行（name, url, rawRarity, image）に対してフィルタ・正規化を行う。
 */
export function normalizeAndFilterRow(name, url, rawRarity, image = null) {
  const cleanName = normalizeWhitespace(name);
  const rawRarityText = normalizeWhitespace(rawRarity);

  if (!cleanName || !url) {
    return { entry: null, reason: 'missing_name_or_url' };
  }
  if (rawRarityText.includes('アバター')) {
    return { entry: null, reason: 'avatar_rarity' };
  }
  if (isAvatarName(cleanName)) {
    return { entry: null, reason: 'avatar_name' };
  }
  const normalizedRarity = normalizeRarity(rawRarityText);
  if (!normalizedRarity) {
    return { entry: null, reason: 'excluded_rarity' };
  }
  return {
    entry: {
      name: cleanName,
      rarity: normalizedRarity,
      url,
      image: image || null,
      rawRarity: rawRarityText,
    },
    reason: null,
  };
}

/**
 * テーブル内のヘッダー行（<th> を持つ行）から、指定条件すべてを満たすヘッダー情報を返す。
 */
function findMatchingHeader(rows, predicates) {
  for (let rowIdx = 0; rowIdx < rows.length; rowIdx += 1) {
    const row = rows[rowIdx];
    const thCells = row.cells.filter((c) => c.type === 'th');
    if (thCells.length === 0) {
      continue;
    }
    const indices = predicates.map((pred) =>
      row.cells.findIndex((cell) => cell.type === 'th' && pred(cell.text)),
    );
    if (indices.every((idx) => idx !== -1)) {
      return { headerRowIndex: rowIdx, columnIndices: indices };
    }
  }
  return null;
}

/**
 * 統合一覧ページ（https://game8.jp/houchishoujo/208518）のHTMLから
 * ヘッダー行に「副将名」「レア度」「職業」を含むメイン <table> 1つだけをパースする。
 */
export function parseUnifiedTable(html, baseUrl = 'https://game8.jp/houchishoujo/208518') {
  const tables = extractTables(html);
  const matches = [];

  for (const rows of tables) {
    const header = findMatchingHeader(rows, [
      (text) => text === '副将名' || text.includes('副将名'),
      (text) => text === 'レア度' || text.includes('レア度'),
      (text) => text === '職業' || text.includes('職業'),
    ]);
    if (header) {
      matches.push({ rows, ...header });
    }
  }

  if (matches.length !== 1) {
    throw new Error(
      `「副将名」「レア度」「職業」を含むメインテーブルが ${matches.length} 件見つかりました（期待値: 1件）。`,
    );
  }

  const { rows, headerRowIndex, columnIndices } = matches[0];
  const [nameCol, rarityCol, jobCol] = columnIndices;
  const stats = {
    rawRows: 0,
    excludedAvatarRarity: 0,
    excludedAvatarName: 0,
    excludedNonCombatant: 0,
    excludedCollab: 0,
    excludedRarity: 0,
    excludedDuplicateUrl: 0,
    excludedMissing: 0,
  };

  const seenUrls = new Set();
  const entries = [];

  for (let i = headerRowIndex + 1; i < rows.length; i += 1) {
    const cells = rows[i].cells;
    if (!cells.some((c) => c.type === 'td')) {
      continue;
    }
    if (cells.length <= Math.max(nameCol, rarityCol, jobCol)) {
      continue;
    }
    stats.rawRows += 1;

    const extracted = extractNameAndUrlFromCell(cells[nameCol], baseUrl);
    const rawRarity = cells[rarityCol].text;
    const rawJob = normalizeWhitespace(cells[jobCol].text);
    const image = extractImageFromCell(cells[nameCol], baseUrl);
    if (!extracted) {
      stats.excludedMissing += 1;
      continue;
    }

    const { entry, reason } = normalizeAndFilterRow(extracted.name, extracted.url, rawRarity, image);
    if (!entry) {
      if (reason === 'avatar_rarity') stats.excludedAvatarRarity += 1;
      else if (reason === 'avatar_name') stats.excludedAvatarName += 1;
      else if (reason === 'excluded_rarity') stats.excludedRarity += 1;
      else stats.excludedMissing += 1;
      continue;
    }

    if (rawJob === '-') {
      stats.excludedNonCombatant += 1;
      continue;
    }

    if (isCollabName(entry.name)) {
      stats.excludedCollab += 1;
      continue;
    }

    if (seenUrls.has(entry.url)) {
      stats.excludedDuplicateUrl += 1;
      continue;
    }
    seenUrls.add(entry.url);
    entries.push(entry);
  }

  return { entries, stats };
}

/**
 * フォールバック用: 各レアリティ別一覧ページのHTMLから
 * ヘッダー行に「副将」「職業」「評価」を含むメイン <table> 1つだけをパースする。
 */
export function parseRarityTable(html, targetRarity, baseUrl) {
  const normalizedTarget = normalizeRarity(targetRarity);
  if (!normalizedTarget) {
    throw new Error(`未対応のレアリティ指定です: ${targetRarity}`);
  }

  const tables = extractTables(html);
  const matches = [];

  for (const rows of tables) {
    const header = findMatchingHeader(rows, [
      (text) => text === '副将' || text === '副将名' || text.includes('副将'),
      (text) => text === '職業' || text.includes('職業'),
      (text) => text.includes('評価'),
    ]);
    if (header) {
      matches.push({ rows, ...header });
    }
  }

  if (matches.length !== 1) {
    throw new Error(
      `[${normalizedTarget}] 「副将」「職業」「評価」を含むメインテーブルが ${matches.length} 件見つかりました（期待値: 1件）。`,
    );
  }

  const { rows, headerRowIndex, columnIndices } = matches[0];
  const [nameCol, jobCol] = columnIndices;
  const stats = {
    rawRows: 0,
    excludedAvatarName: 0,
    excludedNonCombatant: 0,
    excludedCollab: 0,
    excludedDuplicateUrl: 0,
    excludedMissing: 0,
  };

  const seenUrls = new Set();
  const entries = [];

  for (let i = headerRowIndex + 1; i < rows.length; i += 1) {
    const cells = rows[i].cells;
    if (!cells.some((c) => c.type === 'td') || cells.length <= Math.max(nameCol, jobCol)) {
      continue;
    }
    stats.rawRows += 1;

    const extracted = extractNameAndUrlFromCell(cells[nameCol], baseUrl);
    const rawJob = normalizeWhitespace(cells[jobCol].text);
    const image = extractImageFromCell(cells[nameCol], baseUrl);
    if (!extracted) {
      stats.excludedMissing += 1;
      continue;
    }
    if (isAvatarName(extracted.name) || extracted.name.includes('アバター')) {
      stats.excludedAvatarName += 1;
      continue;
    }
    if (rawJob === '-') {
      stats.excludedNonCombatant += 1;
      continue;
    }
    if (isCollabName(extracted.name)) {
      stats.excludedCollab += 1;
      continue;
    }
    if (seenUrls.has(extracted.url)) {
      stats.excludedDuplicateUrl += 1;
      continue;
    }
    seenUrls.add(extracted.url);
    entries.push({
      name: extracted.name,
      rarity: normalizedTarget,
      url: extracted.url,
      image: image || null,
      rawRarity: normalizedTarget,
    });
  }

  return { entries, stats };
}

/**
 * 重複除去・レアリティ順ソート・既存 votes 引継ぎ・ID採番を行い、
 * characters.json スキーマ配列を返す。
 */
export function finalizeCharacters(rawEntries, existingCharacters = []) {
  const votesByUrl = new Map();
  const votesByNameRarity = new Map();

  for (const prev of existingCharacters || []) {
    if (!prev || typeof prev.votes !== 'number' || !Number.isFinite(prev.votes)) {
      continue;
    }
    if (prev.url) {
      votesByUrl.set(prev.url, prev.votes);
    }
    if (prev.name && prev.rarity) {
      votesByNameRarity.set(`${prev.name}__${prev.rarity}`, prev.votes);
    }
  }

  const seenUrls = new Set();
  const deduped = [];
  for (let idx = 0; idx < rawEntries.length; idx += 1) {
    const item = rawEntries[idx];
    if (!item || !item.url || !item.name || !RARITY_ORDER.has(item.rarity)) {
      continue;
    }
    if (seenUrls.has(item.url)) {
      continue;
    }
    seenUrls.add(item.url);
    deduped.push({ ...item, _order: idx });
  }

  deduped.sort((a, b) => {
    const ra = RARITY_ORDER.get(a.rarity);
    const rb = RARITY_ORDER.get(b.rarity);
    if (ra !== rb) {
      return ra - rb;
    }
    return a._order - b._order;
  });

  return deduped.map((item, idx) => {
    const seq = String(idx + 1).padStart(3, '0');
    const inheritedVotes = votesByUrl.has(item.url)
      ? votesByUrl.get(item.url)
      : votesByNameRarity.has(`${item.name}__${item.rarity}`)
        ? votesByNameRarity.get(`${item.name}__${item.rarity}`)
        : null;

    return {
      id: `char_${seq}`,
      name: item.name,
      rarity: item.rarity,
      url: item.url,
      image: item.image || null,
      votes: inheritedVotes,
    };
  });
}

/**
 * 生成済み characters.json 配列の品質チェックを実行する。
 */
export function verifyCharacters(characters) {
  const countsByRarity = Object.fromEntries(ALLOWED_RARITIES.map((r) => [r, 0]));
  const avatarViolations = [];
  const collabViolations = [];
  let invalidRarityCount = 0;
  let invalidUrlCount = 0;
  let duplicateUrlCount = 0;
  let missingImageCount = 0;

  const seenUrls = new Set();
  const byName = new Map();

  for (const ch of characters || []) {
    if (!ch || typeof ch !== 'object') {
      invalidRarityCount += 1;
      continue;
    }
    if (Object.prototype.hasOwnProperty.call(countsByRarity, ch.rarity)) {
      countsByRarity[ch.rarity] += 1;
    } else {
      invalidRarityCount += 1;
    }

    const name = String(ch.name ?? '');
    const rarity = String(ch.rarity ?? '');
    if (isAvatarName(name) || name.includes('アバター') || rarity.includes('アバター')) {
      avatarViolations.push({ id: ch.id, name, rarity });
    }
    if (isCollabName(name)) {
      collabViolations.push({ id: ch.id, name, rarity });
    }

    const validUrl = resolveGame8Url(ch.url, 'https://game8.jp/houchishoujo/208518');
    if (!validUrl || String(ch.url).includes('#')) {
      invalidUrlCount += 1;
    } else if (seenUrls.has(validUrl)) {
      duplicateUrlCount += 1;
    } else {
      seenUrls.add(validUrl);
    }

    if (!resolveImageUrl(ch.image, 'https://game8.jp/houchishoujo/208518')) {
      missingImageCount += 1;
    }

    if (!byName.has(name)) {
      byName.set(name, []);
    }
    byName.get(name).push(ch);
  }

  const spotChecks = SPOT_CHECKS.map(({ name, expectedRarity }) => {
    const found = byName.get(name) || [];
    const matched = found.some((ch) => ch.rarity === expectedRarity);
    return {
      name,
      expectedRarity,
      actualRarities: found.map((ch) => ch.rarity),
      urls: found.map((ch) => ch.url),
      ok: matched,
    };
  });

  const ok =
    Array.isArray(characters) &&
    characters.length > 0 &&
    avatarViolations.length === 0 &&
    collabViolations.length === 0 &&
    invalidRarityCount === 0 &&
    invalidUrlCount === 0 &&
    duplicateUrlCount === 0 &&
    spotChecks.every((c) => c.ok);

  return {
    ok,
    total: Array.isArray(characters) ? characters.length : 0,
    countsByRarity,
    spotChecks,
    avatarViolations,
    collabViolations,
    invalidRarityCount,
    invalidUrlCount,
    duplicateUrlCount,
    missingImageCount,
  };
}
