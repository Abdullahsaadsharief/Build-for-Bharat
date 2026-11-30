/**
 * BolBill Application Controller
 * Connects Web Speech API, SpeechSynthesis, Deterministic Code-Mixed Parser,
 * Pure-JS UPI QR Generator, WhatsApp Share, Garage Noise Fallback,
 * 2-Failure Single-Field Keypad, and LocalStorage Service History.
 */

import { DEMO_VOICE_PRESETS } from './dictionaries.js';
import {
  classifyIntent,
  parseBillUtterance,
  applyVoiceEdit,
  recalculateBillTotal,
  buildTtsConfirmation,
  buildMissingPriceQuestion,
  buildHistorySummaryTts,
  parseIndianNumbers
} from './parser.js';
import { generateQrSvg, buildUpiUri } from './qr.js';
import {
  playStartChime,
  playConfirmChime,
  playSoftFailTone,
  playTapTick,
  AudioWaveformMonitor
} from './audio.js';
import {
  VoiceSessionController,
  speakText,
  isSpeechRecognitionSupported
} from './speech.js';
import {
  loadShopProfile,
  saveShopProfile,
  loadSavedBills,
  saveBillRecord,
  resetSampleData,
  groupBillsByKey,
  buildWhatsAppText,
  buildWhatsAppUrl
} from './storage.js';

// ================= APPLICATION STATE =================
const state = {
  view: 'home', // 'home' | 'bill' | 'history'
  shop: loadShopProfile(),
  savedBills: loadSavedBills(),
  activeBill: null,
  activeNormalizations: [],
  lowConfidenceTarget: null, // { kind: 'item' | 'labour', id, name }
  fieldFailCounts: {},       // tracks per-field speech fail count -> 2 fails opens keypad
  noisyMode: false,
  listening: false,
  listenPurpose: 'home',     // 'home' | 'bill_cmd' | 'amber_price' | 'history'
  lastTtsText: '',
  lastFlashedField: null,
  historyQuery: '',
  keypadTarget: null,
  keypadBuffer: ''
};

// ================= DOM REFERENCES =================
const el = {
  headerShopName: document.getElementById('header-shop-name'),
  btnSunlight: document.getElementById('btn-sunlight'),
  btnSettings: document.getElementById('btn-settings'),
  noiseBanner: document.getElementById('noise-banner'),
  ttsBar: document.getElementById('tts-bar'),
  ttsCaption: document.getElementById('tts-caption'),
  btnReplayTts: document.getElementById('btn-replay-tts'),
  toast: document.getElementById('toast'),

  // Screens
  viewHome: document.getElementById('view-home'),
  viewBill: document.getElementById('view-bill'),
  viewHistory: document.getElementById('view-history'),

  // Home
  btnBtToggle: document.getElementById('btn-bt-toggle'),
  btnNoiseToggle: document.getElementById('btn-noise-toggle'),
  waveform: document.getElementById('waveform'),
  micPulseRing: document.getElementById('mic-pulse-ring'),
  btnMainMic: document.getElementById('btn-main-mic'),
  micBtnLabel: document.getElementById('mic-btn-label'),
  micHint: document.getElementById('mic-hint'),
  silenceBarWrap: document.getElementById('silence-bar-wrap'),
  silenceFill: document.getElementById('silence-fill'),
  btnFinishNow: document.getElementById('btn-finish-now'),
  liveTranscriptBox: document.getElementById('live-transcript-box'),
  liveTranscriptText: document.getElementById('live-transcript-text'),
  recentBillsList: document.getElementById('recent-bills-list'),
  btnSeeAllHistory: document.getElementById('btn-see-all-history'),
  demoPresetsStrip: document.getElementById('demo-presets-strip'),

  // Bill Preview
  billEmptyState: document.getElementById('bill-empty-state'),
  billActiveWrap: document.getElementById('bill-active-wrap'),
  btnGoMic: document.getElementById('btn-go-mic'),
  billPlateText: document.getElementById('bill-plate-text'),
  billLockBadge: document.getElementById('bill-lock-badge'),
  billModelTitle: document.getElementById('bill-model-title'),
  billInvoiceMeta: document.getElementById('bill-invoice-meta'),
  billNextServicePill: document.getElementById('bill-next-service-pill'),
  amberAlertCard: document.getElementById('amber-alert-card'),
  amberTitle: document.getElementById('amber-title'),
  amberQuestion: document.getElementById('amber-question'),
  btnAmberSpeak: document.getElementById('btn-amber-speak'),
  btnAmberKeypad: document.getElementById('btn-amber-keypad'),
  btnAmberSimFail: document.getElementById('btn-amber-sim-fail'),
  amberFailNote: document.getElementById('amber-fail-note'),
  billItemsList: document.getElementById('bill-items-list'),
  billLabourRow: document.getElementById('bill-labour-row'),
  billLabourVal: document.getElementById('bill-labour-val'),
  billItemCount: document.getElementById('bill-item-count'),
  billTotalAmount: document.getElementById('bill-total-amount'),
  billVoiceControls: document.getElementById('bill-voice-controls'),
  btnBillVoiceCmd: document.getElementById('btn-bill-voice-cmd'),
  btnBillVoiceLabel: document.getElementById('btn-bill-voice-label'),
  btnConfirmLock: document.getElementById('btn-confirm-lock'),
  upiQrBox: document.getElementById('upi-qr-box'),
  qrAmountDisplay: document.getElementById('qr-amount-display'),
  qrUpiId: document.getElementById('qr-upi-id'),
  btnCopyUpi: document.getElementById('btn-copy-upi'),
  btnWhatsappSend: document.getElementById('btn-whatsapp-send'),
  waPreviewText: document.getElementById('wa-preview-text'),
  normBadges: document.getElementById('norm-badges'),
  billJsonPre: document.getElementById('bill-json-pre'),
  btnNewBill: document.getElementById('btn-new-bill'),

  // History
  historySearchInput: document.getElementById('history-search-input'),
  btnHistoryVoice: document.getElementById('btn-history-voice'),
  historyGroupsList: document.getElementById('history-groups-list'),

  // Nav
  navTabs: Array.from(document.querySelectorAll('.nav-tab')),
  navBillBadge: document.getElementById('nav-bill-badge'),
  navHistoryBadge: document.getElementById('nav-history-badge'),

  // Keypad Modal
  keypadModal: document.getElementById('keypad-modal'),
  keypadTitle: document.getElementById('keypad-title'),
  keypadValue: document.getElementById('keypad-value'),
  btnKeypadClose: document.getElementById('btn-keypad-close'),
  btnKeypadSave: document.getElementById('btn-keypad-save'),

  // Settings Modal
  settingsModal: document.getElementById('settings-modal'),
  settingsForm: document.getElementById('settings-form'),
  inputShopName: document.getElementById('input-shop-name'),
  inputShopUpi: document.getElementById('input-shop-upi'),
  btnSettingsClose: document.getElementById('btn-settings-close'),
  btnResetSamples: document.getElementById('btn-reset-samples')
};

