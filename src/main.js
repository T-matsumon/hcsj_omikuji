import { settings } from '../config/settings.js?v=20261229e';
import { drawOmikuji } from './logic/lottery.js?v=20261229e';
import {
  buildResultShareUrl,
  buildTweetText,
  buildXIntentUrl,
  decodeResultParam,
  encodeResultParam,
  resolveAppUrl,
} from './logic/share.js?v=20261229e';
import {
  canShareImageFile,
  detectEnvironment,
  exportResultCardImage,
  triggerDownload,
} from './logic/imageExport.js?v=20261229e';
import {
  downloadIconSvg,
  omikujiCylinderSvg,
  retryIconSvg,
  xLogoSvg,
} from './ui/icons.js?v=20261229e';
import { renderResultCard } from './ui/render.js?v=20261229e';

const els = {
  statusScreen: document.getElementById('status-screen'),
  statusMessage: document.getElementById('status-message'),
  reloadBtn: document.getElementById('reload-btn'),
  topScreen: document.getElementById('top-screen'),
  drawingScreen: document.getElementById('drawing-screen'),
  drawingInner: document.getElementById('drawing-inner'),
  drawingLabel: document.getElementById('drawing-label'),
  resultScreen: document.getElementById('result-screen'),
  sharedBanner: document.getElementById('shared-banner'),
  appTitle: document.getElementById('app-title'),
  appSubtitle: document.getElementById('app-subtitle'),
  topVisual: document.getElementById('top-omikuji-visual'),
  drawingVisual: document.getElementById('drawing-omikuji-visual'),
  drawBtn: document.getElementById('draw-btn'),
  drawOwnBtn: document.getElementById('draw-own-btn'),
  resultCard: document.getElementById('result-card'),
  shareXBtn: document.getElementById('share-x-btn'),
  shareXIcon: document.getElementById('share-x-icon'),
  saveImageBtn: document.getElementById('save-image-btn'),
  saveImageIcon: document.getElementById('save-image-icon'),
  saveImageLabel: document.getElementById('save-image-label'),
  retryBtn: document.getElementById('retry-btn'),
  retryIcon: document.getElementById('retry-icon'),
  resultActionsRow: document.querySelector('.result-actions-row'),
  imageModal: document.getElementById('image-modal'),
  modalCloseBtn: document.getElementById('modal-close-btn'),
  modalGuide: document.getElementById('modal-guide'),
  modalSubguide: document.getElementById('modal-subguide'),
  modalPreviewImg: document.getElementById('modal-preview-img'),
  modalShareBtn: document.getElementById('modal-share-btn'),
  modalDownloadBtn: document.getElementById('modal-download-btn'),
  toast: document.getElementById('toast'),
  toastMessage: document.getElementById('toast-message'),
  toastActionBtn: document.getElementById('toast-action-btn'),
};

const state = {
  characters: [],
  currentResult: null,
  lastExport: null,
  isDrawing: false,
  isExporting: false,
  toastTimer: null,
};

function showScreen(target) {
  els.topScreen.hidden = target !== 'top';
  els.drawingScreen.hidden = target !== 'drawing';
  els.resultScreen.hidden = target !== 'result';
}

function showStatus(message, { showReload = false } = {}) {
  els.statusMessage.textContent = message;
  els.reloadBtn.hidden = !showReload;
  els.statusScreen.hidden = false;
}

function hideStatus() {
  els.statusScreen.hidden = true;
}

function showToast(message, { actionLabel = '', onAction = null, durationMs = 3600 } = {}) {
  if (state.toastTimer) {
    clearTimeout(state.toastTimer);
    state.toastTimer = null;
  }

  els.toastMessage.textContent = message;
  if (actionLabel && typeof onAction === 'function') {
    els.toastActionBtn.textContent = actionLabel;
    els.toastActionBtn.hidden = false;
    els.toastActionBtn.onclick = () => {
      onAction();
      els.toast.hidden = true;
    };
  } else {
    els.toastActionBtn.hidden = true;
    els.toastActionBtn.onclick = null;
  }

  els.toast.hidden = false;
  state.toastTimer = setTimeout(() => {
    els.toast.hidden = true;
  }, durationMs);
}

