/**
 * 結果カード PNG 画像化モジュール（ゼロ依存）
 *
 * 1. カード内のキャラサムネイルを CORS 安全に事前検証（timeout 1000ms）し、
 *    成功した画像は dataURL / Image としてそのまま描画、CORS拒否・オフライン時は
 *    頭文字モノグラムフォールバックへ切り替えることで SecurityError / 欠けを防ぐ
 * 2. window.html2canvas（CDN読み込み済み）が利用可能なら結果カードDOMをキャプチャ
 * 3. オフライン・失敗時は同一デザインの Canvas 2D 高精細レンダラーへフォールバック
 */

const SERIF_STACK =
  "'Shippori Mincho', 'Hiragino Mincho ProN', 'Yu Mincho', 'Noto Serif CJK JP', 'IPAMincho', 'MS PMincho', serif";
const SANS_STACK =
  "'Noto Sans JP', -apple-system, BlinkMacSystemFont, 'Hiragino Kaku Gothic ProN', 'Noto Sans CJK JP', 'IPAGothic', 'Meiryo', sans-serif";

const FORTUNE_THEMES = {
  special: { bg: '#7E1120', border: '#E6C675', caption: '#E6C675', label: '#FFE391', msg: '#FFF6E5' },
  high: { bg: '#FFF4DF', border: '#B51D29', caption: '#5E504C', label: '#B51D29', msg: '#1F1718' },
  mid: { bg: '#FFFAF0', border: '#C89D3C', caption: '#5E504C', label: '#8F1A29', msg: '#1F1718' },
  low: { bg: '#F5EFE2', border: '#B79C64', caption: '#5E504C', label: '#5C4932', msg: '#1F1718' },
  kyo: { bg: '#EBEAEE', border: '#495266', caption: '#5E504C', label: '#2F384B', msg: '#1F1718' },
};

const SYMBOL_COLORS = {
  doubleCircle: '#B51D29',
  circle: '#9E6B12',
  triangle: '#3F4F63',
};

const RARITY_STYLES = {
  EX: { bg: '#231518', color: '#F5D374', border: '#C99A2E', thumbBg: '#231518', thumbFg: '#F5D374' },
  MR: { bg: '#9B1438', color: '#FFF9EE', border: '#D4AB4A', thumbBg: '#8B1232', thumbFg: '#FFF9EE' },
  UR閃: { bg: '#E53935', color: '#FFFFFF', border: null, thumbBg: '#E53935', thumbFg: '#FFFFFF', rainbow: true },
  UR: { bg: '#DC2626', color: '#FFFFFF', border: null, thumbBg: '#C81E1E', thumbFg: '#FFFFFF' },
  SSR: { bg: '#F2C21A', color: '#2A1D06', border: '#C6930A', thumbBg: '#EAB308', thumbFg: '#2A1D06' },
  SR: { bg: '#7A35B8', color: '#FFFFFF', border: null, thumbBg: '#6C2BA8', thumbFg: '#FFFFFF' },
  R: { bg: '#56C2F0', color: '#0B2E45', border: '#2B9ED2', thumbBg: '#56C2F0', thumbFg: '#0B2E45' },
};

function createRainbowGradient(ctx, x, y, w, h) {
  const grad = ctx.createLinearGradient(x, y, x + w, y + h);
  grad.addColorStop(0.0, '#E53935');
  grad.addColorStop(0.22, '#FB8C00');
  grad.addColorStop(0.42, '#EAB308');
  grad.addColorStop(0.62, '#22C55E');
  grad.addColorStop(0.8, '#2563EB');
  grad.addColorStop(1.0, '#9333EA');
  return grad;
}

/**
 * スマホ / タブレット等のモバイル環境かを判定する。
 */