// ================= WAVEFORM BARS INIT =================
const BAR_COUNT = 24;
const waveBars = [];
for (let i = 0; i < BAR_COUNT; i++) {
  const bar = document.createElement('div');
  bar.className = 'wave-bar';
  el.waveform.appendChild(bar);
  waveBars.push(bar);
}

const waveformMonitor = new AudioWaveformMonitor({
  barCount: BAR_COUNT,
  onLevels: (levels) => {
    for (let i = 0; i < waveBars.length; i++) {
      const h = Math.round(8 + levels[i] * 36);
      waveBars[i].style.height = `${h}px`;
    }
  },
  onSustainedNoise: (isNoisy) => {
    setNoisyMode(isNoisy, isNoisy ? 'Sustained garage noise detected — switched to Press & Hold' : '');
  }
});

// ================= SPEECH CONTROLLER =================
const voiceSession = new VoiceSessionController({
  silenceMs: 2000,
  minBurstMs: 600,
  onInterim: (text) => {
    el.liveTranscriptBox.classList.remove('hidden');
    el.liveTranscriptText.textContent = text;
  },
  onSilenceCountdown: (ratio) => {
    if (ratio > 0) {
      el.silenceBarWrap.classList.remove('hidden');
      el.silenceFill.style.width = `${Math.round(ratio * 100)}%`;
    } else {
      el.silenceBarWrap.classList.add('hidden');
    }
  },
  onFinalTranscript: (transcript) => {
    waveformMonitor.stop();
    handleSpokenTranscript(transcript);
  },
  onNoiseBurstIgnored: () => {
    waveformMonitor.stop();
    showToast('Ignored brief noise burst (< 0.6s)');
  },
  onNoSpeechError: (reason) => {
    waveformMonitor.stop();
    handleVoiceRecognitionFailure(reason);
  },
  onStateChange: ({ listening }) => {
    state.listening = listening;
    renderListeningIndicators();
  }
});

// ================= HELPERS =================
let toastTimer = null;
function showToast(msg, duration = 2600) {
  el.toast.textContent = msg;
  el.toast.classList.remove('hidden');
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => {
    el.toast.classList.add('hidden');
  }, duration);
}

async function speakAndShow(text, langKey) {
  state.lastTtsText = text;
  el.ttsCaption.textContent = `"${text}"`;
  el.ttsBar.classList.remove('hidden');
  await speakText(text, langKey || state.shop.preferredLang);
}

function setNoisyMode(enabled, toastMsg = '') {
  state.noisyMode = Boolean(enabled);
  el.noiseBanner.classList.toggle('hidden', !state.noisyMode);
  el.btnNoiseToggle.classList.toggle('active', state.noisyMode);
  el.btnNoiseToggle.setAttribute('aria-pressed', String(state.noisyMode));
  el.waveform.classList.toggle('noisy', state.noisyMode);

  if (state.noisyMode) {
    el.micBtnLabel.textContent = 'Hold to Speak';
    el.micHint.textContent = 'Noisy mode: Press & hold mic while speaking closer';
  } else {
    el.micBtnLabel.textContent = 'Bolkar Bill Banao';
    el.micHint.textContent = 'Tap once (or press headset / Space) & speak parts + prices';
  }

  if (toastMsg) showToast(toastMsg);
}

function switchView(viewName) {
  state.view = viewName;
  el.viewHome.classList.toggle('active', viewName === 'home');
  el.viewBill.classList.toggle('active', viewName === 'bill');
  el.viewHistory.classList.toggle('active', viewName === 'history');

  el.navTabs.forEach((tab) => {
    tab.classList.toggle('active', tab.dataset.view === viewName);
  });

  if (viewName === 'bill') renderBillScreen();
  if (viewName === 'history') renderHistoryScreen();
  if (viewName === 'home') renderRecentBills();
}