function openImageModal(exportData) {
  const env = detectEnvironment();
  const canShare = canShareImageFile(exportData.file);
  const hideDownload = env.isIOSWebView;

  els.modalPreviewImg.src = exportData.dataUrl;
  els.modalPreviewImg.dataset.loadedImages = String(exportData.loadedImagesCount ?? 0);
  els.modalPreviewImg.dataset.totalImages = String(exportData.totalImagesCount ?? 0);

  els.modalShareBtn.hidden = !canShare;
  els.modalDownloadBtn.hidden = hideDownload;
  els.modalDownloadBtn.className = canShare ? 'btn btn--secondary' : 'btn btn--save';
  els.modalDownloadBtn.textContent =
    env.isIOS && !env.isIOSWebView ? 'ファイルアプリに保存 (PNG)' : 'PNGをダウンロード';

  let guideText = '';
  let subguideText = '';
  if (env.isIOSWebView && !canShare) {
    guideText = '下の画像を長押し →「写真に保存」で保存できます';
    subguideText =
      '※Xアプリ内ブラウザではボタン保存ができないため、画像長押しで保存してください（Safariで開くと共有保存も使えます）';
  } else if (canShare) {
    guideText = '「写真に保存・共有する」→「画像を保存」、または下の画像を長押しで保存できます';
  } else if (env.isMobile) {
    guideText = '下の「PNGをダウンロード」、または画像を長押しして保存できます';
  } else {
    guideText = '下の「PNGをダウンロード」、または画像を右クリックして保存できます';
  }

  if (
    exportData.totalImagesCount > 0 &&
    exportData.loadedImagesCount < exportData.totalImagesCount
  ) {
    const partialNote = '※一部の副将画像は通信状況により頭文字アイコンで表示しています';
    subguideText = subguideText ? `${subguideText}\n${partialNote}` : partialNote;
  }

  els.modalGuide.textContent = guideText;
  els.modalSubguide.textContent = subguideText;
  els.modalSubguide.hidden = !subguideText;

  els.imageModal.hidden = false;
  els.modalCloseBtn.focus();
}

function closeImageModal() {
  els.imageModal.hidden = true;
}

function syncResultUrlQuery(result) {
  if (typeof window === 'undefined' || !window.history?.replaceState) {
    return;
  }
  try {
    const encoded = encodeResultParam(result, settings);
    const nextUrl = new URL(window.location.href);
    nextUrl.searchParams.set('r', encoded);
    nextUrl.hash = '';
    window.history.replaceState(null, '', nextUrl.href);
  } catch {
    // file:// 等で replaceState が使えない環境は無視
  }
}

function updateResultView(result, { isShared = false, syncUrl = true } = {}) {
  state.currentResult = result;
  state.lastExport = null;

  renderResultCard(els.resultCard, result, settings);

  // 共有リザルト閲覧モードと通常モードでバナー・ボタン表示を切り替える
  els.sharedBanner.hidden = !isShared;
  els.drawOwnBtn.hidden = !isShared;
  els.retryBtn.hidden = isShared;
  els.resultActionsRow?.classList.toggle('result-actions-row--single', isShared);

  const baseAppUrl = resolveAppUrl(settings.appUrl);
  const shareUrl = buildResultShareUrl(baseAppUrl, result, settings);
  const tweetText = buildTweetText(result, { ...settings, appUrl: shareUrl });
  const intentUrl = buildXIntentUrl(tweetText);
  els.shareXBtn.href = intentUrl;
  els.shareXBtn.dataset.tweetText = tweetText;
  els.shareXBtn.dataset.shareUrl = shareUrl;

  if (syncUrl && !isShared) {
    syncResultUrlQuery(result);
  }
}

async function runDrawSequence() {
  if (state.isDrawing || state.characters.length === 0) {
    return;
  }

  state.isDrawing = true;
  els.drawBtn.disabled = true;
  els.drawOwnBtn.disabled = true;
  els.retryBtn.disabled = true;
  closeImageModal();

  // 先に抽選して激レア時は演出を金色の特別仕様に切り替える
  const result = drawOmikuji(state.characters, settings);
  const isSpecial = result.fortune?.theme === 'special';
  els.drawingInner?.classList.toggle('drawing-inner--special', isSpecial);
  if (els.drawingLabel) {
    els.drawingLabel.textContent = isSpecial
      ? '……おや？ 激レアの気配が……！'
      : '開運を占っています...';
  }

  // 演出アニメーションを再トリガーするためSVGを再挿入
  els.drawingVisual.innerHTML = omikujiCylinderSvg({ stickOut: false });
  showScreen('drawing');
  window.scrollTo({ top: 0, behavior: 'auto' });

  const reducedMotion = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
  const waitMs = reducedMotion
    ? 120
    : isSpecial
      ? settings.animationDurationMs + 350
      : settings.animationDurationMs;

  await new Promise((resolve) => setTimeout(resolve, waitMs));

  updateResultView(result, { isShared: false, syncUrl: true });
  showScreen('result');

  els.drawBtn.disabled = false;
  els.drawOwnBtn.disabled = false;
  els.retryBtn.disabled = false;
  state.isDrawing = false;
}

