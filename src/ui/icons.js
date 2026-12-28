/**
 * カスタムSVGアイコン・和風装飾アセット
 */

export function omikujiCylinderSvg({ stickOut = false } = {}) {
  const stickClass = stickOut ? 'omikuji-stick omikuji-stick--out' : 'omikuji-stick';
  return `
    <svg class="omikuji-svg" viewBox="0 0 180 220" width="180" height="220" xmlns="http://www.w3.org/2000/svg" focusable="false">
      <!-- 背後のみくじ棒（演出時に飛び出す） -->
      <g class="${stickClass}">
        <rect x="83" y="24" width="14" height="92" rx="3" fill="#F2E2BA" stroke="#9B7523" stroke-width="1.5"/>
        <rect x="83" y="24" width="14" height="18" rx="3" fill="#C41E30"/>
        <rect x="88" y="52" width="4" height="6" rx="1" fill="#2A1B1C"/>
        <rect x="88" y="63" width="4" height="6" rx="1" fill="#2A1B1C"/>
        <rect x="88" y="74" width="4" height="6" rx="1" fill="#2A1B1C"/>
      </g>

      <!-- おみくじ筒本体（六角漆塗り＋金帯） -->
      <g class="omikuji-body">
        <!-- 上部蓋の裏側 -->
        <polygon points="90,56 126,68 126,82 90,94 54,82 54,68" fill="#1E1113" stroke="#C99A2E" stroke-width="2"/>
        <!-- 穴 -->
        <ellipse cx="90" cy="73" rx="11" ry="4.5" fill="#0B0607" stroke="#A67D24" stroke-width="1"/>

        <!-- 左側面 -->
        <polygon points="54,82 72,88 72,188 54,180" fill="#2E1619" stroke="#C99A2E" stroke-width="1.2"/>
        <!-- 中央側面（朱漆グラデーション相当の明面） -->
        <polygon points="72,88 108,88 108,188 72,188" fill="#8E1924" stroke="#C99A2E" stroke-width="1.2"/>
        <!-- 右側面 -->
        <polygon points="108,88 126,82 126,180 108,188" fill="#5A1017" stroke="#C99A2E" stroke-width="1.2"/>

        <!-- 上段の金帯 -->
        <polygon points="54,96 72,102 108,102 126,96 126,105 108,111 72,111 54,105" fill="#D4AB4A"/>
        <!-- 下段の金帯 -->
        <polygon points="54,164 72,170 108,170 126,164 126,173 108,179 72,179 54,173" fill="#D4AB4A"/>

        <!-- 中央の白札（御神籤） -->
        <rect x="78" y="117" width="24" height="46" rx="2" fill="#FAF5EA" stroke="#C99A2E" stroke-width="1.2"/>
        <text x="90" y="131" text-anchor="middle" fill="#1E1415" font-size="11" font-family="'Shippori Mincho', serif" font-weight="700">御</text>
        <text x="90" y="144" text-anchor="middle" fill="#1E1415" font-size="11" font-family="'Shippori Mincho', serif" font-weight="700">神</text>
        <text x="90" y="157" text-anchor="middle" fill="#B51D29" font-size="11" font-family="'Shippori Mincho', serif" font-weight="700">籤</text>

        <!-- 台座のハイライト -->
        <polygon points="54,180 72,188 108,188 126,180 129,185 109,195 71,195 51,185" fill="#B88B2E"/>
      </g>

      <!-- 金色の飾り線 -->
      <circle cx="38" cy="112" r="2.2" fill="#E3C167" opacity="0.8"/>
      <circle cx="144" cy="96" r="2.6" fill="#E3C167" opacity="0.75"/>
      <circle cx="148" cy="156" r="1.8" fill="#D9434F" opacity="0.7"/>
      <circle cx="34" cy="150" r="1.8" fill="#F2E2BA" opacity="0.65"/>
    </svg>
  `;
}

export function cornerOrnamentSvg() {
  return `
    <svg viewBox="0 0 24 24" width="20" height="20" xmlns="http://www.w3.org/2000/svg" focusable="false">
      <path d="M2 2H18V5H5V18H2V2Z" fill="#C99A2E"/>
      <path d="M7 7H14V9H9V14H7V7Z" fill="#A91D3A"/>
    </svg>
  `;
}

export function stampSealSvg(text = '開運') {
  const chars = [...text];
  return `
    <svg viewBox="0 0 36 36" width="32" height="32" xmlns="http://www.w3.org/2000/svg" focusable="false" aria-hidden="true">
      <rect x="2" y="2" width="32" height="32" rx="4" fill="#FAF5EA" stroke="#B51D29" stroke-width="2.2"/>
      <rect x="5" y="5" width="26" height="26" rx="2" fill="none" stroke="#B51D29" stroke-width="0.9"/>
      <text x="18" y="16.5" text-anchor="middle" fill="#B51D29" font-size="11.5" font-family="'Shippori Mincho', serif" font-weight="800">${chars[0] || ''}</text>
      <text x="18" y="29" text-anchor="middle" fill="#B51D29" font-size="11.5" font-family="'Shippori Mincho', serif" font-weight="800">${chars[1] || ''}</text>
    </svg>
  `;
}

export function xLogoSvg() {
  return `
    <svg viewBox="0 0 24 24" width="16" height="16" fill="currentColor" xmlns="http://www.w3.org/2000/svg" focusable="false">
      <path d="M18.244 2.25h3.308l-7.227 8.26 8.502 11.24H16.17l-5.214-6.817L4.99 21.75H1.68l7.73-8.835L1.254 2.25H8.08l4.713 6.231zm-1.161 17.52h1.833L7.084 4.126H5.117z"/>
    </svg>
  `;
}

export function downloadIconSvg() {
  return `
    <svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" xmlns="http://www.w3.org/2000/svg" focusable="false">
      <path d="M12 3v12"/>
      <path d="m7 10 5 5 5-5"/>
      <path d="M4 17v2a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2v-2"/>
    </svg>
  `;
}

export function retryIconSvg() {
  return `
    <svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" xmlns="http://www.w3.org/2000/svg" focusable="false">
      <path d="M3 12a9 9 0 1 0 3-6.7L3 8"/>
      <path d="M3 3v5h5"/>
    </svg>
  `;
}

export function externalArrowSvg() {
  return `
    <svg viewBox="0 0 16 16" width="11" height="11" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" xmlns="http://www.w3.org/2000/svg" focusable="false">
      <path d="M6 3h7v7"/>
      <path d="M13 3 5 11"/>
    </svg>
  `;
}