function renderListeningIndicators() {
  const active = state.listening;
  el.waveform.classList.toggle('listening', active);
  el.btnMainMic.classList.toggle('listening', active && state.listenPurpose === 'home');
  el.micPulseRing.classList.toggle('listening', active && state.listenPurpose === 'home');
  el.btnBillVoiceCmd.classList.toggle('listening', active && (state.listenPurpose === 'bill_cmd' || state.listenPurpose === 'amber_price'));
  el.btnHistoryVoice.classList.toggle('listening', active && state.listenPurpose === 'history');

  if (active && state.listenPurpose === 'home') {
    el.micBtnLabel.textContent = state.noisyMode ? 'Release to Parse' : 'Listening...';
  } else {
    el.micBtnLabel.textContent = state.noisyMode ? 'Hold to Speak' : 'Bolkar Bill Banao';
  }

  if (active && (state.listenPurpose === 'bill_cmd' || state.listenPurpose === 'amber_price')) {
    el.btnBillVoiceLabel.textContent = 'Listening... Speak Now';
  } else {
    el.btnBillVoiceLabel.textContent = 'Speak Edit or "Haan, Bhej Do"';
  }
}

// ================= VOICE FLOW ENGINE =================
async function startVoiceCapture(purpose = 'home', holdMode = false) {
  if (state.listening && !holdMode) {
    voiceSession.stopAndFinalize();
    return;
  }

  if (!isSpeechRecognitionSupported()) {
    showToast('Browser mic unsupported — use Demo Voice Presets below!', 3500);
    return;
  }

  state.listenPurpose = purpose;
  playStartChime();
  el.liveTranscriptBox.classList.add('hidden');
  el.liveTranscriptText.textContent = '';

  const started = voiceSession.start({
    langKey: state.shop.preferredLang,
    holdMode
  });

  if (started) {
    waveformMonitor.start(true);
  }
}

/**
 * Core spoken transcript router: handles new bills, price answers,
 * surgical voice edits, voice confirmations, and voice history lookups!
 */
async function handleSpokenTranscript(transcript) {
  const clean = String(transcript || '').trim();
  if (!clean) return;

  el.liveTranscriptBox.classList.remove('hidden');
  el.liveTranscriptText.textContent = clean;

  const context = {
    awaitingPriceFor: state.listenPurpose === 'amber_price' ? state.lowConfidenceTarget : null,
    hasActiveDraftBill: Boolean(state.activeBill),
    isLocked: Boolean(state.activeBill?.locked),
    activeItems: state.activeBill?.items || []
  };

  // If user is on the bill screen and there's an amber missing-price item, check if they simply spoke a price
  if (state.view === 'bill' && state.lowConfidenceTarget && !context.awaitingPriceFor) {
    const { text: numStr } = parseIndianNumbers(clean);
    if (/^\s*\d{1,5}\s*$/.test(numStr)) {
      context.awaitingPriceFor = state.lowConfidenceTarget;
    }
  }

  const intentRes = classifyIntent(clean, context);

  // 1. Price answer for an amber low-confidence field
  if (intentRes.intent === 'price_answer' && state.lowConfidenceTarget && state.activeBill) {
    applyFieldPrice(state.lowConfidenceTarget, intentRes.price);
    return;
  }

  // 2. Voice History Lookup from any screen
  if (intentRes.intent === 'history_lookup' || state.listenPurpose === 'history') {
    const query = intentRes.query || clean.replace(/purana|bill|dikhao|history|last|service|ka|ke/gi, '').trim();
    performVoiceHistoryLookup(query);
    return;
  }

  // 3. Finalize / Lock & WhatsApp Share ("Haan", "Confirm", "Bhej do", "Sari")
  if (intentRes.intent === 'confirm' && state.activeBill && !state.activeBill.locked) {
    if (state.lowConfidenceTarget) {
      // Do not allow locking with missing price — ask aloud again!
      const q = buildMissingPriceQuestion(state.lowConfidenceTarget.name, state.activeBill.language);
      await speakAndShow(q, state.activeBill.language);
      return;
    }
    await finalizeAndLockBill(true);
    return;
  }

  // 4. Surgical Voice Edit on current draft bill
  if (intentRes.intent === 'edit_bill' && state.activeBill && !state.activeBill.locked) {
    const editRes = applyVoiceEdit(state.activeBill, clean);
    if (editRes.changed) {
      state.activeBill = editRes.bill;
      if (editRes.normalizations?.length) {
        state.activeNormalizations = [...state.activeNormalizations, ...editRes.normalizations];
      }
      state.lastFlashedField = editRes.changedField;
      refreshLowConfidenceState();
      switchView('bill');
      renderBillScreen();
      await speakAndShow(editRes.summaryTts, state.activeBill.language);
      return;
    }
  }

  // 5. New full bill dictation
  const parsed = parseBillUtterance(clean, state.shop.preferredLang);
  if (parsed.bill.items.length === 0 && !parsed.bill.labour) {
    handleVoiceRecognitionFailure('no-items');
    return;
  }

  state.activeBill = parsed.bill;
  state.activeNormalizations = parsed.normalizations;
  state.lowConfidenceTarget = parsed.lowConfidenceTarget;
  state.fieldFailCounts = {};
  state.lastFlashedField = null;

  updateNavBadges();
  switchView('bill');
  renderBillScreen();

  // Speak back 3-second confirmation (or targeted amber question) in detected language mix
  await speakAndShow(parsed.ttsConfirmation, parsed.bill.language);

  // If Bluetooth Hands-Free is ON & we have live speech API, subtly prompt follow-up
  if (state.shop.handsFreeMode && !parsed.bill.locked && state.listenPurpose !== 'demo') {
    showToast(
      parsed.lowConfidenceTarget
        ? 'Tap mic to speak missing price'
        : 'Say "Haan, bhej do" or speak an edit',
      3000
    );
  }
}

