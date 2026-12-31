/**
 * X（旧Twitter）シェア文生成・厳密ウェイト計算ロジック（ブラウザ非依存・純粋関数）
 *
 * 仕様:
 * - 上限 280 ウェイト（全角140文字相当）
 * - 半角（ASCII: U+0000〜U+007F）= 1
 * - 全角（日本語・記号・絵文字等）= 2
 * - URL（http:// または https:// で始まるトークン）= 長さに関わらず一律 23
 * - 末尾2行（ハッシュタグ と アプリURL）を必ず含め、超過時は最大人数まで表示し
 *   「…ほか○名 続きはリンクで」に自動省略して絶対に280ウェイトを超えない
 */

const URL_REGEX = /https?:\/\/[^\s]+/g;

/**
 * URL以外のテキストのウェイトをコードポイント単位で計算する。
 */
function countSegmentWeight(segment) {
  let weight = 0;
  for (const ch of segment) {
    const codePoint = ch.codePointAt(0);
    weight += codePoint <= 0x7f ? 1 : 2;
  }
  return weight;
}

/**
 * X仕様準拠の文字数ウェイトを計算する。
 */
export function countXWeight(text, urlWeight = 23) {
  if (!text) {
    return 0;
  }

  let total = 0;
  let lastIndex = 0;
  URL_REGEX.lastIndex = 0;

  let match;
  while ((match = URL_REGEX.exec(text)) !== null) {
    if (match.index > lastIndex) {
      total += countSegmentWeight(text.slice(lastIndex, match.index));
    }
    total += urlWeight;
    lastIndex = match.index + match[0].length;
  }

  if (lastIndex < text.length) {
    total += countSegmentWeight(text.slice(lastIndex));
  }

  return total;
}

/**
 * テキスト先頭から最大 maxWeight 以内に安全に切り詰める（サロゲートペア対応）。
 */
function truncateByWeight(text, maxWeight) {
  if (maxWeight <= 0) {
    return '';
  }
  let used = 0;
  let out = '';
  for (const ch of text) {
    const w = ch.codePointAt(0) <= 0x7f ? 1 : 2;
    if (used + w > maxWeight) {
      break;
    }
    out += ch;
    used += w;
  }
  return out;
}

/**
 * 公開URLを解決する。設定ファイルに固定URLがあれば優先し、
 * 空文字の場合は実行時URL（window.location.href）にフォールバックする。
 */
export function resolveAppUrl(configuredUrl, fallbackHref) {
  const trimmed = typeof configuredUrl === 'string' ? configuredUrl.trim() : '';
  if (trimmed) {
    return trimmed;
  }
  if (typeof fallbackHref === 'string' && fallbackHref.trim()) {
    return fallbackHref.trim();
  }
  if (typeof window !== 'undefined' && window.location) {
    if (window.location.protocol === 'http:' || window.location.protocol === 'https:') {
      return `${window.location.origin}${window.location.pathname}`;
    }
    if (window.location.href) {
      return window.location.href;
    }
  }
  return 'https://example.com/';
}

/**
 * 引用ポスト用URLを正規化する（X/Twitterのstatus URLはクエリを除去し https://x.com/<user>/status/<id> へ統一）。
 * 無効なURLや空文字の場合は空文字 '' を返す。
 */
export function normalizeQuoteTweetUrl(rawUrl) {
  const trimmed = typeof rawUrl === 'string' ? rawUrl.trim() : '';
  if (!trimmed) {
    return '';
  }
  let parsed;
  try {
    parsed = new URL(trimmed);
  } catch {
    return '';
  }
  if (parsed.protocol !== 'https:' && parsed.protocol !== 'http:') {
    return '';
  }
  const hostMatch = /^(?:www\.|mobile\.)?(?:x|twitter)\.com$/i.test(parsed.hostname);
  const pathMatch = hostMatch ? parsed.pathname.match(/^\/([^/]+)\/status\/(\d+)/) : null;
  if (pathMatch) {
    return `https://x.com/${pathMatch[1]}/status/${pathMatch[2]}`;
  }
  return parsed.href;
}

