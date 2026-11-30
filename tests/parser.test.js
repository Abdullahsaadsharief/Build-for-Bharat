import test from 'node:test';
import assert from 'node:assert/strict';
import {
  parseIndianNumbers,
  normalizeRepairTerms,
  parseBillUtterance,
  applyVoiceEdit,
  classifyIntent,
  buildTtsConfirmation,
  buildMissingPriceQuestion
} from '../src/parser.js';

test('parses Hinglish Activa dictation with saade chaar sau exactly to ₹930', () => {
  const utterance = 'KA 06 AB 1234 Activa, engine oil change saade chaar sau, front brake shoe 280, labour 200, agla service 3000 km baad';
  const result = parseBillUtterance(utterance, 'auto');
  const { bill, lowConfidenceTarget, ttsConfirmation } = result;

  assert.equal(bill.vehicle_id, 'KA 06 AB 1234');
  assert.equal(bill.appliance_or_model, 'Activa');
  assert.equal(bill.items.length, 2);
  assert.equal(bill.items[0].name, 'Engine Oil Change');
  assert.equal(bill.items[0].price, 450);
  assert.equal(bill.items[1].name, 'Front Brake Shoe');
  assert.equal(bill.items[1].price, 280);
  assert.equal(bill.labour, 200);
  assert.equal(bill.total, 930);
  assert.equal(bill.next_service, '3000 km');
  assert.equal(lowConfidenceTarget, null);
  assert.equal(bill.language, 'hinglish');

  // TTS confirmation must stay <= 10 words
  const wordCount = ttsConfirmation.split(/\s+/).filter(Boolean).length;
  assert.ok(wordCount <= 10, `Expected <= 10 words, got ${wordCount}: "${ttsConfirmation}"`);
});

test('parses Kanglish Jupiter dictation with nooru aivathu & nooru to ₹570', () => {
  const utterance = 'KA 01 MJ 4821 Jupiter, air filter nooru aivathu, clutch cable 320, labour nooru, next service 2500 km';
  const { bill } = parseBillUtterance(utterance, 'auto');

  assert.equal(bill.vehicle_id, 'KA 01 MJ 4821');
  assert.equal(bill.appliance_or_model, 'TVS Jupiter');
  assert.equal(bill.items[0].name, 'Air Filter');
  assert.equal(bill.items[0].price, 150);
  assert.equal(bill.items[1].name, 'Clutch Cable');
  assert.equal(bill.items[1].price, 320);
  assert.equal(bill.labour, 100);
  assert.equal(bill.total, 570);
  assert.equal(bill.language, 'kanglish');
});

test('parses Tanglish Split AC dictation with phonetic gas refil, aayiram & munnooru to ₹1700', () => {
  const utterance = 'TN 09 CD 7712 Split AC, gas refil aayiram, capacitor munnooru, labour 400, next service 6 months';
  const { bill } = parseBillUtterance(utterance, 'auto');

  assert.equal(bill.vehicle_id, 'TN 09 CD 7712');
  assert.equal(bill.appliance_or_model, 'Split AC');
  assert.equal(bill.items[0].name, 'AC Gas Refill');
  assert.equal(bill.items[0].price, 1000);
  assert.equal(bill.items[1].name, 'Capacitor');
  assert.equal(bill.items[1].price, 300);
  assert.equal(bill.labour, 400);
  assert.equal(bill.total, 1700);
  assert.equal(bill.next_service, '6 months');
  assert.equal(bill.language, 'tanglish');
});

test('normalizes phonetic workshop slang and Indian numbers in domain dictionary', () => {
  const numRes = parseIndianNumbers('spak plag saade teen sau, brake su do sau pachas, gas refil ek hazaar');
  const termRes = normalizeRepairTerms(numRes.text);

  assert.match(termRes.text, /Spark Plug 350/);
  assert.match(termRes.text, /Brake Shoe 250/);
  assert.match(termRes.text, /AC Gas Refill 1000/);
});

test('handles Devanagari Hindi script numerals and words cleanly', () => {
  const utterance = 'KA 06 AB 1234 एक्टिवा, इंजन ऑयल साढ़े चार सौ, ब्रेक शू २८०, लेबर २००';
  const { bill } = parseBillUtterance(utterance, 'auto');

  assert.equal(bill.vehicle_id, 'KA 06 AB 1234');
  assert.equal(bill.items[0].price, 450);
  assert.equal(bill.items[1].price, 280);
  assert.equal(bill.labour, 200);
  assert.equal(bill.total, 930);
});