/**
 * Handle voice recognition failures: after 2 failures on a single amber field,
 * play soft tone and open oversized single-field numeric keypad!
 */
async function handleVoiceRecognitionFailure(reason) {
  if (reason === 'not-allowed') {
    showToast('Mic permission blocked — allow mic or use Demo Presets', 3600);
    return;
  }

  if (state.lowConfidenceTarget && (state.listenPurpose === 'amber_price' || state.view === 'bill')) {
    const fieldId = state.lowConfidenceTarget.id;
    state.fieldFailCounts[fieldId] = (state.fieldFailCounts[fieldId] || 0) + 1;
    renderBillScreen();

    if (state.fieldFailCounts[fieldId] >= 2) {
      playSoftFailTone();
      showToast('Voice failed twice — opening single-field keypad');
      openNumericKeypad(state.lowConfidenceTarget);
    } else {
      const q = buildMissingPriceQuestion(state.lowConfidenceTarget.name, state.activeBill?.language);
      await speakAndShow(q, state.activeBill?.language);
      showToast('1 more voice try before keypad fallback');
    }
    return;
  }

  if (reason === 'no-items') {
    await speakAndShow('Parts aur price dubara boliye.', state.shop.preferredLang);
    showToast('Speak part name + price (e.g. Engine oil 450)');
  } else {
    showToast('Did not catch speech — tap mic and speak closer');
  }
}

function refreshLowConfidenceState() {
  if (!state.activeBill) {
    state.lowConfidenceTarget = null;
    return;
  }
  const missingItem = (state.activeBill.items || []).find(
    (it) => it.confidence === 'low' || it.price === null
  );
  if (missingItem) {
    state.lowConfidenceTarget = { kind: 'item', id: missingItem.id, name: missingItem.name };
  } else if (state.activeBill.labour === null || state.activeBill.labourConfidence === 'low') {
    state.lowConfidenceTarget = { kind: 'labour', id: 'labour', name: 'Labour' };
  } else {
    state.lowConfidenceTarget = null;
  }
}

async function applyFieldPrice(target, priceValue) {
  if (!state.activeBill || !target) return;
  const num = Number(priceValue);
  if (Number.isNaN(num) || num < 0) return;

  if (target.kind === 'labour') {
    state.activeBill.labour = num;
    state.activeBill.labourConfidence = 'high';
    state.lastFlashedField = 'labour';
  } else {
    const item = state.activeBill.items.find((i) => i.id === target.id);
    if (item) {
      item.price = num;
      item.confidence = 'high';
      item.reason = '';
      state.lastFlashedField = item.id;
    }
  }

  state.activeBill.total = recalculateBillTotal(state.activeBill);
  delete state.fieldFailCounts[target.id];
  refreshLowConfidenceState();
  renderBillScreen();

  if (state.lowConfidenceTarget) {
    const nextQ = buildMissingPriceQuestion(state.lowConfidenceTarget.name, state.activeBill.language);
    await speakAndShow(nextQ, state.activeBill.language);
  } else {
    const conf = buildTtsConfirmation(state.activeBill);
    await speakAndShow(conf, state.activeBill.language);
  }
}

/**
 * Lock the bill, persist in localStorage, generate live UPI QR & pre-filled WhatsApp link
 */
async function finalizeAndLockBill(triggerWhatsAppHint = false) {
  if (!state.activeBill) return;
  if (state.lowConfidenceTarget) {
    const q = buildMissingPriceQuestion(state.lowConfidenceTarget.name, state.activeBill.language);
    await speakAndShow(q, state.activeBill.language);
    return;
  }

  state.activeBill.locked = true;
  state.savedBills = saveBillRecord(state.activeBill);
  playConfirmChime();
  updateNavBadges();
  renderBillScreen();
  renderRecentBills();

  const lang = state.activeBill.language || 'hinglish';
  const reply = lang === 'english'
    ? 'Bill saved. UPI QR and WhatsApp ready.'
    : (lang === 'kanglish'
      ? 'Bill save aayitu. QR mattu WhatsApp ready.'
      : (lang === 'tanglish'
        ? 'Bill save aayiduchu. QR, WhatsApp ready.'
        : 'Bill save hua. UPI QR aur WhatsApp ready hai.'));

  await speakAndShow(reply, lang);
  if (triggerWhatsAppHint) {
    showToast('Bill locked & saved! Tap green WhatsApp button to send.', 3200);
    el.btnWhatsappSend.scrollIntoView({ behavior: 'smooth', block: 'center' });
  }
}

async function performVoiceHistoryLookup(query) {
  state.historyQuery = query;
  el.historySearchInput.value = query;
  switchView('history');
  renderHistoryScreen();

  const groups = groupBillsByKey(state.savedBills, query);
  const matchedRecords = groups.length > 0 ? groups[0].bills : [];
  const label = groups.length > 0 ? groups[0].key : query;
  const tts = buildHistorySummaryTts(label, matchedRecords, state.shop.preferredLang);
  await speakAndShow(tts, state.shop.preferredLang);
}

/**
 * One-click Demo Voice Preset runner (simulates live audio wave + feeds real parser!)
 */
