import {
  cornerOrnamentSvg,
  externalArrowSvg,
  stampSealSvg,
} from './icons.js?v=20261231a';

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
 * 画像URLとして安全な https/http URL か検証する。
 */
function safeImageUrl(rawUrl) {
  if (!rawUrl) {
    return null;
  }
  try {
    const parsed = new URL(String(rawUrl));
    if (parsed.protocol === 'https:' || parsed.protocol === 'http:') {
      return parsed.href;
    }
  } catch {
    // 無効URLは null 扱い（フォールバック表示）
  }
  return null;
}

/**
 * フォールバック頭文字（絵文字・記号・中黒を避け視認性の高い1文字を返す）
 */
function getInitialChar(name) {
  const cleaned = String(name ?? '').trim();
  const match = cleaned.replace(/^[^A-Za-z0-9\u3040-\u30ff\u3400-\u9fff]+/, '');
  return [...(match || cleaned || '?')][0] || '?';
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
      const imageUrl = safeImageUrl(ch.image);
      const thumbSize = isLead ? 36 : 30;
      const initial = getInitialChar(ch.name);

      const thumbHtml = imageUrl
        ? `
            <span class="char-thumb-wrap" data-rarity="${escapeHtml(ch.rarity)}" data-initial="${escapeHtml(initial)}">
              <img
                class="char-thumb"
                src="${escapeHtml(imageUrl)}"
                alt=""
                width="${thumbSize}"
                height="${thumbSize}"
                loading="eager"
                decoding="async"
                referrerpolicy="no-referrer"
              />
              <span class="char-thumb-fallback" aria-hidden="true">${escapeHtml(initial)}</span>
            </span>
          `
        : `
            <span class="char-thumb-wrap is-fallback" data-rarity="${escapeHtml(ch.rarity)}" data-initial="${escapeHtml(initial)}">
              <span class="char-thumb-fallback" aria-hidden="true">${escapeHtml(initial)}</span>
            </span>
          `;

      if (isLead) {
        return `
          <li class="${itemClass}">
            <a
              class="char-badge"
              href="${escapeHtml(url)}"
              target="_blank"
              rel="noopener noreferrer"
              aria-label="${escapeHtml(rarityLabel)} ${escapeHtml(ch.name)} のGame8攻略ページを開く"
            >
              ${thumbHtml}
              <span class="rarity-tag" data-rarity="${escapeHtml(ch.rarity)}">${escapeHtml(rarityLabel)}</span>
              <span class="char-name">${escapeHtml(ch.name)}</span>
              <span class="lead-pill">筆頭</span>
              <span class="char-ext-icon" data-html2canvas-ignore="true" aria-hidden="true">${externalArrowSvg()}</span>
            </a>
          </li>
        `;
      }

      return `
        <li class="${itemClass}">
          <a
            class="char-badge"
            href="${escapeHtml(url)}"
            target="_blank"
            rel="noopener noreferrer"
            aria-label="${escapeHtml(rarityLabel)} ${escapeHtml(ch.name)} のGame8攻略ページを開く"
          >
            ${thumbHtml}
            <span class="char-meta">
              <span class="char-meta-top">
                <span class="rarity-tag" data-rarity="${escapeHtml(ch.rarity)}">${escapeHtml(rarityLabel)}</span>
              </span>
              <span class="char-name">${escapeHtml(ch.name)}</span>
            </span>
            <span class="char-ext-icon" data-html2canvas-ignore="true" aria-hidden="true">${externalArrowSvg()}</span>
          </a>
        </li>
      `;
    })
    .join('');

  const themeClass = `fortune-banner--${escapeHtml(fortune.theme || 'mid')}`;
  const isSpecial = fortune.theme === 'special';
  const artwork = isSpecial ? fortune.artwork : null;
  const artPrimaryUrl = artwork ? safeImageUrl(artwork.image) : null;
  const artFallbackUrl = artwork ? safeImageUrl(artwork.fallbackImage) : null;
  const hasArtwork = Boolean(artPrimaryUrl || artFallbackUrl);
  const initialArtUrl = artPrimaryUrl || artFallbackUrl;
  const artworkLinkUrl = artwork ? safeExternalUrl(artwork.url) : '';
  const initialArtClass = artPrimaryUrl
    ? 'fortune-special-art-img fortune-special-art-img--crop'
    : 'fortune-special-art-img fortune-special-art-img--square';

  const fortuneBannerHtml = isSpecial
    ? `
      <div class="fortune-banner ${themeClass}${hasArtwork ? ' fortune-banner--with-art' : ''}">
        ${
          hasArtwork
            ? `
              <a
                class="fortune-special-art"
                href="${escapeHtml(artworkLinkUrl)}"
                target="_blank"
                rel="noopener noreferrer"
                aria-label="${escapeHtml(artwork.name || '［お正月］張角')} のGame8攻略ページを開く"
              >
                <img
                  class="${initialArtClass}"
                  src="${escapeHtml(initialArtUrl)}"
                  ${artPrimaryUrl && artFallbackUrl ? `data-fallback-src="${escapeHtml(artFallbackUrl)}"` : ''}
                  alt="${escapeHtml(artwork.name || '［お正月］張角')}"
                  loading="eager"
                  decoding="async"
                  referrerpolicy="no-referrer"
                />
                <span class="fortune-special-art-caption">${escapeHtml(artwork.name || '［お正月］張角')}</span>
              </a>
            `
            : ''
        }
        <div class="fortune-special-body">
          <span class="fortune-rare-badge">${escapeHtml(fortune.badge || '★ 激レア 1% ★')}</span>
          <p class="fortune-label">${escapeHtml(fortune.label)}</p>
          ${fortune.quote ? `<p class="fortune-quote">${escapeHtml(fortune.quote)}</p>` : ''}
          <p class="fortune-message">${escapeHtml(fortune.message)}</p>
        </div>
      </div>
    `
    : `
      <div class="fortune-banner ${themeClass}">
        <span class="fortune-caption">総合運</span>
        <p class="fortune-label">${escapeHtml(fortune.label)}</p>
        <p class="fortune-message">${escapeHtml(fortune.message)}</p>
      </div>
    `;

  const hashtag = settings.hashtag || '#放置占い2027';
  const year = settings.year || 2027;

  container.classList.toggle('result-card--special', isSpecial);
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
        <div class="card-seal">${stampSealSvg(fortune.sealText || '開運')}</div>
      </header>

      ${fortuneBannerHtml}

      <div class="sub-fortunes" style="--sub-fortune-cols: ${subCols};" role="group" aria-label="放置少女運勢">
        ${subFortuneHtml}
      </div>

      <section class="lineup-section" aria-label="${escapeHtml(year)}年の開運副将">
        <div class="lineup-header">
          <h3 class="lineup-title">${escapeHtml(year)}年の開運副将</h3>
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

  // 特別アートワークの読み込み失敗時は Game8 スクエアアイコンへ、さらに失敗時は非表示へ切替
  const specialImg = container.querySelector('img.fortune-special-art-img');
  if (specialImg) {
    const specialLink = specialImg.closest('.fortune-special-art');
    const banner = specialImg.closest('.fortune-banner');
    specialImg.addEventListener('error', () => {
      const fallbackSrc = specialImg.dataset.fallbackSrc || '';
      if (fallbackSrc && !specialImg.dataset.fallbackApplied) {
        specialImg.dataset.fallbackApplied = '1';
        specialImg.classList.remove('fortune-special-art-img--crop');
        specialImg.classList.add('fortune-special-art-img--square');
        specialImg.src = fallbackSrc;
        return;
      }
      if (specialLink) {
        specialLink.hidden = true;
      }
      banner?.classList.remove('fortune-banner--with-art');
    });
  }

  // 画像読み込み失敗時（オフライン等）は頭文字フォールバック表示へ安全に切り替える
  container.querySelectorAll('img.char-thumb').forEach((img) => {
    const wrap = img.closest('.char-thumb-wrap');
    if (!wrap) {
      return;
    }
    const markFallback = () => {
      wrap.classList.add('is-fallback');
    };
    const markLoaded = () => {
      if (img.naturalWidth > 0) {
        wrap.classList.remove('is-fallback');
        wrap.classList.add('is-loaded');
      } else {
        markFallback();
      }
    };
    img.addEventListener('error', markFallback, { once: true });
    img.addEventListener('load', markLoaded, { once: true });
    if (img.complete) {
      if (img.naturalWidth > 0) {
        markLoaded();
      } else {
        markFallback();
      }
    }
  });
}