/**
 * ポスト本文を生成する。末尾行（ハッシュタグ・アプリURL・任意の引用ポストURL）を必ず含め、
 * Xのウェイト上限（デフォルト280）を絶対に超えないように制御する。
 */
export function buildTweetText(result, settings, fallbackHref) {
  const shareCfg = settings?.share || {};
  const maxWeight = Number.isFinite(shareCfg.maxWeight) ? shareCfg.maxWeight : 280;
  const urlWeight = Number.isFinite(shareCfg.urlWeight) ? shareCfg.urlWeight : 23;
  const lineupPrefix = shareCfg.lineupPrefix ?? '開運副将：';
  const separator = shareCfg.separator ?? '・';
  const ellipsisPrefix = shareCfg.ellipsisPrefix ?? '…ほか';
  const ellipsisSuffix = shareCfg.ellipsisSuffix ?? '名 続きはリンクで';

  const headerPrefix = settings?.tweetHeaderPrefix ?? '【2027放置少女おみくじ】';
  const hashtag = settings?.hashtag ?? '#放置占い2027';
  const appUrl = resolveAppUrl(settings?.appUrl, fallbackHref);
  const quoteTweetUrl = normalizeQuoteTweetUrl(settings?.quoteTweetUrl);

  const fortuneTitle = result.fortune?.tweetLabel || result.fortune?.label || '';
  const line1 = `${headerPrefix}${fortuneTitle}！`;
  const line2 = (result.subFortunes || [])
    .map((item) => `${item.shortLabel || item.label}${item.symbol}`)
    .join(' ');
  const footerLines = quoteTweetUrl ? [hashtag, appUrl, quoteTweetUrl] : [hashtag, appUrl];

  const names = (result.lineup || []).map((ch) => String(ch.name || '').trim()).filter(Boolean);
  const compose = (l1, l2, l3) => [l1, l2, l3, ...footerLines].join('\n');

  // 1) 全員表示して上限内に収まるならそのまま返す
  const fullLine3 = `${lineupPrefix}${names.join(separator)}`;
  const fullText = compose(line1, line2, fullLine3);
  if (countXWeight(fullText, urlWeight) <= maxWeight) {
    return fullText;
  }

  // 2) 上限内に収まる最大人数 k を降順に探索する
  const totalCount = names.length;
  for (let k = totalCount - 1; k >= 1; k -= 1) {
    const omitted = totalCount - k;
    const candidateLine3 = `${lineupPrefix}${names.slice(0, k).join(separator)}${ellipsisPrefix}${omitted}${ellipsisSuffix}`;
    const candidate = compose(line1, line2, candidateLine3);
    if (countXWeight(candidate, urlWeight) <= maxWeight) {
      return candidate;
    }
  }

  // 3) 極端なカスタム設定で1人も入らない場合のフォールバック
  const compactLine3 = `${lineupPrefix}全${totalCount}名 続きはリンクで`;
  const compactCandidate = compose(line1, line2, compactLine3);
  if (countXWeight(compactCandidate, urlWeight) <= maxWeight) {
    return compactCandidate;
  }

  // 4) それでも超える場合は末尾2行を死守した上で上位行を切り詰める
  const footerText = footerLines.join('\n');
  const footerWeight = countXWeight(footerText, urlWeight);
  const remainingForHeader = Math.max(maxWeight - footerWeight - 1, 0); // '\n' 1ウェイト

  const truncatedHeader = truncateByWeight(line1, remainingForHeader);
  if (!truncatedHeader) {
    return footerText;
  }
  const withLine2Budget = remainingForHeader - countXWeight(truncatedHeader, urlWeight) - 1;
  if (withLine2Budget > 0 && line2) {
    const truncatedLine2 = truncateByWeight(line2, withLine2Budget);
    return [truncatedHeader, truncatedLine2, ...footerLines].join('\n');
  }
  return [truncatedHeader, ...footerLines].join('\n');
}

/**
 * X Web Intent URL を生成する。
 */
export function buildXIntentUrl(tweetText) {
  return `https://twitter.com/intent/tweet?text=${encodeURIComponent(tweetText)}`;
}