function runDemoPreset(preset) {
  playStartChime();
  state.listenPurpose = 'demo';

  // Sync language pill visually
  if (preset.lang) {
    setPreferredLanguage(preset.lang);
  }

  switchView('home');
  el.waveform.classList.add('listening');
  el.btnMainMic.classList.add('listening');
  el.micPulseRing.classList.add('listening');
  el.micBtnLabel.textContent = 'Simulating Voice...';
  el.liveTranscriptBox.classList.remove('hidden');
  el.liveTranscriptText.textContent = `"${preset.transcript}"`;

  waveformMonitor.start(false);

  setTimeout(() => {
    waveformMonitor.stop();
    el.waveform.classList.remove('listening');
    el.btnMainMic.classList.remove('listening');
    el.micPulseRing.classList.remove('listening');
    renderListeningIndicators();
    handleSpokenTranscript(preset.transcript);
  }, 950);
}

// ================= RENDERING FUNCTIONS =================
function updateNavBadges() {
  if (state.activeBill) {
    el.navBillBadge.classList.remove('hidden');
    el.navBillBadge.textContent = state.activeBill.locked ? '✓' : '1';
  } else {
    el.navBillBadge.classList.add('hidden');
  }
  const uniqueVehicles = groupBillsByKey(state.savedBills).length;
  el.navHistoryBadge.textContent = String(uniqueVehicles);
}

function renderRecentBills() {
  const recent = state.savedBills.slice(0, 3);
  el.recentBillsList.innerHTML = '';

  for (const bill of recent) {
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = 'recent-bill-card';
    const partsPreview = (bill.items || []).map((i) => i.name).join(', ') || 'Service';
    btn.innerHTML = `
      <div class="recent-left">
        <span class="recent-plate">${escapeHtml(bill.vehicle_id || bill.customer_id || bill.appliance_or_model)}</span>
        <span class="recent-sub">${escapeHtml(bill.appliance_or_model)} · ${escapeHtml(partsPreview)}</span>
      </div>
      <div class="recent-right">
        <span class="recent-total">₹${bill.total}</span>
        <span class="recent-date">${escapeHtml(bill.dateLabel || 'Today')}</span>
      </div>
    `;
    btn.addEventListener('click', () => {
      state.activeBill = JSON.parse(JSON.stringify(bill));
      state.activeNormalizations = [];
      state.lowConfidenceTarget = null;
      updateNavBadges();
      switchView('bill');
      renderBillScreen();
    });
    el.recentBillsList.appendChild(btn);
  }
}

function renderDemoPresets() {
  el.demoPresetsStrip.innerHTML = '';
  for (const preset of DEMO_VOICE_PRESETS) {
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = `preset-btn ${preset.type === 'missing' ? 'edge-case' : ''}`;
    btn.innerHTML = `
      <span class="preset-badge">${escapeHtml(preset.badge)}</span>
      <span class="preset-name">${escapeHtml(preset.label)}</span>
    `;
    btn.addEventListener('click', () => runDemoPreset(preset));
    el.demoPresetsStrip.appendChild(btn);
  }
}

