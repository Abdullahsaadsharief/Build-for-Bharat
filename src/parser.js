/**
 * BolBill Deterministic Voice Parser & Local Fallback NLP Engine
 * Converts code-mixed Hinglish / Kanglish / Tanglish / Indian English speech
 * into structured bill JSON, voice edits, and history lookups — zero API keys.
 */

import {
  NATIVE_DIGIT_MAP,
  INDIAN_NUMBER_PHRASES,
  PHONETIC_REPAIR_TERMS,
  VEHICLE_AND_APPLIANCE_MODELS,
  MODEL_CANONICAL_MAP,
  LABOUR_KEYWORDS,
  CONFIRM_KEYWORDS,
  REMOVE_KEYWORDS,
  ADD_KEYWORDS,
  HISTORY_KEYWORDS,
  LANGUAGE_MARKERS
} from './dictionaries.js';

function escapeRegex(str) {
  return str.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

function isAsciiWord(str) {
  return /^[a-z0-9\s-]+$/i.test(str);
}

/**
 * Convert Devanagari / Kannada / Tamil numerals to ASCII digits
 */
export function normalizeNativeDigits(text) {
  if (!text) return '';
  return String(text).replace(/[०-९೦-೯௦-௯]/g, (ch) => NATIVE_DIGIT_MAP[ch] || ch);
}

/**
 * Detect dominant Indian code-mix language from spoken transcript
 */
export function detectLanguageMix(transcript, fallback = 'hinglish') {
  const lower = String(transcript || '').toLowerCase();
  if (/[\u0900-\u097F]/.test(lower)) return 'hinglish';
  if (/[\u0C80-\u0CFF]/.test(lower)) return 'kanglish';
  if (/[\u0B80-\u0BFF]/.test(lower)) return 'tanglish';

  const scores = { hinglish: 0, kanglish: 0, tanglish: 0 };
  for (const [lang, markers] of Object.entries(LANGUAGE_MARKERS)) {
    for (const marker of markers) {
      const re = isAsciiWord(marker)
        ? new RegExp(`\\b${escapeRegex(marker)}\\b`, 'i')
        : new RegExp(escapeRegex(marker), 'i');
      if (re.test(lower)) scores[lang] += 1;
    }
  }

  const best = Object.entries(scores).sort((a, b) => b[1] - a[1])[0];
  if (best && best[1] > 0) return best[0];
  if (fallback && fallback !== 'auto') return fallback;
  return 'english';
}

/**
 * Replace spoken Indian number words ("saade chaar sau" -> "450")
 * and return normalized text + trace of every replacement made.
 */
export function parseIndianNumbers(inputText) {
  let text = normalizeNativeDigits(String(inputText || '').normalize('NFC'));
  const normalizations = [];

  // Normalize ₹ / Rs. / rupees noise markers while keeping values intact
  text = text.replace(/₹\s*(\d+)/g, '$1');
  text = text.replace(/\b(?:rs\.?|rupees?|rupaye|rupaiye|rupaiya|rupee)\b/gi, ' ');

  for (const [rawPhrase, value] of INDIAN_NUMBER_PHRASES) {
    const phrase = rawPhrase.normalize('NFC');
    const pattern = isAsciiWord(phrase)
      ? new RegExp(`\\b${escapeRegex(phrase)}\\b`, 'gi')
      : new RegExp(escapeRegex(phrase), 'gi');

    if (pattern.test(text)) {
      text = text.replace(pattern, (match) => {
        normalizations.push({
          from: match,
          to: `₹${value}`,
          numeric: value,
          type: 'number'
        });
        return String(value);
      });
    }
  }

  return { text: text.replace(/\s+/g, ' ').trim(), normalizations };
}

// Precompute single-pass longest-first phonetic repair lookup so replacements never cascade
const REPAIR_TERM_MAP = new Map();
const REPAIR_TERM_PATTERNS = [];
(() => {
  const allEntries = [];
  for (const group of PHONETIC_REPAIR_TERMS) {
    allEntries.push({ phrase: group.canonical.normalize('NFC'), canonical: group.canonical });
    for (const variant of group.variants) {
      allEntries.push({ phrase: variant.normalize('NFC'), canonical: group.canonical });
    }
  }
  allEntries.sort((a, b) => b.phrase.length - a.phrase.length);

  for (const { phrase, canonical } of allEntries) {
    const key = phrase.toLowerCase();
    if (REPAIR_TERM_MAP.has(key)) continue;
    REPAIR_TERM_MAP.set(key, canonical);
    REPAIR_TERM_PATTERNS.push(
      isAsciiWord(phrase) ? `\\b${escapeRegex(phrase)}\\b` : escapeRegex(phrase)
    );
  }
})();
const SINGLE_PASS_REPAIR_RE = new RegExp(REPAIR_TERM_PATTERNS.join('|'), 'gi');

/**
 * Normalize phonetic workshop slang ("spak plag" -> "Spark Plug", "brake su" -> "Brake Shoe")
 * Uses a single-pass longest-first regex so canonical replacements never cascade.
 */
export function normalizeRepairTerms(inputText) {
  const source = String(inputText || '').normalize('NFC');
  const normalizations = [];

  const text = source.replace(SINGLE_PASS_REPAIR_RE, (match) => {
    const canonical = REPAIR_TERM_MAP.get(match.toLowerCase());
    if (!canonical) return match;
    if (match.toLowerCase() !== canonical.toLowerCase()) {
      normalizations.push({
        from: match,
        to: canonical,
        type: 'term'
      });
    }
    return canonical;
  });

  return { text, normalizations };
}

/**
 * Extract Indian Vehicle Registration Number (e.g. KA 06 AB 1234, TN-09-CD-7712, DL 8C 1234)
 */
export function extractVehicleId(text) {
  const cleaned = normalizeNativeDigits(text).toUpperCase();
  // Full standard Indian plate: 2 state letters + 1-2 digits + 1-3 series letters + 3-4 digits
  const fullPlate = cleaned.match(/\b([A-Z]{2})[\s-]?(\d{1,2})[\s-]?([A-Z]{1,3})[\s-]?(\d{3,4})\b/);
  if (fullPlate) {
    const state = fullPlate[1];
    const rto = fullPlate[2].padStart(2, '0');
    const series = fullPlate[3];
    const num = fullPlate[4];
    return {
      vehicleId: `${state} ${rto} ${series} ${num}`,
      matchedRaw: fullPlate[0]
    };
  }

  // Short spoken plate: e.g., "KA 06 1234"
  const shortPlate = cleaned.match(/\b(KA|MH|TN|DL|UP|GJ|RJ|AP|TS|KL|WB|HR|PB|MP|BR|OR|OD|CG|JH|UK|GA|HP|JK|AS|CH)[\s-]?(\d{1,2})[\s-]?(\d{4})\b/);
  if (shortPlate) {
    return {
      vehicleId: `${shortPlate[1]} ${shortPlate[2].padStart(2, '0')} ${shortPlate[3]}`,
      matchedRaw: shortPlate[0]
    };
  }

  return { vehicleId: '', matchedRaw: '' };
}

/**
 * Extract 10-digit Indian mobile number (customer ID / WhatsApp target)
 */
export function extractPhoneNumber(text) {
  const digitsOnly = normalizeNativeDigits(text).replace(/(?:\+91|91)?[\s-]?([6-9]\d{9})\b/g, ' PHONE:$1 ');
  const m = digitsOnly.match(/PHONE:([6-9]\d{9})/);
  if (m) return m[1];

  // Spoken spaced digits like "98765 43210"
  const spaced = normalizeNativeDigits(text).match(/\b([6-9]\d{4})[\s-]+(\d{5})\b/);
  if (spaced) return `${spaced[1]}${spaced[2]}`;

  return '';
}

/**
 * Extract vehicle/appliance model name
 */
export function extractModel(text) {
  const sorted = [...VEHICLE_AND_APPLIANCE_MODELS].sort((a, b) => b.length - a.length);
  for (const model of sorted) {
    const re = isAsciiWord(model)
      ? new RegExp(`\\b${escapeRegex(model)}\\b`, 'i')
      : new RegExp(escapeRegex(model), 'i');
    const m = text.match(re);
    if (m) {
      const canonical = MODEL_CANONICAL_MAP[model.toLowerCase()] || model;
      return { model: canonical, matchedRaw: m[0] };
    }
  }
  return { model: '', matchedRaw: '' };
}

/**
 * Extract next-service reminder interval (e.g., "3000 km", "6 months", "90 days")
 */
export function extractNextService(text) {
  const patterns = [
    /(?:agla|next|mundina|adutha|after|अगला)\s*(?:service|servicing|सर्विस)?\s*(?:after|in|ke)?\s*(\d{2,5})\s*(?:km|kms|kilometer|kilometers|kilometre|किमी)\s*(?:baad|bad|later|after|mein|me|के बाद)?/i,
    /(?:agla|next|mundina|adutha|अगला)\s*(?:service|servicing|सर्विस)?\s*(?:after|in|ke)?\s*(\d{1,2})\s*(?:months?|mahine|mahina|maasam|tingalu|महीने)\s*(?:baad|bad|later|after)?/i,
    /(?:agla|next|mundina|adutha|अगला)\s*(?:service|servicing|सर्विस)?\s*(?:after|in|ke)?\s*(\d{1,3})\s*(?:days?|din|dina|naal|दिन)\s*(?:baad|bad|later|after)?/i,
    /(\d{3,5})\s*(?:km|kms|kilometer|kilometers)\s*(?:baad|bad|later|service)/i
  ];

  for (const pat of patterns) {
    const m = text.match(pat);
    if (m) {
      const val = m[1];
      const lower = m[0].toLowerCase();
      let unit = 'km';
      if (/month|mahin|maasam|tingalu|महीने/.test(lower)) unit = Number(val) === 1 ? 'month' : 'months';
      else if (/day|din|naal|दिन/.test(lower)) unit = Number(val) === 1 ? 'day' : 'days';
      return {
        nextService: `${val} ${unit}`,
        matchedRaw: m[0]
      };
    }
  }
  return { nextService: '', matchedRaw: '' };
}

function titleCaseClean(str) {
  const cleaned = str
    .replace(/^[\s,.;:\-–—]+|[\s,.;:\-–—]+$/g, '')
    .replace(/\b(?:aur|and|plus|with|ka|ke|ki|for|charge|price|rupees?|rs)\b$/i, '')
    .replace(/^(?:aur|and|plus|with|also|phir|fir|then|ek|one)\s+/i, '')
    .replace(/\s+/g, ' ')
    .trim();

  if (!cleaned) return '';

  // Check if already a canonical term
  for (const group of PHONETIC_REPAIR_TERMS) {
    if (group.canonical.toLowerCase() === cleaned.toLowerCase()) {
      return group.canonical;
    }
  }

  return cleaned
    .split(' ')
    .map((w) => (w.length <= 2 && /^(ac|ro|ev|mcb|pcb|led)$/i.test(w))
      ? w.toUpperCase()
      : w.charAt(0).toUpperCase() + w.slice(1).toLowerCase())
    .join(' ');
}

function splitIntoItemSegments(text) {
  // First split by explicit punctuation or connectors
  let segments = text
    .split(/[,;.\n]+|\s+(?:aur|and|plus|phir|fir|mattu|matrum)\s+/i)
    .map((s) => s.trim())
    .filter(Boolean);

  // If user dictated without commas ("Engine Oil Change 450 Front Brake Shoe 280 Labour 200"),
  // split after numbers that are followed by item words!
  const refined = [];
  for (const seg of segments) {
    const subParts = seg.split(/(?<=\b\d+)\s+(?=[A-Za-z\u0900-\u097F])/);
    for (const sp of subParts) {
      const trimmed = sp.trim();
      if (trimmed) refined.push(trimmed);
    }
  }
  return refined;
}

function isLabourSegment(seg) {
  const lower = seg.toLowerCase();
  return LABOUR_KEYWORDS.some((kw) => {
    const re = isAsciiWord(kw)
      ? new RegExp(`\\b${escapeRegex(kw)}\\b`, 'i')
      : new RegExp(escapeRegex(kw), 'i');
    return re.test(lower);
  });
}

/**
 * Compute authoritative total from items (with numeric prices) + labour
 */
export function recalculateBillTotal(bill) {
  const itemsTotal = (bill.items || []).reduce((sum, item) => {
    return sum + (typeof item.price === 'number' && !Number.isNaN(item.price) ? item.price : 0);
  }, 0);
  const labour = typeof bill.labour === 'number' && !Number.isNaN(bill.labour) ? bill.labour : 0;
  return itemsTotal + labour;
}

/**
 * Build concise spoken confirmation (strictly <= 10 words!)
 */
export function buildTtsConfirmation(bill) {
  const shortId = bill.vehicle_id
    ? bill.vehicle_id.slice(-4).trim()
    : (bill.customer_id ? bill.customer_id.slice(-4) : '');
  const label = bill.appliance_or_model || 'Job';
  const lineCount = (bill.items?.length || 0) + (bill.labour > 0 ? 1 : 0);
  const total = bill.total || 0;
  const lang = bill.language || 'hinglish';

  const prefix = shortId ? `${label} ${shortId}` : label;

  if (lang === 'kanglish') {
    return `${prefix}, ${lineCount} items, total ${total} rupees. Confirm maadbeka?`;
  }
  if (lang === 'tanglish') {
    return `${prefix}, ${lineCount} items, total ${total} rupees. Confirm pannalama?`;
  }
  if (lang === 'english') {
    return `${prefix}, ${lineCount} items, total ${total} rupees. Confirm?`;
  }
  return `${prefix}, ${lineCount} items, total ${total} rupees. Confirm karein?`;
}

/**
 * Build targeted low-confidence follow-up question (strictly <= 10 words!)
 */
export function buildMissingPriceQuestion(itemName, lang = 'hinglish') {
  if (lang === 'kanglish') return `${itemName} price eshtu?`;
  if (lang === 'tanglish') return `${itemName} price evlo?`;
  if (lang === 'english') return `What is the price for ${itemName}?`;
  return `${itemName} ka price kitna hai?`;
}

/**
 * Build concise history voice summary (strictly <= 10 words!)
 */
export function buildHistorySummaryTts(vehicleId, records, lang = 'hinglish') {
  if (!records || records.length === 0) {
    if (lang === 'kanglish') return `${vehicleId || 'Vehicle'} old bill illa.`;
    if (lang === 'tanglish') return `${vehicleId || 'Vehicle'} pazhaya bill illai.`;
    if (lang === 'english') return `No past records found for ${vehicleId || 'vehicle'}.`;
    return `${vehicleId || 'Vehicle'} ka purana bill nahi mila.`;
  }

  const latest = records[0];
  const shortLabel = latest.appliance_or_model || vehicleId;
  const parts = (latest.items || []).slice(0, 2).map((i) => i.name).join(', ');
  const dateShort = latest.dateLabel || 'last visit';

  if (lang === 'hinglish') {
    return `${shortLabel}, ${dateShort}: ${parts || 'service'}, ₹${latest.total}.`;
  }
  return `${shortLabel}, ${dateShort}: ${parts || 'service'}, ₹${latest.total}.`;
}

/**
 * Classify spoken intent given current UI context
 */
export function classifyIntent(transcript, context = {}) {
  const raw = String(transcript || '').trim();
  const { text: numText } = parseIndianNumbers(raw);
  const lower = numText.toLowerCase();

  // 1. If we are explicitly waiting for a missing price on an amber field:
  if (context.awaitingPriceFor) {
    const priceMatch = numText.match(/\b(\d{1,5})\b/);
    if (priceMatch) {
      return { intent: 'price_answer', price: Number(priceMatch[1]), raw };
    }
  }

  // 2. History lookup commands from any screen
  const isHistory = HISTORY_KEYWORDS.some((kw) => {
    const re = isAsciiWord(kw) ? new RegExp(`\\b${escapeRegex(kw)}\\b`, 'i') : new RegExp(escapeRegex(kw), 'i');
    return re.test(lower);
  });
  if (isHistory) {
    const { vehicleId } = extractVehicleId(numText);
    const phone = extractPhoneNumber(numText);
    const { model } = extractModel(numText);
    return {
      intent: 'history_lookup',
      query: vehicleId || phone || model || '',
      vehicleId,
      phone,
      model
    };
  }

  // 3. When a draft bill is open & unlocked, check confirm or surgical edit!
  if (context.hasActiveDraftBill && !context.isLocked) {
    // Check confirm (short utterance matching confirmation phrases, no numbers or edit words)
    const wordCount = lower.split(/\s+/).filter(Boolean).length;
    const hasConfirmWord = CONFIRM_KEYWORDS.some((kw) => {
      const re = isAsciiWord(kw) ? new RegExp(`\\b${escapeRegex(kw)}\\b`, 'i') : new RegExp(escapeRegex(kw), 'i');
      return re.test(lower);
    });
    const hasDigit = /\d/.test(lower);
    if (hasConfirmWord && !hasDigit && wordCount <= 5) {
      return { intent: 'confirm', raw };
    }

    // Check edit patterns: remove, add, "X nahi Y karo", "labour 250", "agla service ...", "phone ..."
    const hasRemove = REMOVE_KEYWORDS.some((kw) => new RegExp(isAsciiWord(kw) ? `\\b${escapeRegex(kw)}\\b` : escapeRegex(kw), 'i').test(lower));
    const hasAdd = ADD_KEYWORDS.some((kw) => new RegExp(isAsciiWord(kw) ? `\\b${escapeRegex(kw)}\\b` : escapeRegex(kw), 'i').test(lower));
    const hasCorrectionCue = /\b(?:nahi|nahin|karo|kardo|kar do|change|update|make|badlo|badal)\b/i.test(lower);
    const hasPlate = Boolean(extractVehicleId(numText).vehicleId);
    const isShortSingleFieldEdit = !hasPlate && wordCount <= 8 && (
      isLabourSegment(lower) ||
      hasCorrectionCue ||
      hasRemove ||
      hasAdd ||
      Boolean(extractNextService(numText).nextService) ||
      Boolean(extractPhoneNumber(numText))
    );

    // Also detect editing an existing item by name + new price (e.g. "Brake shoe 300")
    const matchesExistingItem = (context.activeItems || []).some((it) => {
      const words = it.name.toLowerCase().split(' ').filter((w) => w.length > 2);
      return words.some((w) => lower.includes(w));
    });

    if (isShortSingleFieldEdit || (!hasPlate && matchesExistingItem && wordCount <= 8)) {
      return { intent: 'edit_bill', raw };
    }
  }

  return { intent: 'new_bill', raw };
}

/**
 * Parse a full dictated job into structured BolBill JSON
 */
export function parseBillUtterance(transcript, preferredLang = 'auto') {
  const raw = String(transcript || '').trim();
  const language = detectLanguageMix(raw, preferredLang);
  const allNormalizations = [];

  // Step 1: Parse Indian number words
  const numStep = parseIndianNumbers(raw);
  allNormalizations.push(...numStep.normalizations);

  // Step 2: Normalize phonetic repair terms
  const termStep = normalizeRepairTerms(numStep.text);
  allNormalizations.push(...termStep.normalizations);

  let working = termStep.text;

  // Step 3: Extract Vehicle ID
  const { vehicleId, matchedRaw: rawVehicle } = extractVehicleId(working);
  if (rawVehicle) {
    working = working.replace(new RegExp(escapeRegex(rawVehicle), 'i'), ', ');
  }

  // Step 4: Extract Customer Phone
  const customerPhone = extractPhoneNumber(working);
  if (customerPhone) {
    working = working.replace(new RegExp(`(?:\\+91|91)?[\\s-]?${customerPhone.slice(0, 5)}[\\s-]?${customerPhone.slice(5)}`), ', ');
  }

  // Step 5: Extract Next Service interval
  const { nextService, matchedRaw: rawNext } = extractNextService(working);
  if (rawNext) {
    working = working.replace(rawNext, ', ');
  }

  // Step 6: Extract Vehicle / Appliance model
  const { model, matchedRaw: rawModel } = extractModel(working);
  if (rawModel) {
    const modelRe = isAsciiWord(rawModel)
      ? new RegExp(`\\b${escapeRegex(rawModel)}\\b`, 'i')
      : new RegExp(escapeRegex(rawModel), 'i');
    working = working.replace(modelRe, ', ');
  }

  // Step 7: Split remaining text into itemized parts & labour
  const segments = splitIntoItemSegments(working);
  const items = [];
  let labour = 0;
  let labourMentioned = false;
  let labourConfidence = 'high';

  for (const seg of segments) {
    const trimmed = seg.trim();
    if (!trimmed) continue;

    // Ignore stray filler segments
    if (/^(?:ka|ke|ki|for|bill|banao|hai|ho|gaya|rupees?|rs\.?|total|service|baad|ok|haan)$/i.test(trimmed)) {
      continue;
    }

    const nums = [...trimmed.matchAll(/\b(\d{1,6})\b/g)].map((m) => Number(m[1]));

    if (isLabourSegment(trimmed)) {
      labourMentioned = true;
      if (nums.length > 0) {
        const val = nums[nums.length - 1];
        labour = val;
        labourConfidence = (val > 0 && val <= 50000) ? 'high' : 'low';
      } else {
        labour = null;
        labourConfidence = 'low';
      }
      continue;
    }

    // Extract part name by stripping trailing/embedded price digits
    const namePart = trimmed
      .replace(/\b\d{1,6}\b/g, ' ')
      .replace(/\b(?:ka|ke|ki|cost|price|rate|charge|amount)\b/gi, ' ')
      .replace(/\s+/g, ' ')
      .trim();

    const cleanName = titleCaseClean(namePart);
    if (!cleanName || cleanName.length < 2) {
      continue;
    }

    if (nums.length > 0) {
      const price = nums[nums.length - 1];
      const isPlausible = price >= 5 && price <= 50000;
      items.push({
        id: `item-${items.length + 1}-${Date.now().toString(36)}`,
        name: cleanName,
        price: isPlausible ? price : null,
        confidence: isPlausible ? 'high' : 'low',
        reason: isPlausible ? '' : 'Check unusual price',
        raw: trimmed
      });
    } else {
      // Missing price — NEVER silently guess! Highlight in amber & ask aloud.
      items.push({
        id: `item-${items.length + 1}-${Date.now().toString(36)}`,
        name: cleanName,
        price: null,
        confidence: 'low',
        reason: 'Missing price',
        raw: trimmed
      });
    }
  }

  const bill = {
    id: `BB-${Date.now().toString(36).toUpperCase().slice(-6)}`,
    vehicle_id: vehicleId,
    customer_id: customerPhone,
    appliance_or_model: model || (vehicleId ? 'Two-Wheeler' : 'Repair Job'),
    items,
    labour: labourMentioned ? labour : 0,
    labourConfidence,
    total: 0,
    next_service: nextService || '3000 km',
    language,
    locked: false,
    createdAt: new Date().toISOString(),
    rawTranscript: raw
  };

  bill.total = recalculateBillTotal(bill);

  // Identify first low-confidence field to ask aloud
  const firstLowItem = bill.items.find((it) => it.confidence === 'low' || it.price === null);
  let lowConfidenceTarget = null;
  let lowConfidenceQuestion = '';

  if (firstLowItem) {
    lowConfidenceTarget = { kind: 'item', id: firstLowItem.id, name: firstLowItem.name };
    lowConfidenceQuestion = buildMissingPriceQuestion(firstLowItem.name, language);
  } else if (bill.labour === null || bill.labourConfidence === 'low') {
    lowConfidenceTarget = { kind: 'labour', id: 'labour', name: 'Labour' };
    lowConfidenceQuestion = buildMissingPriceQuestion('Labour', language);
  }

  return {
    bill,
    normalizations: allNormalizations,
    lowConfidenceTarget,
    lowConfidenceQuestion,
    ttsConfirmation: lowConfidenceQuestion || buildTtsConfirmation(bill)
  };
}

/**
 * Apply surgical voice edit to an existing draft bill without full re-recording
 * Examples:
 *  - "Labour 200 nahi, 250 karo"
 *  - "Brake shoe hatao"
 *  - "Engine oil 500 karo"
 *  - "Spark plug 180 add karo"
 *  - "Agla service 4000 km karo"
 *  - "Phone 9876543210"
 */
export function applyVoiceEdit(currentBill, transcript) {
  const bill = {
    ...currentBill,
    items: (currentBill.items || []).map((i) => ({ ...i }))
  };

  const numStep = parseIndianNumbers(transcript);
  const termStep = normalizeRepairTerms(numStep.text);
  const text = termStep.text;
  const lower = text.toLowerCase();
  const lang = bill.language || detectLanguageMix(transcript, 'hinglish');
  const normalizations = [...numStep.normalizations, ...termStep.normalizations];

  // 1. Phone number attachment
  const phone = extractPhoneNumber(text);
  if (phone) {
    bill.customer_id = phone;
    return {
      changed: true,
      bill,
      changedField: 'customer_id',
      normalizations,
      summaryTts: lang === 'english'
        ? `Phone updated. Total ${bill.total} rupees.`
        : `Phone save hua. Total ${bill.total} rupees.`
    };
  }

  // 2. Next service update
  const { nextService } = extractNextService(text);
  if (nextService) {
    bill.next_service = nextService;
    return {
      changed: true,
      bill,
      changedField: 'next_service',
      normalizations,
      summaryTts: lang === 'english'
        ? `Next service ${nextService}. Confirm?`
        : `Agla service ${nextService}. Confirm karein?`
    };
  }

  // 3. Remove item ("Brake shoe hatao", "Remove front brake shoe")
  const isRemove = REMOVE_KEYWORDS.some((kw) => new RegExp(isAsciiWord(kw) ? `\\b${escapeRegex(kw)}\\b` : escapeRegex(kw), 'i').test(lower));
  if (isRemove) {
    let removeIdx = -1;
    let bestScore = 0;
    bill.items.forEach((item, idx) => {
      const tokens = item.name.toLowerCase().split(/\s+/).filter((t) => t.length > 2);
      const matches = tokens.filter((t) => lower.includes(t)).length;
      if (matches > bestScore) {
        bestScore = matches;
        removeIdx = idx;
      }
    });

    if (removeIdx >= 0) {
      const removed = bill.items.splice(removeIdx, 1)[0];
      bill.total = recalculateBillTotal(bill);
      return {
        changed: true,
        bill,
        changedField: 'remove_item',
        removedName: removed.name,
        normalizations,
        summaryTts: lang === 'english'
          ? `Removed ${removed.name}. New total ${bill.total} rupees.`
          : `${removed.name} hataya. Naya total ${bill.total} rupees.`
      };
    }
  }

  // 4. Update Labour ("Labour 200 nahi, 250 karo" -> takes LAST number 250!)
  if (isLabourSegment(lower)) {
    const nums = [...text.matchAll(/\b(\d{1,6})\b/g)].map((m) => Number(m[1]));
    if (nums.length > 0) {
      const newLabour = nums[nums.length - 1];
      bill.labour = newLabour;
      bill.labourConfidence = 'high';
      bill.total = recalculateBillTotal(bill);
      return {
        changed: true,
        bill,
        changedField: 'labour',
        normalizations,
        summaryTts: lang === 'english'
          ? `Labour ${newLabour}. New total ${bill.total} rupees.`
          : `Labour ${newLabour}. Naya total ${bill.total} rupees.`
      };
    }
  }

  // 5. Update an existing item's price ("Front brake shoe 280 nahi 320 karo")
  const nums = [...text.matchAll(/\b(\d{1,6})\b/g)].map((m) => Number(m[1]));
  let matchIdx = -1;
  let bestScore = 0;
  bill.items.forEach((item, idx) => {
    const tokens = item.name.toLowerCase().split(/\s+/).filter((t) => t.length > 2);
    const matches = tokens.filter((t) => lower.includes(t)).length;
    if (matches > bestScore) {
      bestScore = matches;
      matchIdx = idx;
    }
  });

  if (matchIdx >= 0 && nums.length > 0) {
    const newPrice = nums[nums.length - 1];
    bill.items[matchIdx].price = newPrice;
    bill.items[matchIdx].confidence = 'high';
    bill.items[matchIdx].reason = '';
    bill.total = recalculateBillTotal(bill);
    return {
      changed: true,
      bill,
      changedField: bill.items[matchIdx].id,
      normalizations,
      summaryTts: lang === 'english'
        ? `${bill.items[matchIdx].name} ${newPrice}. Total ${bill.total} rupees.`
        : `${bill.items[matchIdx].name} ${newPrice}. Naya total ${bill.total} rupees.`
    };
  }

  // 6. Add a new item ("Spark plug 180 add karo")
  const isAdd = ADD_KEYWORDS.some((kw) => new RegExp(isAsciiWord(kw) ? `\\b${escapeRegex(kw)}\\b` : escapeRegex(kw), 'i').test(lower));
  if (isAdd || (matchIdx < 0 && nums.length > 0)) {
    let cleanName = text
      .replace(/\b\d{1,6}\b/g, ' ')
      .replace(/\b(?:add|karo|kardo|jodo|jod|do|dal|daal|extra|plus|serisu|seru|nahi|change|make)\b/gi, ' ')
      .replace(/\s+/g, ' ')
      .trim();
    cleanName = titleCaseClean(cleanName);
    if (cleanName && cleanName.length >= 2) {
      const price = nums.length > 0 ? nums[nums.length - 1] : null;
      const newItem = {
        id: `item-${bill.items.length + 1}-${Date.now().toString(36)}`,
        name: cleanName,
        price,
        confidence: price !== null ? 'high' : 'low',
        reason: price !== null ? '' : 'Missing price',
        raw: transcript
      };
      bill.items.push(newItem);
      bill.total = recalculateBillTotal(bill);
      return {
        changed: true,
        bill,
        changedField: newItem.id,
        normalizations,
        summaryTts: price !== null
          ? (lang === 'english'
            ? `Added ${cleanName}. New total ${bill.total} rupees.`
            : `${cleanName} add hua. Naya total ${bill.total} rupees.`)
          : buildMissingPriceQuestion(cleanName, lang)
      };
    }
  }

  return {
    changed: false,
    bill,
    changedField: null,
    normalizations,
    summaryTts: lang === 'english'
      ? 'Could not catch edit. Please repeat.'
      : 'Samajh nahi aaya. Dubara boliye.'
  };
}