const GAME8_ID_REGEX = /\/houchishoujo\/(\d+)(?:[/?#]|$)/;

function encodeCharToken(ch) {
  const match = String(ch?.url || '').match(GAME8_ID_REGEX);
  if (match) {
    return Number.parseInt(match[1], 10).toString(36);
  }
  return `i${String(ch?.id || '')}`;
}

/**
 * おみくじ結果を短い共有クエリ文字列へエンコードする。
 * 形式: v1.<fortuneIdx36>.<subSymbolIndices>.<charTokens>
 */
export function encodeResultParam(result, settings) {
  const fortunes = settings?.fortunes || [];
  const symbols = settings?.subFortuneSymbols || [];

  const fortuneIdx = Math.max(
    fortunes.findIndex((f) => f.id === result?.fortune?.id || f.label === result?.fortune?.label),
    0,
  );
  const subDigits = (result?.subFortunes || [])
    .map((sf) => {
      const idx = symbols.findIndex((sym) => sym.id === sf.symbolId || sym.symbol === sf.symbol);
      return idx >= 0 ? idx.toString(36) : '0';
    })
    .join('');
  const charTokens = (result?.lineup || [])
    .map((ch) => encodeCharToken(ch))
    .filter(Boolean)
    .join('-');

  return `v1.${fortuneIdx.toString(36)}.${subDigits}.${charTokens}`;
}

/**
 * 共有クエリ文字列（?r=...）からおみくじ結果を復元する。
 * 不正形式やキャラ0件の場合は null を返す。
 */
export function decodeResultParam(param, characters, settings) {
  if (typeof param !== 'string' || !param.trim()) {
    return null;
  }
  const parts = param.trim().split('.');
  if (parts.length !== 4 || parts[0] !== 'v1') {
    return null;
  }

  const [, fortuneToken, subToken, lineupToken] = parts;
  const fortunes = settings?.fortunes || [];
  const subDefs = settings?.subFortunes || [];
  const symbols = settings?.subFortuneSymbols || [];

  const fortuneIdx = Number.parseInt(fortuneToken, 36);
  if (!Number.isInteger(fortuneIdx) || fortuneIdx < 0 || fortuneIdx >= fortunes.length) {
    return null;
  }
  const fortune = fortunes[fortuneIdx];

  if (subToken.length === 0 && subDefs.length > 0) {
    return null;
  }
  const subFortunes = subDefs.map((def, i) => {
    const ch = subToken[i] ?? '0';
    const symIdx = Number.parseInt(ch, 36);
    const sym = symbols[Number.isInteger(symIdx) && symIdx >= 0 && symIdx < symbols.length ? symIdx : 0];
    return {
      ...def,
      symbol: sym.symbol,
      symbolId: sym.id,
      symbolLabel: sym.label,
    };
  });

  if (!lineupToken) {
    return null;
  }
  const byToken = new Map();
  const byId = new Map();
  for (const ch of characters || []) {
    if (!ch) continue;
    byToken.set(encodeCharToken(ch), ch);
    if (ch.id) {
      byId.set(ch.id, ch);
    }
  }

  const seenIds = new Set();
  const lineup = [];
  for (const rawTok of lineupToken.split('-')) {
    if (!rawTok) continue;
    const found = byToken.get(rawTok) || (rawTok.startsWith('i') ? byId.get(rawTok.slice(1)) : null);
    if (found && !seenIds.has(found.id)) {
      seenIds.add(found.id);
      lineup.push(found);
    }
  }

  if (lineup.length === 0) {
    return null;
  }

  return {
    fortune,
    subFortunes,
    lineup,
    isShared: true,
    drawnAt: null,
  };
}

/**
 * ベースURLに ?r=<encoded> を付与した共有用リザルトURLを生成する。
 */
export function buildResultShareUrl(baseUrl, result, settings) {
  const encoded = encodeResultParam(result, settings);
  try {
    const parsed = new URL(baseUrl);
    parsed.searchParams.set('r', encoded);
    parsed.hash = '';
    return parsed.href;
  } catch {
    const sep = String(baseUrl).includes('?') ? '&' : '?';
    return `${baseUrl}${sep}r=${encodeURIComponent(encoded)}`;
  }
}
