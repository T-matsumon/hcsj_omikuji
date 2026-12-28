import { settings } from '../config/settings.js';
import { drawOmikuji } from './logic/lottery.js';
import { buildTweetText, buildXIntentUrl } from './logic/share.js';
import {
  canShareImageFile,
  exportResultCardImage,
  isMobileDevice,
  triggerDownload,
} from './logic/imageExport.js';
import {
  downloadIconSvg,
  omikujiCylinderSvg,
  retryIconSvg,
  xLogoSvg,
} from './ui/icons.js';
import { renderResultCard } from './ui/render.js';

const els = {
  statusScreen: document.getElementById('status-screen'),
  statusMessage: document.getElementById('status-message'),
  reloadBtn: document.getElementById('reload-btn'),
  topScreen: document.getElementById('top-screen'),
  drawingScreen: document.getElementById('drawing-screen'),
  resultScreen: document.getElementById('result-screen'),
  appTitle: document.getElementById('app-title'),
  appSubtitle: document.getElementById('app-subtitle'),
  topVisual: document.getElementById('top-omikuji-visual'),
  drawingVisual: document.getElementById('drawing-omikuji-visual'),
  drawBtn: document.getElementById('draw-btn'),
  resultCard: document.getElementById('result-card'),
  shareXBtn: document.getElementById('share-x-btn'),
  shareXIcon: document.getElementById('share-x-icon'),
  saveImageBtn: document.getElementById('save-image-btn'),
  saveImageIcon: document.getElementById('save-image-icon'),
  saveImageLabel: document.getElementById('save-image-label'),
  retryBtn: document.getElementById('retry-btn'),
  retryIcon: document.getElementById('retry-icon'),
  imageModal: document.getElementById('image-modal'),
  modalCloseBtn: document.getElementById('modal-close-btn'),
  modalGuide: document.getElementById('modal-guide'),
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

function openImageModal(exportData, mobileMode) {
  els.modalPreviewImg.src = exportData.dataUrl;
  els.modalDownloadBtn.href = exportData.dataUrl;
  els.modalDownloadBtn.download = exportData.filename;
  els.modalGuide.textContent = mobileMode
    ? '画像を長押しして「写真に保存」するか、下のボタンから保存・共有できます。'
    : '右クリックで保存、または下のボタンからPNGをダウンロードできます。';
  els.modalShareBtn.hidden = !canShareImageFile(exportData.file);
  els.imageModal.hidden = false;
  els.modalCloseBtn.focus();
}

function closeImageModal() {
  els.imageModal.hidden = true;
}

function updateResultView(result) {
  state.currentResult = result;
  state.lastExport = null;

  renderResultCard(els.resultCard, result, settings);

  const tweetText = buildTweetText(result, settings, window.location.href);
  const intentUrl = buildXIntentUrl(tweetText);
  els.shareXBtn.href = intentUrl;
  els.shareXBtn.dataset.tweetText = tweetText;
}

async function runDrawSequence() {
  if (state.isDrawing || state.characters.length === 0) {
    return;
  }

  state.isDrawing = true;
  els.drawBtn.disabled = true;
  els.retryBtn.disabled = true;
  closeImageModal();

  // 演出アニメーションを再トリガーするためSVGを再挿入
  els.drawingVisual.innerHTML = omikujiCylinderSvg({ stickOut: false });
  showScreen('drawing');
  window.scrollTo({ top: 0, behavior: 'auto' });

  const reducedMotion = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
  const waitMs = reducedMotion ? 120 : settings.animationDurationMs;

  await new Promise((resolve) => setTimeout(resolve, waitMs));

  const result = drawOmikuji(state.characters, settings);
  updateResultView(result);
  showScreen('result');

  els.drawBtn.disabled = false;
  els.retryBtn.disabled = false;
  state.isDrawing = false;
}

async function handleSaveImage() {
  if (!state.currentResult || state.isExporting) {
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
    });
    state.lastExport = exportData;

    const mobileMode = isMobileDevice();
    if (mobileMode) {
      openImageModal(exportData, true);
    } else {
      triggerDownload(exportData.dataUrl, exportData.filename);
      showToast('結果画像を保存しました', {
        actionLabel: '画像を表示',
        onAction: () => openImageModal(exportData, false),
      });
    }
  } catch (error) {
    console.error('結果画像の生成に失敗しました:', error);
    showToast('画像生成に失敗しました。スクショでお試しください。', { durationMs: 4200 });
  } finally {
    els.saveImageLabel.textContent = '結果画像を保存';
    els.saveImageBtn.disabled = false;
    state.isExporting = false;
  }
}

async function handleModalShare() {
  if (!state.lastExport?.file || !canShareImageFile(state.lastExport.file)) {
    return;
  }
  try {
    await navigator.share({
      title: settings.appTitle,
      text: `${settings.appTitle}の結果（${state.currentResult?.fortune?.label || ''}）`,
      files: [state.lastExport.file],
    });
  } catch (error) {
    if (error?.name !== 'AbortError') {
      console.error('Web Share API error:', error);
      showToast('共有を開けませんでした。画像を長押しして保存してください。');
    }
  }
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
    showScreen('top');
  } catch (error) {
    console.error('characters.json の読み込みに失敗しました:', error);
    showStatus('副将データの読み込みに失敗しました。', { showReload: true });
  }
}

function initStaticUi() {
  document.title = `${settings.appTitle} | 新年の開運陣営を占う`;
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
  els.retryBtn.addEventListener('click', runDrawSequence);
  els.saveImageBtn.addEventListener('click', handleSaveImage);
  els.modalShareBtn.addEventListener('click', handleModalShare);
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