function renderBillScreen() {
  if (!state.activeBill) {
    el.billEmptyState.classList.remove('hidden');
    el.billActiveWrap.classList.add('hidden');
    return;
  }

  el.billEmptyState.classList.add('hidden');
  el.billActiveWrap.classList.remove('hidden');

  const bill = state.activeBill;
  bill.total = recalculateBillTotal(bill);

  // Header metadata
  el.billPlateText.textContent = bill.vehicle_id || bill.customer_id || 'WALK-IN';
  el.billModelTitle.textContent = bill.appliance_or_model || 'Repair Job';
  el.billInvoiceMeta.textContent = `Invoice #${bill.id} · ${capitalize(bill.language || 'hinglish')}${bill.customer_id ? ` · ${bill.customer_id}` : ''}`;
  el.billNextServicePill.textContent = `🔔 Next: ${bill.next_service || '3000 km'}`;

  el.billLockBadge.textContent = bill.locked ? '🔒 Locked & Saved' : 'Draft';
  el.billLockBadge.className = `status-badge ${bill.locked ? 'locked' : 'draft'}`;

  // Amber low-confidence banner
  if (state.lowConfidenceTarget && !bill.locked) {
    const t = state.lowConfidenceTarget;
    const fails = state.fieldFailCounts[t.id] || 0;
    const remaining = Math.max(0, 2 - fails);
    el.amberAlertCard.classList.remove('hidden');
    el.amberTitle.textContent = `Price missing for ${t.name}`;
    el.amberQuestion.textContent = `"${buildMissingPriceQuestion(t.name, bill.language)}"`;
    el.amberFailNote.textContent = remaining > 0
      ? `Voice attempts before auto-keypad popup: ${remaining}`
      : 'Opening single-field keypad...';
  } else {
    el.amberAlertCard.classList.add('hidden');
  }

  // Itemized rows
  el.billItemsList.innerHTML = '';
  for (const item of bill.items || []) {
    const li = document.createElement('li');
    const isLow = item.confidence === 'low' || item.price === null;
    const isFlashed = state.lastFlashedField === item.id;
    li.className = `bill-row ${isLow ? 'low-confidence' : ''} ${isFlashed ? 'flash-updated' : ''}`;

    li.innerHTML = `
      <div class="bill-row-left">
        <span class="row-title">${escapeHtml(item.name)}</span>
        <span class="row-sub">${isLow ? '⚠️ Low confidence — tap or speak price' : 'Spare part / work item'}</span>
      </div>
      <div class="bill-row-right">
        ${isLow
          ? '<span class="row-price missing">Set ₹</span>'
          : `<span class="row-price">₹${item.price}</span>`
        }
        ${!bill.locked ? '<button class="row-edit-btn" type="button" title="Edit price with keypad">✎</button>' : ''}
      </div>
    `;

    const openEdit = () => {
      if (!bill.locked) openNumericKeypad({ kind: 'item', id: item.id, name: item.name, current: item.price });
    };
    if (isLow) li.addEventListener('click', openEdit);
    const editBtn = li.querySelector('.row-edit-btn');
    if (editBtn) {
      editBtn.addEventListener('click', (e) => {
        e.stopPropagation();
        openEdit();
      });
    }

    el.billItemsList.appendChild(li);
  }

  // Labour row
  const labourLow = bill.labour === null || bill.labourConfidence === 'low';
  el.billLabourRow.className = `bill-row labour-row ${labourLow ? 'low-confidence' : ''} ${state.lastFlashedField === 'labour' ? 'flash-updated' : ''}`;
  el.billLabourVal.textContent = labourLow ? 'Set ₹' : `₹${bill.labour || 0}`;
  el.billLabourVal.className = `row-price ${labourLow ? 'missing' : ''}`;
  el.billLabourRow.onclick = () => {
    if (!bill.locked) openNumericKeypad({ kind: 'labour', id: 'labour', name: 'Labour Charges', current: bill.labour });
  };

  // Totals
  const lineCount = (bill.items?.length || 0) + (bill.labour > 0 ? 1 : 0);
  el.billItemCount.textContent = `${lineCount} line${lineCount === 1 ? '' : 's'}`;
  el.billTotalAmount.textContent = `₹${bill.total}`;

  // Voice edit/confirm controls visibility
  el.billVoiceControls.classList.toggle('hidden', bill.locked);
  el.btnConfirmLock.disabled = Boolean(state.lowConfidenceTarget);

  // Scannable Dynamic UPI QR Code
  const upiUri = buildUpiUri({
    upiId: state.shop.shopUpiId,
    shopName: state.shop.shopName,
    amount: bill.total,
    note: `BolBill ${bill.vehicle_id || bill.id}`
  });
  el.upiQrBox.innerHTML = generateQrSvg(upiUri, { pixelSize: 130, fg: '#0F172A', bg: '#FFFFFF' });
  el.qrAmountDisplay.textContent = `₹${bill.total}`;
  el.qrUpiId.textContent = state.shop.shopUpiId;
  el.btnCopyUpi.dataset.upi = upiUri;

  // WhatsApp Share Link & Inline Receipt Preview
  el.btnWhatsappSend.href = buildWhatsAppUrl(bill, state.shop);
  el.waPreviewText.textContent = buildWhatsAppText(bill, state.shop);

  // Parser JSON & Phonetic Normalizations Inspector
  el.normBadges.innerHTML = '';
  if (state.activeNormalizations.length > 0) {
    for (const norm of state.activeNormalizations) {
      const span = document.createElement('span');
      span.className = 'norm-chip';
      span.textContent = `"${norm.from}" → ${norm.to}`;
      el.normBadges.appendChild(span);
    }
  } else {
    const span = document.createElement('span');
    span.className = 'norm-chip';
    span.textContent = 'Direct structured record';
    el.normBadges.appendChild(span);
  }

  const cleanJson = {
    vehicle_id: bill.vehicle_id || null,
    customer_id: bill.customer_id || null,
    appliance_or_model: bill.appliance_or_model,
    items: (bill.items || []).map(({ name, price, confidence }) => ({ name, price, confidence })),
    labour: bill.labour,
    total: bill.total,
    next_service: bill.next_service
  };
  el.billJsonPre.textContent = JSON.stringify(cleanJson, null, 2);
}

function renderHistoryScreen() {
  const groups = groupBillsByKey(state.savedBills, state.historyQuery);
  el.historyGroupsList.innerHTML = '';

  if (groups.length === 0) {
    el.historyGroupsList.innerHTML = `
      <div class="empty-card">
        <div class="empty-icon">🔍</div>
        <h2>No Matching Records</h2>
        <p>Try searching "KA 06 AB 1234", "KA 01 MJ 4821", or "TN 09 CD 7712".</p>
      </div>
    `;
    return;
  }

  for (const group of groups) {
    const card = document.createElement('div');
    card.className = 'history-group-card';

    const head = document.createElement('div');
    head.className = 'history-group-head';
    head.innerHTML = `
      <div class="history-group-title">
        <div class="number-plate">
          <span class="plate-ind">IND</span>
          <span>${escapeHtml(group.key)}</span>
        </div>
        <span class="history-group-model">${escapeHtml(group.model)}${group.customerPhone ? ` · ${escapeHtml(group.customerPhone)}` : ''}</span>
        <span class="history-group-stats">${group.bills.length} visit${group.bills.length === 1 ? '' : 's'} · Total ₹${group.totalSpend}</span>
      </div>
      <button class="btn-read-aloud" type="button">🔊 Read</button>
    `;

    head.querySelector('.btn-read-aloud').addEventListener('click', () => {
      const tts = buildHistorySummaryTts(group.key, group.bills, state.shop.preferredLang);
      speakAndShow(tts, state.shop.preferredLang);
    });

    card.appendChild(head);

    for (const bill of group.bills) {
      const row = document.createElement('button');
      row.type = 'button';
      row.className = 'history-visit-row';
      const partsStr = (bill.items || []).map((i) => i.name).join(', ') || 'General Service';
      row.innerHTML = `
        <div>
          <div class="visit-parts">${escapeHtml(partsStr)}</div>
          <div class="visit-meta">${escapeHtml(bill.dateLabel || 'Today')} · Labour ₹${bill.labour || 0} · Next: ${escapeHtml(bill.next_service || '—')}</div>
        </div>
        <span class="visit-amount">₹${bill.total}</span>
      `;
      row.addEventListener('click', () => {
        state.activeBill = JSON.parse(JSON.stringify(bill));
        state.activeNormalizations = [];
        state.lowConfidenceTarget = null;
        updateNavBadges();
        switchView('bill');
        renderBillScreen();
      });
      card.appendChild(row);
    }

    el.historyGroupsList.appendChild(card);
  }
}

