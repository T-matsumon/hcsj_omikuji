import {
  cornerOrnamentSvg,
  externalArrowSvg,
  stampSealSvg,
} from './icons.js';

/**
 * HTMLエスケープ（キャラデータ差し替え時の安全性確保）
 */
function escapeHtml(value) {
  return String(value ?? '')
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;')
    .replaceAll("'", '&#39;');
}

/**
 * 外部リンクとして安全な http/https URL か検証する。
 */
function safeExternalUrl(rawUrl) {
  try {
    const parsed = new URL(String(rawUrl || ''));
    if (parsed.protocol === 'https:' || parsed.protocol === 'http:') {
      return parsed.href;
    }
  } catch {
    // 無効URLはフォールバック
  }
  return 'https://game8.jp/houchishoujo';
}

/**
 * 結果カード DOM を描画する。
 */
export function renderResultCard(container, result, settings) {
  const { fortune, subFortunes, lineup } = result;
  const subCols = Math.min(Math.max(subFortunes.length, 1), 4);
  const isOddLineup = lineup.length % 2 === 1;

  const subFortuneHtml = subFortunes
    .map(
      (item) => `
        <div class="sub-fortune-item">
          <span class="sub-fortune-name">${escapeHtml(item.label)}</span>
          <span class="sub-fortune-symbol sub-fortune-symbol--${escapeHtml(item.symbolId)}" aria-label="${escapeHtml(item.label)} ${escapeHtml(item.symbolLabel)}">${escapeHtml(item.symbol)}</span>
        </div>
      `,
    )
    .join('');

  const lineupHtml = lineup
    .map((ch, idx) => {
      const isLead = isOddLineup && idx === 0;
      const itemClass = isLead ? 'lineup-item lineup-item--lead' : 'lineup-item';
      const meta = settings.rarityMeta?.[ch.rarity];
      const rarityLabel = meta?.display || ch.rarity;
      const url = safeExternalUrl(ch.url);
      return `
        <li class="${itemClass}">
          <a
            class="char-badge"
            href="${escapeHtml(url)}"
            target="_blank"
            rel="noopener noreferrer"
            aria-label="${escapeHtml(rarityLabel)} ${escapeHtml(ch.name)} のGame8攻略ページを開く"
          >
            <span class="rarity-tag" data-rarity="${escapeHtml(ch.rarity)}">${escapeHtml(rarityLabel)}</span>
            <span class="char-name">${escapeHtml(ch.name)}</span>
            ${isLead ? '<span class="lead-pill">筆頭</span>' : ''}
            <span class="char-ext-icon" data-html2canvas-ignore="true" aria-hidden="true">${externalArrowSvg()}</span>
          </a>
        </li>
      `;
    })
    .join('');

  const themeClass = `fortune-banner--${escapeHtml(fortune.theme || 'mid')}`;
  const hashtag = settings.hashtag || '#放置占い';
  const year = settings.year || 2027;

  container.innerHTML = `
    <div class="card-inner">
      <div class="card-corner card-corner--tl" aria-hidden="true">${cornerOrnamentSvg()}</div>
      <div class="card-corner card-corner--tr" aria-hidden="true">${cornerOrnamentSvg()}</div>
      <div class="card-corner card-corner--bl" aria-hidden="true">${cornerOrnamentSvg()}</div>
      <div class="card-corner card-corner--br" aria-hidden="true">${cornerOrnamentSvg()}</div>

      <header class="card-header">
        <div class="card-header-text">
          <span class="card-kicker">${escapeHtml(year)} 新春吉凶</span>
          <h2 class="card-title">${escapeHtml(settings.appTitle)}</h2>
        </div>
        <div class="card-seal">${stampSealSvg('開運')}</div>
      </header>

      <div class="fortune-banner ${themeClass}">
        <span class="fortune-caption">総合運</span>
        <p class="fortune-label">${escapeHtml(fortune.label)}</p>
        <p class="fortune-message">${escapeHtml(fortune.message)}</p>
      </div>

      <div class="sub-fortunes" style="--sub-fortune-cols: ${subCols};" role="group" aria-label="放置少女運勢">
        ${subFortuneHtml}
      </div>

      <section class="lineup-section" aria-label="${escapeHtml(year)}年の開運陣営">
        <div class="lineup-header">
          <h3 class="lineup-title">${escapeHtml(year)}年の開運陣営</h3>
          <span class="lineup-count">おすすめ副将 ${lineup.length}人</span>
        </div>
        <ul class="lineup-grid">
          ${lineupHtml}
        </ul>
      </section>

      <footer class="card-footer">
        <span class="card-hashtag">${escapeHtml(hashtag)}</span>
        <span class="card-tap-hint" data-html2canvas-ignore="true">タップでGame8攻略へ ↗</span>
      </footer>
    </div>
  `;
}