test('flags missing price in amber and generates targeted question without silent guessing', () => {
  const utterance = 'KA 06 AB 1234 Activa, engine aayil saade chaar sau, front brake su, labour 200';
  const { bill, lowConfidenceTarget, lowConfidenceQuestion } = parseBillUtterance(utterance, 'auto');

  assert.equal(bill.items[0].name, 'Engine Oil');
  assert.equal(bill.items[0].price, 450);
  assert.equal(bill.items[1].name, 'Front Brake Shoe');
  assert.equal(bill.items[1].price, null);
  assert.equal(bill.items[1].confidence, 'low');
  assert.ok(lowConfidenceTarget);
  assert.equal(lowConfidenceTarget.name, 'Front Brake Shoe');
  assert.equal(lowConfidenceQuestion, 'Front Brake Shoe ka price kitna hai?');
  assert.equal(bill.total, 650); // Never guesses missing price silently
});

test('applies surgical voice edits without forcing re-recording', () => {
  const { bill } = parseBillUtterance(
    'KA 06 AB 1234 Activa, engine oil change 450, front brake shoe 280, labour 200',
    'hinglish'
  );

  // Edit 1: Update labour ("Labour 200 nahi, 250 karo")
  const edit1 = applyVoiceEdit(bill, 'Labour 200 nahi, 250 karo');
  assert.equal(edit1.changed, true);
  assert.equal(edit1.bill.labour, 250);
  assert.equal(edit1.bill.total, 980);
  assert.ok(edit1.summaryTts.split(/\s+/).length <= 10);

  // Edit 2: Remove item ("Brake shoe hatao")
  const edit2 = applyVoiceEdit(edit1.bill, 'Brake shoe hatao');
  assert.equal(edit2.changed, true);
  assert.equal(edit2.bill.items.length, 1);
  assert.equal(edit2.bill.total, 700);

  // Edit 3: Add item ("Spark plug 180 add karo")
  const edit3 = applyVoiceEdit(edit2.bill, 'Spark plug 180 add karo');
  assert.equal(edit3.changed, true);
  assert.equal(edit3.bill.items.length, 2);
  assert.equal(edit3.bill.total, 880);
});

test('classifies confirmation, history lookup, price answer, and edit intents accurately', () => {
  const draftCtx = {
    hasActiveDraftBill: true,
    isLocked: false,
    activeItems: [{ name: 'Front Brake Shoe', price: 280 }]
  };

  assert.equal(classifyIntent('Haan, bhej do', draftCtx).intent, 'confirm');
  assert.equal(classifyIntent('Sari', draftCtx).intent, 'confirm');
  assert.equal(classifyIntent('Labour 200 nahi, 250 karo', draftCtx).intent, 'edit_bill');
  assert.equal(classifyIntent('Brake shoe hatao', draftCtx).intent, 'edit_bill');

  const hist = classifyIntent('KA 06 AB 1234 ka purana bill dikhao', draftCtx);
  assert.equal(hist.intent, 'history_lookup');
  assert.equal(hist.vehicleId, 'KA 06 AB 1234');

  const priceAns = classifyIntent('do sau assi', { awaitingPriceFor: { name: 'Front Brake Shoe' } });
  assert.equal(priceAns.intent, 'price_answer');
  assert.equal(priceAns.price, 280);
});

test('keeps all spoken TTS confirmations and follow-up questions under 10 words', () => {
  const { bill } = parseBillUtterance('KA 06 AB 1234 Activa, engine oil 450, brake shoe 280, labour 200');
  for (const lang of ['hinglish', 'kanglish', 'tanglish', 'english']) {
    const conf = buildTtsConfirmation({ ...bill, language: lang });
    const q = buildMissingPriceQuestion('Front Brake Shoe', lang);
    assert.ok(conf.split(/\s+/).length <= 10, `Confirmation too long (${lang}): ${conf}`);
    assert.ok(q.split(/\s+/).length <= 10, `Question too long (${lang}): ${q}`);
  }
});