// ================= SINGLE-FIELD NUMERIC KEYPAD =================
function openNumericKeypad(target) {
  state.keypadTarget = target;
  state.keypadBuffer = target.current ? String(target.current) : '';
  el.keypadTitle.textContent = `${target.name} (₹)`;
  el.keypadValue.textContent = state.keypadBuffer || '0';
  el.keypadModal.classList.remove('hidden');
}

function closeNumericKeypad() {
  el.keypadModal.classList.add('hidden');
  state.keypadTarget = null;
  state.keypadBuffer = '';
}

// ================= LANGUAGE & SETTINGS =================
function setPreferredLanguage(lang) {
  state.shop.preferredLang = lang;
  saveShopProfile(state.shop);
  document.querySelectorAll('.lang-pill').forEach((pill) => {
    pill.classList.toggle('active', pill.dataset.lang === lang);
  });
}

function applyShopProfileToUi() {
  el.headerShopName.textContent = state.shop.shopName;
  document.body.classList.toggle('sunlight-mode', Boolean(state.shop.sunlightMode));
  el.btnSunlight.setAttribute('aria-pressed', String(Boolean(state.shop.sunlightMode)));
  el.btnBtToggle.classList.toggle('active', Boolean(state.shop.handsFreeMode));
  el.btnBtToggle.setAttribute('aria-pressed', String(Boolean(state.shop.handsFreeMode)));
  setPreferredLanguage(state.shop.preferredLang || 'hinglish');
}