async function handleSaveImage() {
  if (!state.currentResult || state.isExporting) {
    return;
  }

  if (
    state.lastExport &&
    state.lastExport.loadedImagesCount === state.lastExport.totalImagesCount
  ) {
    openImageModal(state.lastExport);
    return;
  }

  state.isExporting = true;
  els.saveImageBtn.disabled = true;
  els.saveImageLabel.textContent = '画像を作成中...';

  try {
    const exportData = await exportResultCardImage(els.resultCard, {
      result: state.currentResult,
      settings,
      filePrefix: settings.exportImage?.filePrefix,
      fortuneLabel: state.currentResult.fortune.label,
      backgroundColor: settings.exportImage?.backgroundColor,
      corsImageProxies: settings.exportImage?.corsImageProxies,
      corsImageProxy: settings.exportImage?.corsImageProxy,
      imageTimeoutMs: settings.exportImage?.imageTimeoutMs,
    });
    state.lastExport = exportData;
    openImageModal(exportData);
  } catch (error) {
    console.error('結果画像の生成に失敗しました:', error);
    showToast('画像生成に失敗しました。スクショでお試しください。', { durationMs: 4200 });
  } finally {
    els.saveImageLabel.textContent = '結果画像を保存';
    els.saveImageBtn.disabled = false;
    state.isExporting = false;
  }
}

function handleModalDownload() {
  if (!state.lastExport) {
    return;
  }
  const env = detectEnvironment();
  triggerDownload(
    state.lastExport.blob || state.lastExport.dataUrl,
    state.lastExport.filename,
  );
  showToast(
    env.isIOS && !env.isIOSWebView
      ? 'PNGの保存を開始しました（「ファイル」アプリを確認してください）'
      : 'PNG画像を保存しました',
  );
}

async function handleModalShare() {
  if (!state.lastExport?.file || !canShareImageFile(state.lastExport.file)) {
    return;
  }
  try {
    await navigator.share({
      files: [state.lastExport.file],
    });
  } catch (error) {
    if (error?.name !== 'AbortError') {
      console.error('Web Share API error:', error);
      showToast('共有を開けませんでした。画像を長押しして保存してください。');
    }
  }
}

function tryRestoreSharedResult(characters) {
  if (typeof window === 'undefined') {
    return null;
  }
  const params = new URLSearchParams(window.location.search);
  const raw = params.get('r');
  if (!raw) {
    return null;
  }
  return decodeResultParam(raw, characters, settings);
}

async function loadCharacters() {
  showStatus('副将データを読み込み中...');
  try {
    const response = await fetch(settings.dataPath, { cache: 'no-cache' });
    if (!response.ok) {
      throw new Error(`HTTP ${response.status}`);
    }
    const data = await response.json();
    if (!Array.isArray(data) || data.length === 0) {
      throw new Error('キャラクターデータが空です。');
    }
    state.characters = data;
    hideStatus();

    const shared = tryRestoreSharedResult(data);
    if (shared) {
      updateResultView(shared, { isShared: true, syncUrl: false });
      showScreen('result');
    } else {
      showScreen('top');
    }
  } catch (error) {
    console.error('characters.json の読み込みに失敗しました:', error);
    showStatus('副将データの読み込みに失敗しました。', { showReload: true });
  }
}

function initStaticUi() {
  document.title = `${settings.appTitle} | 新年の開運副将を占う`;
  els.appTitle.textContent = settings.appTitle;
  els.appSubtitle.textContent = settings.appSubtitle;
  els.topVisual.innerHTML = omikujiCylinderSvg({ stickOut: false });
  els.drawingVisual.innerHTML = omikujiCylinderSvg({ stickOut: false });
  els.shareXIcon.innerHTML = xLogoSvg();
  els.saveImageIcon.innerHTML = downloadIconSvg();
  els.retryIcon.innerHTML = retryIconSvg();
}

function bindEvents() {
  els.drawBtn.addEventListener('click', runDrawSequence);
  els.drawOwnBtn.addEventListener('click', runDrawSequence);
  els.retryBtn.addEventListener('click', runDrawSequence);
  els.saveImageBtn.addEventListener('click', handleSaveImage);
  els.modalShareBtn.addEventListener('click', handleModalShare);
  els.modalDownloadBtn.addEventListener('click', handleModalDownload);
  els.modalCloseBtn.addEventListener('click', closeImageModal);
  els.reloadBtn.addEventListener('click', loadCharacters);

  els.imageModal.addEventListener('click', (event) => {
    if (event.target === els.imageModal) {
      closeImageModal();
    }
  });

  document.addEventListener('keydown', (event) => {
    if (event.key === 'Escape' && !els.imageModal.hidden) {
      closeImageModal();
    }
  });
}

initStaticUi();
bindEvents();
loadCharacters();