export function isMobileDevice() {
  if (typeof navigator === 'undefined') {
    return false;
  }
  const ua = navigator.userAgent || '';
  const isIOS =
    /iPad|iPhone|iPod/.test(ua) ||
    (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
  const isAndroid = /Android/i.test(ua);
  const isCoarsePointer =
    typeof window !== 'undefined' &&
    window.matchMedia?.('(pointer: coarse)').matches &&
    window.innerWidth <= 900;
  return isIOS || isAndroid || isCoarsePointer;
}

async function waitForFontsReady(timeoutMs = 1200) {
  if (!document.fonts?.ready) {
    return;
  }
  let timer = null;
  try {
    await Promise.race([
      document.fonts.ready,
      new Promise((resolve) => {
        timer = setTimeout(resolve, timeoutMs);
      }),
    ]);
  } catch {
    // フォント待機失敗時はシステムフォントで続行
  } finally {
    if (timer) {
      clearTimeout(timer);
    }
  }
}

function getInitialChar(name) {
  const cleaned = String(name ?? '').trim();
  const match = cleaned.replace(/^[^A-Za-z0-9\u3040-\u30ff\u3400-\u9fff]+/, '');
  return [...(match || cleaned || '?')][0] || '?';
}

/**
 * 画像URLをCORS安全に読み込むための候補URLリストを返す。
 * 外部 http/https URL かつプロキシ設定がある場合は [プロキシURL, 元URL] の順で試行する。
 */
export function buildCorsImageCandidates(rawUrl, proxyTemplate = '') {
  const url = String(rawUrl ?? '').trim();
  if (!url || url.startsWith('data:')) {
    return [];
  }
  const candidates = [];
  let isExternalHttp = false;
  try {
    const baseOrigin = typeof window !== 'undefined' ? window.location?.origin : undefined;
    const parsed = baseOrigin ? new URL(url, baseOrigin) : new URL(url);
    isExternalHttp =
      (parsed.protocol === 'https:' || parsed.protocol === 'http:') &&
      (!baseOrigin || parsed.origin !== baseOrigin);
  } catch {
    isExternalHttp = false;
  }

  if (isExternalHttp && proxyTemplate && proxyTemplate.includes('{url}')) {
    candidates.push(proxyTemplate.replace('{url}', encodeURIComponent(url)));
  }
  candidates.push(url);
  return candidates;
}

function tryLoadCorsImageOnce(candidateUrl, timeoutMs = 5000) {
  return new Promise((resolve) => {
    if (!candidateUrl || typeof Image === 'undefined') {
      resolve(null);
      return;
    }
    const img = new Image();
    img.crossOrigin = 'anonymous';
    img.referrerPolicy = 'no-referrer';
    let settled = false;
    const done = (val) => {
      if (settled) return;
      settled = true;
      clearTimeout(timer);
      resolve(val);
    };
    const timer = setTimeout(() => done(null), timeoutMs);

    img.onload = () => {
      try {
        if (img.naturalWidth <= 0 || img.naturalHeight <= 0) {
          done(null);
          return;
        }
        const c = document.createElement('canvas');
        c.width = img.naturalWidth;
        c.height = img.naturalHeight;
        const cctx = c.getContext('2d');
        cctx.drawImage(img, 0, 0);
        const dataUrl = c.toDataURL('image/png');
        done({ img, dataUrl });
      } catch {
        // CORS汚染などで toDataURL 不可の場合はフォールバック
        done(null);
      }
    };
    img.onerror = () => done(null);
    img.src = candidateUrl;
  });
}

async function loadSingleCorsImage(url, { proxyTemplate = '', timeoutMs = 5000 } = {}) {
  const candidates = buildCorsImageCandidates(url, proxyTemplate);
  for (const candidate of candidates) {
    const loaded = await tryLoadCorsImageOnce(candidate, timeoutMs);
    if (loaded) {
      return loaded;
    }
  }
  return null;
}

/**
 * 結果カードに含まれるキャラ画像URLをCORS安全に事前取得する。
 * 返却 Map の値: { img, dataUrl }（失敗したURLは含まれない）。
 */
async function loadCorsImageDataMap(lineup = [], options = {}) {
  const uniqueUrls = [...new Set(lineup.map((ch) => ch?.image).filter(Boolean))];
  const map = new Map();
  if (uniqueUrls.length === 0) {
    return map;
  }
  const results = await Promise.all(
    uniqueUrls.map(async (url) => ({
      url,
      data: await loadSingleCorsImage(url, options),
    })),
  );
  for (const { url, data } of results) {
    if (data) {
      map.set(url, data);
    }
  }
  return map;
}

function canvasToBlob(canvas) {
  return new Promise((resolve) => {
    if (typeof canvas.toBlob === 'function') {
      canvas.toBlob((blob) => resolve(blob), 'image/png');
    } else {
      resolve(null);
    }
  });
}

function sanitizeFilenamePart(value) {
  return String(value || 'result')
    .trim()
    .replace(/[\\/:*?"<>|\s]+/g, '_');
}

function drawRoundedRect(ctx, x, y, w, h, r) {
  const radius = Math.min(r, w / 2, h / 2);
  ctx.beginPath();
  ctx.moveTo(x + radius, y);
  ctx.arcTo(x + w, y, x + w, y + h, radius);
  ctx.arcTo(x + w, y + h, x, y + h, radius);
  ctx.arcTo(x, y + h, x, y, radius);
  ctx.arcTo(x, y, x + w, y, radius);
  ctx.closePath();
}

function fitText(ctx, text, maxWidth) {
  const str = String(text ?? '');
  if (ctx.measureText(str).width <= maxWidth) {
    return str;
  }
  const ellipsis = '…';
  let out = '';
  for (const ch of str) {
    if (ctx.measureText(out + ch + ellipsis).width > maxWidth) {
      break;
    }
    out += ch;
  }
  return out + ellipsis;
}

function wrapTextLines(ctx, text, maxWidth, maxLines = 2) {
  const chars = [...String(text ?? '')];
  const lines = [];
  let current = '';

  for (let i = 0; i < chars.length; i += 1) {
    const ch = chars[i];
    const test = current + ch;
    if (current && ctx.measureText(test).width > maxWidth) {
      lines.push(current);
      if (lines.length === maxLines - 1) {
        const rest = chars.slice(i).join('');
        lines.push(fitText(ctx, rest, maxWidth));
        return lines;
      }
      current = ch;
    } else {
      current = test;
    }
  }
  if (current) {
    lines.push(current);
  }
  return lines;
}

function drawCornerOrnament(ctx, x, y, sx, sy) {
  ctx.save();
  ctx.translate(x, y);
  ctx.scale(sx, sy);
  ctx.fillStyle = '#C99A2E';
  ctx.fillRect(0, 0, 16, 3);
  ctx.fillRect(0, 0, 3, 16);
  ctx.fillStyle = '#A91D3A';
  ctx.fillRect(5, 5, 7, 2);
  ctx.fillRect(5, 5, 2, 7);
  ctx.restore();
}

function drawStampSeal(ctx, x, y, size, text = '開運') {
  const chars = [...text];
  ctx.save();
  drawRoundedRect(ctx, x, y, size, size, 4);
  ctx.fillStyle = '#FAF5EA';
  ctx.fill();
  ctx.lineWidth = 2;
  ctx.strokeStyle = '#B51D29';
  ctx.stroke();

  drawRoundedRect(ctx, x + 3, y + 3, size - 6, size - 6, 2);
  ctx.lineWidth = 0.8;
  ctx.strokeStyle = '#B51D29';
  ctx.stroke();

  ctx.fillStyle = '#B51D29';
  ctx.font = `800 11px ${SERIF_STACK}`;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(chars[0] || '', x + size / 2, y + size * 0.34);
  ctx.fillText(chars[1] || '', x + size / 2, y + size * 0.7);
  ctx.restore();
}

function drawThumb(ctx, ch, x, y, size, corsMap, rStyle, isLead) {
  ctx.save();
  drawRoundedRect(ctx, x, y, size, size, 6);
  ctx.clip();

  const loaded = ch?.image ? corsMap?.get(ch.image) : null;
  if (loaded?.img) {
    const iw = loaded.img.naturalWidth;
    const ih = loaded.img.naturalHeight;
    const scale = Math.max(size / iw, size / ih);
    const dw = iw * scale;
    const dh = ih * scale;
    ctx.drawImage(loaded.img, x + (size - dw) / 2, y, dw, dh);
  } else {
    ctx.fillStyle = rStyle.rainbow
      ? createRainbowGradient(ctx, x, y, size, size)
      : rStyle.thumbBg || '#7C6858';
    ctx.fillRect(x, y, size, size);
    ctx.fillStyle = rStyle.thumbFg || '#FFF9EE';
    ctx.font = `800 ${isLead ? 15 : 13}px ${SERIF_STACK}`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    if (rStyle.rainbow) {
      ctx.shadowColor = 'rgba(0, 0, 0, 0.55)';
      ctx.shadowBlur = 2;
      ctx.shadowOffsetY = 1;
    }
    ctx.fillText(getInitialChar(ch?.name), x + size / 2, y + size / 2 + 0.5);
    ctx.shadowColor = 'transparent';
    ctx.shadowBlur = 0;
    ctx.shadowOffsetY = 0;
  }
  ctx.restore();

  ctx.save();
  drawRoundedRect(ctx, x, y, size, size, 6);
  ctx.lineWidth = 1;
  ctx.strokeStyle = isLead ? '#C89D3C' : '#DECDA5';
  ctx.stroke();
  ctx.restore();
}

/**
 * html2canvas 非対応・オフライン環境向けの Canvas 2D 高精細カードレンダラー
 */
function renderResultCardToCanvas(
  result,
  settings,
  { backgroundColor = '#1B1214', scale = 2, corsMap = new Map() } = {},
) {
  const width = 390;
  const outerPad = 10;
  const innerPadX = 10;
  const innerTop = 12;
  const innerX = outerPad;
  const innerW = width - outerPad * 2;
  const contentX = innerX + innerPadX;
  const contentW = innerW - innerPadX * 2;

  const lineup = result.lineup || [];
  const subFortunes = result.subFortunes || [];
  const isOddLineup = lineup.length % 2 === 1;
  const pairItemsCount = isOddLineup ? Math.max(lineup.length - 1, 0) : lineup.length;
  const pairRows = Math.ceil(pairItemsCount / 2);

  const headerH = 40;
  const bannerH = 88;
  const subH = 48;
  const lineupHeaderH = 24;
  const leadH = isOddLineup ? 44 : 0;
  const rowH = 39;
  const rowGap = 4;
  const gridH =
    (isOddLineup ? leadH + (pairRows > 0 ? rowGap : 0) : 0) +
    pairRows * rowH +
    Math.max(pairRows - 1, 0) * rowGap;
  const footerH = 28;
  const totalInnerH =
    innerTop + headerH + 8 + bannerH + 9 + subH + 11 + lineupHeaderH + gridH + 10 + footerH + 10;
  const height = outerPad + totalInnerH + outerPad;

  const canvas = document.createElement('canvas');
  canvas.width = Math.round(width * scale);
  canvas.height = Math.round(height * scale);
  const ctx = canvas.getContext('2d');
  ctx.scale(scale, scale);

  // 外枠（墨漆）
  ctx.fillStyle = backgroundColor;
  ctx.fillRect(0, 0, width, height);
  drawRoundedRect(ctx, 1, 1, width - 2, height - 2, 16);
  ctx.fillStyle = '#1B1214';
  ctx.fill();
  ctx.lineWidth = 1.5;
  ctx.strokeStyle = '#C89D3C';
  ctx.stroke();

  // 内紙（和紙生成り）
  drawRoundedRect(ctx, innerX, outerPad, innerW, totalInnerH, 10);
  ctx.fillStyle = '#FAF5EA';
  ctx.fill();
  ctx.lineWidth = 1.5;
  ctx.strokeStyle = '#B51D29';
  ctx.stroke();

  // 四隅の和風飾り
  drawCornerOrnament(ctx, innerX + 4, outerPad + 4, 1, 1);
  drawCornerOrnament(ctx, innerX + innerW - 4, outerPad + 4, -1, 1);
  drawCornerOrnament(ctx, innerX + 4, outerPad + totalInnerH - 4, 1, -1);
  drawCornerOrnament(ctx, innerX + innerW - 4, outerPad + totalInnerH - 4, -1, -1);

  let y = outerPad + innerTop;

  // ヘッダー
  const year = settings?.year || 2027;
  ctx.textAlign = 'left';
  ctx.textBaseline = 'top';
  ctx.fillStyle = '#B51D29';
  ctx.font = `700 10px ${SANS_STACK}`;
  ctx.fillText(`${year} 新春吉凶`, contentX + 12, y + 2);

  ctx.fillStyle = '#1F1718';
  ctx.font = `800 15px ${SERIF_STACK}`;
  ctx.fillText(fitText(ctx, settings?.appTitle || '2027 放置少女おみくじ', contentW - 60), contentX + 12, y + 15);

  drawStampSeal(ctx, contentX + contentW - 40, y + 1, 30, '開運');

  y += headerH;
  ctx.strokeStyle = '#DECDA5';
  ctx.lineWidth = 1;
  ctx.beginPath();
  ctx.moveTo(contentX + 8, y - 4);
  ctx.lineTo(contentX + contentW - 8, y - 4);
  ctx.stroke();

  // 1. 総合運（大運）
  y += 6;
  const theme = FORTUNE_THEMES[result.fortune?.theme] || FORTUNE_THEMES.mid;
  drawRoundedRect(ctx, contentX, y, contentW, bannerH, 8);
  ctx.fillStyle = theme.bg;
  ctx.fill();
  ctx.lineWidth = 1.5;
  ctx.strokeStyle = theme.border;
  ctx.stroke();

  ctx.textAlign = 'center';
  ctx.textBaseline = 'top';
  ctx.fillStyle = theme.caption;
  ctx.font = `700 10px ${SANS_STACK}`;
  ctx.fillText('総合運', width / 2, y + 9);

  const isSpecial = result.fortune?.theme === 'special';
  ctx.fillStyle = theme.label;
  ctx.font = `800 ${isSpecial ? 30 : 33}px ${SERIF_STACK}`;
  ctx.fillText(String(result.fortune?.label || ''), width / 2, y + 23);

  ctx.fillStyle = theme.msg;
  ctx.font = `500 11px ${SANS_STACK}`;
  const msgLines = wrapTextLines(ctx, result.fortune?.message || '', contentW - 22, 2);
  msgLines.forEach((line, idx) => {
    ctx.fillText(line, width / 2, y + 61 + idx * 13);
  });

  // 2. 放置少女運勢
  y += bannerH + 9;
  const subCols = Math.min(Math.max(subFortunes.length, 1), 4);
  const subGap = 5;
  const subCellW = (contentW - subGap * (subCols - 1)) / subCols;
  subFortunes.forEach((item, idx) => {
    const col = idx % subCols;
    const sx = contentX + col * (subCellW + subGap);
    drawRoundedRect(ctx, sx, y, subCellW, subH, 7);
    ctx.fillStyle = '#F3EAD6';
    ctx.fill();
    ctx.lineWidth = 1;
    ctx.strokeStyle = '#DECDA5';
    ctx.stroke();

    ctx.textAlign = 'center';
    ctx.textBaseline = 'top';
    ctx.fillStyle = '#1F1718';
    ctx.font = `700 9.5px ${SANS_STACK}`;
    ctx.fillText(fitText(ctx, item.label || item.shortLabel || '', subCellW - 6), sx + subCellW / 2, y + 8);

    ctx.fillStyle = SYMBOL_COLORS[item.symbolId] || '#1F1718';
    ctx.font = `800 18px ${SERIF_STACK}`;
    ctx.fillText(String(item.symbol || ''), sx + subCellW / 2, y + 23);
  });

  // 3. 開運副将（おすすめ副将）
  y += subH + 11;
  ctx.save();
  ctx.setLineDash([4, 3]);
  ctx.strokeStyle = '#C89D3C';
  ctx.lineWidth = 1;
  ctx.beginPath();
  ctx.moveTo(contentX, y - 5);
  ctx.lineTo(contentX + contentW, y - 5);
  ctx.stroke();
  ctx.restore();

  ctx.textAlign = 'left';
  ctx.textBaseline = 'middle';
  ctx.fillStyle = '#1F1718';
  ctx.font = `800 13px ${SERIF_STACK}`;
  ctx.fillText(`${year}年の開運副将`, contentX, y + 10);

  const countLabel = `おすすめ副将 ${lineup.length}人`;
  ctx.font = `700 10px ${SANS_STACK}`;
  const pillW = ctx.measureText(countLabel).width + 16;
  drawRoundedRect(ctx, contentX + contentW - pillW, y + 1, pillW, 18, 9);
  ctx.fillStyle = '#FFFAF0';
  ctx.fill();
  ctx.lineWidth = 1;
  ctx.strokeStyle = '#DECDA5';
  ctx.stroke();
  ctx.textAlign = 'center';
  ctx.fillStyle = '#B51D29';
  ctx.fillText(countLabel, contentX + contentW - pillW / 2, y + 10);

  y += lineupHeaderH;

  const drawCharBadge = (ch, bx, by, bw, bh, isLead) => {
    drawRoundedRect(ctx, bx, by, bw, bh, 7);
    ctx.fillStyle = isLead ? '#FFF8EA' : '#FFFDF8';
    ctx.fill();
    ctx.lineWidth = isLead ? 1.5 : 1;
    ctx.strokeStyle = isLead ? '#C89D3C' : '#DECDA5';
    ctx.stroke();

    const meta = settings?.rarityMeta?.[ch.rarity];
    const rarityLabel = meta?.display || ch.rarity || '';
    const rStyle = RARITY_STYLES[ch.rarity] || {
      bg: '#3B2F31',
      color: '#FFFFFF',
      border: null,
      thumbBg: '#505964',
      thumbFg: '#FFFFFF',
    };

    const thumbSize = isLead ? 36 : 30;
    const padX = isLead ? 8 : 5;
    const thumbX = bx + padX;
    const thumbY = by + (bh - thumbSize) / 2;
    drawThumb(ctx, ch, thumbX, thumbY, thumbSize, corsMap, rStyle, isLead);

    if (isLead) {
      const tagW = 32;
      const tagH = 19;
      const tagX = thumbX + thumbSize + 7;
      const tagY = by + (bh - tagH) / 2;
      drawRoundedRect(ctx, tagX, tagY, tagW, tagH, 4);
      ctx.fillStyle = rStyle.rainbow
        ? createRainbowGradient(ctx, tagX, tagY, tagW, tagH)
        : rStyle.bg;
      ctx.fill();
      if (rStyle.border) {
        ctx.lineWidth = 1;
        ctx.strokeStyle = rStyle.border;
        ctx.stroke();
      }
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillStyle = rStyle.color;
      ctx.font = `700 9.5px ${SANS_STACK}`;
      if (rStyle.rainbow) {
        ctx.shadowColor = 'rgba(0, 0, 0, 0.55)';
        ctx.shadowBlur = 2;
        ctx.shadowOffsetY = 1;
      }
      ctx.fillText(rarityLabel, tagX + tagW / 2, tagY + tagH / 2 + 0.5);
      ctx.shadowColor = 'transparent';
      ctx.shadowBlur = 0;
      ctx.shadowOffsetY = 0;

      const leadPillW = 32;
      const leadPillH = 17;
      const leadPillX = bx + bw - leadPillW - 8;
      const leadPillY = by + (bh - leadPillH) / 2;
      drawRoundedRect(ctx, leadPillX, leadPillY, leadPillW, leadPillH, 4);
      ctx.fillStyle = '#F6E4B4';
      ctx.fill();
      ctx.fillStyle = '#7C5611';
      ctx.font = `700 9px ${SANS_STACK}`;
      ctx.fillText('筆頭', leadPillX + leadPillW / 2, leadPillY + leadPillH / 2 + 0.5);

      const nameX = tagX + tagW + 7;
      const nameMaxW = leadPillX - nameX - 6;
      ctx.textAlign = 'left';
      ctx.textBaseline = 'middle';
      ctx.fillStyle = '#1F1718';
      ctx.font = `800 14px ${SERIF_STACK}`;
      ctx.fillText(fitText(ctx, ch.name || '', nameMaxW), nameX, by + bh / 2 + 0.5);
      return;
    }

    // 2列バッジ（上段: レアリティタグ、下段: キャラ名）
    const metaX = thumbX + thumbSize + 6;
    const metaW = bw - (metaX - bx) - 6;
    ctx.font = `700 8.5px ${SANS_STACK}`;
    const tagWidth = Math.max(28, ctx.measureText(rarityLabel).width + 8);
    const tagH = 14;
    const tagY = by + 5;
    drawRoundedRect(ctx, metaX, tagY, tagWidth, tagH, 3);
    ctx.fillStyle = rStyle.rainbow
      ? createRainbowGradient(ctx, metaX, tagY, tagWidth, tagH)
      : rStyle.bg;
    ctx.fill();
    if (rStyle.border) {
      ctx.lineWidth = 1;
      ctx.strokeStyle = rStyle.border;
      ctx.stroke();
    }
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillStyle = rStyle.color;
    if (rStyle.rainbow) {
      ctx.shadowColor = 'rgba(0, 0, 0, 0.55)';
      ctx.shadowBlur = 2;
      ctx.shadowOffsetY = 1;
    }
    ctx.fillText(rarityLabel, metaX + tagWidth / 2, tagY + tagH / 2 + 0.5);
    ctx.shadowColor = 'transparent';
    ctx.shadowBlur = 0;
    ctx.shadowOffsetY = 0;

    ctx.textAlign = 'left';
    ctx.textBaseline = 'top';
    ctx.fillStyle = '#1F1718';
    ctx.font = `700 11.5px ${SANS_STACK}`;
    ctx.fillText(fitText(ctx, ch.name || '', metaW), metaX, tagY + tagH + 2);
  };

  let startIdx = 0;
  if (isOddLineup && lineup.length > 0) {
    drawCharBadge(lineup[0], contentX, y, contentW, leadH, true);
    y += leadH + (pairRows > 0 ? rowGap : 0);
    startIdx = 1;
  }

  const colGap = 4;
  const colW = (contentW - colGap) / 2;
  for (let i = startIdx; i < lineup.length; i += 1) {
    const localIdx = i - startIdx;
    const row = Math.floor(localIdx / 2);
    const col = localIdx % 2;
    const bx = contentX + col * (colW + colGap);
    const by = y + row * (rowH + rowGap);
    drawCharBadge(lineup[i], bx, by, colW, rowH, false);
  }

  // フッター
  const footerY = outerPad + totalInnerH - footerH;
  ctx.strokeStyle = '#DECDA5';
  ctx.lineWidth = 1;
  ctx.beginPath();
  ctx.moveTo(contentX + 8, footerY);
  ctx.lineTo(contentX + contentW - 8, footerY);
  ctx.stroke();

  ctx.textAlign = 'left';
  ctx.textBaseline = 'middle';
  ctx.fillStyle = '#B51D29';
  ctx.font = `700 10.5px ${SANS_STACK}`;
  ctx.fillText(settings?.hashtag || '#放置占い', contentX + 12, footerY + footerH / 2);

  return canvas;
}

/**
 * 結果カード DOM を PNG 画像化する。
 */
export async function exportResultCardImage(element, options = {}) {
  if (!element) {
    throw new Error('画像化する結果カードが見つかりませんでした。');
  }

  const {
    result = null,
    settings = null,
    filePrefix = 'hcsj_omikuji_2027',
    fortuneLabel = 'result',
    backgroundColor = '#1B1214',
    corsImageProxy = settings?.exportImage?.corsImageProxy || '',
    imageTimeoutMs = settings?.exportImage?.imageTimeoutMs || 5000,
  } = options;

  await waitForFontsReady(1200);
  const corsMap = await loadCorsImageDataMap(result?.lineup || [], {
    proxyTemplate: corsImageProxy,
    timeoutMs: imageTimeoutMs,
  });

  const dpr = typeof window !== 'undefined' ? window.devicePixelRatio || 2 : 2;
  const scale = Math.min(Math.max(dpr, 2), 3);

  let canvas = null;
  let engine = 'html2canvas';

  if (typeof window !== 'undefined' && typeof window.html2canvas === 'function') {
    try {
      canvas = await window.html2canvas(element, {
        scale,
        backgroundColor,
        useCORS: true,
        allowTaint: false,
        logging: false,
        scrollX: 0,
        scrollY: -window.scrollY,
        ignoreElements: (el) => el.hasAttribute?.('data-html2canvas-ignore'),
        onclone: (clonedDoc) => {
          clonedDoc.querySelectorAll('img.char-thumb').forEach((imgEl) => {
            const rawSrc = imgEl.getAttribute('src') || '';
            const loaded = corsMap.get(rawSrc);
            const wrap = imgEl.closest('.char-thumb-wrap');
            if (loaded?.dataUrl) {
              imgEl.removeAttribute('loading');
              imgEl.removeAttribute('srcset');
              imgEl.removeAttribute('referrerpolicy');
              imgEl.removeAttribute('crossorigin');
              imgEl.setAttribute('src', loaded.dataUrl);
              if (wrap) {
                wrap.classList.remove('is-fallback');
              }
            } else if (wrap) {
              wrap.classList.add('is-fallback');
              imgEl.remove();
            }
          });
        },
      });
    } catch (error) {
      console.warn('html2canvas でのキャプチャに失敗したため、Canvas 2D フォールバックを使用します:', error);
      canvas = null;
    }
  }

  if (!canvas) {
    if (!result) {
      throw new Error('画像生成エンジンを利用できませんでした。');
    }
    engine = 'canvas-fallback';
    canvas = renderResultCardToCanvas(result, settings, { backgroundColor, scale, corsMap });
  }

  const dataUrl = canvas.toDataURL('image/png');
  const blob = await canvasToBlob(canvas);
  const filename = `${filePrefix}_${sanitizeFilenamePart(fortuneLabel)}.png`;
  const file =
    blob && typeof File === 'function'
      ? new File([blob], filename, { type: 'image/png' })
      : null;

  return { dataUrl, blob, file, filename, engine };
}

/**
 * PNG画像のダウンロードを開始する。
 */
export function triggerDownload(dataUrl, filename) {
  const link = document.createElement('a');
  link.href = dataUrl;
  link.download = filename;
  link.rel = 'noopener';
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
}

/**
 * Web Share API でファイル共有が可能かを返す。
 */
export function canShareImageFile(file) {
  return Boolean(
    file &&
      typeof navigator !== 'undefined' &&
      typeof navigator.share === 'function' &&
      typeof navigator.canShare === 'function' &&
      navigator.canShare({ files: [file] }),
  );
}