function escapeHtml(str) {
  return String(str ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

function capitalize(str) {
  const s = String(str || '');
  return s ? s.charAt(0).toUpperCase() + s.slice(1) : '';
}

// ================= EVENT WIRING =================
// Bottom Navigation
el.navTabs.forEach((tab) => {
  tab.addEventListener('click', () => switchView(tab.dataset.view));
});

// Sunlight high-contrast toggle
el.btnSunlight.addEventListener('click', () => {
  state.shop.sunlightMode = !state.shop.sunlightMode;
  saveShopProfile(state.shop);
  applyShopProfileToUi();
  showToast(state.shop.sunlightMode ? 'Sunlight High-Contrast Mode ON' : 'Standard Workshop Mode ON');
});

// Hands-Free Bluetooth toggle
el.btnBtToggle.addEventListener('click', () => {
  state.shop.handsFreeMode = !state.shop.handsFreeMode;
  saveShopProfile(state.shop);
  applyShopProfileToUi();
  showToast(state.shop.handsFreeMode ? 'Bluetooth Headset Hands-Free ON (Spacebar triggers)' : 'Hands-Free OFF');
});

// Loud Garage Mode toggle (also simulates sustained ambient garage noise for judges)
el.btnNoiseToggle.addEventListener('click', () => {
  const next = !state.noisyMode;
  waveformMonitor.setSimulatedNoise(next);
  setNoisyMode(next, next ? 'Loud Garage Mode: Press & Hold mic to speak' : 'Normal Single-Tap Mic Mode');
});

// Language Pills
document.querySelectorAll('.lang-pill').forEach((pill) => {
  pill.addEventListener('click', () => {
    setPreferredLanguage(pill.dataset.lang);
    showToast(`Voice mix: ${pill.textContent}`);
  });
});

// Giant 140px Main Mic Button (Supports BOTH Single-Tap AND Press-and-Hold in Noisy Mode!)
let holdActive = false;
el.btnMainMic.addEventListener('pointerdown', (e) => {
  if (!state.noisyMode) return;
  e.preventDefault();
  holdActive = true;
  startVoiceCapture('home', true);
});

const endHold = () => {
  if (!holdActive) return;
  holdActive = false;
  voiceSession.stopAndFinalize();
};
el.btnMainMic.addEventListener('pointerup', endHold);
el.btnMainMic.addEventListener('pointercancel', endHold);
el.btnMainMic.addEventListener('pointerleave', endHold);

el.btnMainMic.addEventListener('click', () => {
  if (state.noisyMode) return;
  startVoiceCapture('home', false);
});

el.btnFinishNow.addEventListener('click', () => {
  voiceSession.stopAndFinalize();
});

// Replay last TTS caption
el.btnReplayTts.addEventListener('click', () => {
  if (state.lastTtsText) speakText(state.lastTtsText, state.shop.preferredLang);
});

// Recent Bills -> See All
el.btnSeeAllHistory.addEventListener('click', () => switchView('history'));
el.btnGoMic.addEventListener('click', () => switchView('home'));

// Bill Preview Controls
el.btnBillVoiceCmd.addEventListener('click', () => {
  startVoiceCapture(state.lowConfidenceTarget ? 'amber_price' : 'bill_cmd', false);
});

el.btnConfirmLock.addEventListener('click', () => finalizeAndLockBill(true));

el.btnAmberSpeak.addEventListener('click', () => {
  startVoiceCapture('amber_price', false);
});

el.btnAmberKeypad.addEventListener('click', () => {
  if (state.lowConfidenceTarget) openNumericKeypad(state.lowConfidenceTarget);
});

// Judge Demo Button: Simulates 2 consecutive speech recognition failures -> plays soft tone -> opens keypad!
el.btnAmberSimFail.addEventListener('click', async () => {
  if (!state.lowConfidenceTarget) return;
  state.listenPurpose = 'amber_price';
  state.fieldFailCounts[state.lowConfidenceTarget.id] = 1; // Advance to 2nd fail
  await handleVoiceRecognitionFailure('no-speech');
});

// Quick Voice Edit Demo Chips on Bill Screen
document.querySelectorAll('.edit-demo-chip[data-cmd]').forEach((chip) => {
  chip.addEventListener('click', () => {
    playStartChime();
    state.listenPurpose = 'bill_cmd';
    handleSpokenTranscript(chip.dataset.cmd);
  });
});

// Copy UPI Payment URI
el.btnCopyUpi.addEventListener('click', async () => {
  const uri = el.btnCopyUpi.dataset.upi || '';
  try {
    await navigator.clipboard.writeText(uri);
    showToast('UPI payment link copied!');
  } catch {
    showToast(`UPI ID: ${state.shop.shopUpiId}`);
  }
});

// New Voice Bill button
el.btnNewBill.addEventListener('click', () => {
  state.activeBill = null;
  state.lowConfidenceTarget = null;
  state.activeNormalizations = [];
  updateNavBadges();
  switchView('home');
});

// History Screen Search & Voice Lookup
el.historySearchInput.addEventListener('input', (e) => {
  state.historyQuery = e.target.value;
  renderHistoryScreen();
});

el.btnHistoryVoice.addEventListener('click', () => {
  startVoiceCapture('history', false);
});

document.querySelectorAll('[data-history-cmd]').forEach((chip) => {
  chip.addEventListener('click', () => {
    playStartChime();
    state.listenPurpose = 'history';
    handleSpokenTranscript(chip.dataset.historyCmd);
  });
});

// Single-Field Numeric Keypad Controls
el.btnKeypadClose.addEventListener('click', closeNumericKeypad);
el.keypadModal.addEventListener('click', (e) => {
  if (e.target === el.keypadModal) closeNumericKeypad();
});

document.querySelectorAll('.kp-key').forEach((keyBtn) => {
  keyBtn.addEventListener('click', () => {
    playTapTick();
    const k = keyBtn.dataset.key;
    if (k === 'clear') {
      state.keypadBuffer = '';
    } else if (k === 'back') {
      state.keypadBuffer = state.keypadBuffer.slice(0, -1);
    } else if (state.keypadBuffer.length < 5) {
      state.keypadBuffer = (state.keypadBuffer === '0' ? '' : state.keypadBuffer) + k;
    }
    el.keypadValue.textContent = state.keypadBuffer || '0';
  });
});

el.btnKeypadSave.addEventListener('click', () => {
  if (!state.keypadTarget) return;
  const val = Number(state.keypadBuffer || '0');
  const target = state.keypadTarget;
  closeNumericKeypad();
  applyFieldPrice(target, val);
});

// Settings Modal
el.btnSettings.addEventListener('click', () => {
  el.inputShopName.value = state.shop.shopName;
  el.inputShopUpi.value = state.shop.shopUpiId;
  el.settingsModal.classList.remove('hidden');
});

el.btnSettingsClose.addEventListener('click', () => {
  el.settingsModal.classList.add('hidden');
});

el.settingsModal.addEventListener('click', (e) => {
  if (e.target === el.settingsModal) el.settingsModal.classList.add('hidden');
});

el.settingsForm.addEventListener('submit', (e) => {
  e.preventDefault();
  state.shop.shopName = el.inputShopName.value.trim() || state.shop.shopName;
  state.shop.shopUpiId = el.inputShopUpi.value.trim() || state.shop.shopUpiId;
  saveShopProfile(state.shop);
  applyShopProfileToUi();
  if (state.activeBill) renderBillScreen();
  el.settingsModal.classList.add('hidden');
  showToast('Shop UPI profile saved!');
});

el.btnResetSamples.addEventListener('click', () => {
  state.savedBills = resetSampleData();
  state.historyQuery = '';
  el.historySearchInput.value = '';
  updateNavBadges();
  renderRecentBills();
  renderHistoryScreen();
  el.settingsModal.classList.add('hidden');
  showToast('Pre-loaded 3 sample vehicle histories restored');
});

// Hands-Free Hardware Trigger: Bluetooth Media Button + Spacebar shortcut
if ('mediaSession' in navigator) {
  try {
    navigator.mediaSession.setActionHandler('play', () => {
      if (state.shop.handsFreeMode) startVoiceCapture(state.view === 'bill' ? 'bill_cmd' : 'home', false);
    });
    navigator.mediaSession.setActionHandler('pause', () => {
      if (state.listening) voiceSession.stopAndFinalize();
    });
  } catch {}
}

document.addEventListener('keydown', (e) => {
  const tag = (e.target?.tagName || '').toLowerCase();
  if (tag === 'input' || tag === 'textarea') return;
  if (e.code === 'Space' && state.shop.handsFreeMode && el.keypadModal.classList.contains('hidden') && el.settingsModal.classList.contains('hidden')) {
    e.preventDefault();
    startVoiceCapture(state.view === 'bill' ? 'bill_cmd' : (state.view === 'history' ? 'history' : 'home'), false);
  }
});

// ================= INITIALIZE =================
applyShopProfileToUi();
renderDemoPresets();
renderRecentBills();
renderHistoryScreen();
updateNavBadges();
