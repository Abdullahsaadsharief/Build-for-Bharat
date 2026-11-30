/**
 * BolBill Domain Dictionaries — Hinglish, Kanglish, Tanglish & Indian English
 * Deterministic local dictionaries (zero API keys required) for:
 *  - Indian number phrasing (fractional idioms, compound words, native scripts)
 *  - Phonetic repair terms (two-wheeler, electrical, AC/appliance)
 *  - Vehicle/appliance models
 *  - Voice commands (confirm, edit, delete, add, history lookup)
 *  - Demo Voice Presets (English, Hinglish, Kanglish, Tanglish)
 */

export const NATIVE_DIGIT_MAP = {
  // Devanagari
  '०': '0', '१': '1', '२': '2', '३': '3', '४': '4',
  '५': '5', '६': '6', '७': '7', '८': '8', '९': '9',
  // Kannada
  '೦': '0', '೧': '1', '೨': '2', '೩': '3', '೪': '4',
  '೫': '5', '೬': '6', '೭': '7', '೮': '8', '೯': '9',
  // Tamil
  '௦': '0', '௧': '1', '௨': '2', '௩': '3', '௪': '4',
  '௫': '5', '௬': '6', '௭': '7', '௮': '8', '௯': '9'
};

/**
 * Ordered longest-first compound Indian number phrases -> numeric value.
 * Handles Hindi/Hinglish, Kannada/Kanglish, Tamil/Tanglish, Indian English & native scripts.
 */
export const INDIAN_NUMBER_PHRASES = [
  // Fractional Hindi/Hinglish thousands
  ['saade chaar hazaar', 4500], ['saade char hazaar', 4500], ['saade chaar hazar', 4500],
  ['saade teen hazaar', 3500], ['saade teen hazar', 3500],
  ['saade do hazaar', 2500], ['saade do hazar', 2500],
  ['dhai hazaar', 2500], ['dhai hazar', 2500], ['ढाई हजार', 2500], ['ढाई हज़ार', 2500],
  ['saade ek hazaar', 1500], ['saade ek hazar', 1500],
  ['dedh hazaar', 1500], ['dedh hazar', 1500], ['डेढ़ हजार', 1500], ['डेढ़ हज़ार', 1500],
  ['sawa hazaar', 1250], ['sawa hazar', 1250],
  ['paune do hazaar', 1750], ['paune do hazar', 1750],

  // Whole thousands (Hindi/Hinglish/Kannada/Tamil/English)
  ['paanch hazaar', 5000], ['panch hazar', 5000], ['पांच हजार', 5000], ['five thousand', 5000],
  ['chaar hazaar', 4000], ['char hazar', 4000], ['चार हजार', 4000], ['four thousand', 4000],
  ['teen hazaar', 3000], ['teen hazar', 3000], ['तीन हजार', 3000], ['three thousand', 3000],
  ['do hazaar', 2000], ['do hazar', 2000], ['दो हजार', 2000], ['two thousand', 2000],
  ['ek hazaar', 1000], ['ek hazar', 1000], ['एक हजार', 1000], ['एक हज़ार', 1000], ['one thousand', 1000],
  ['eradu saavira', 2000], ['eradu savira', 2000], ['ondu saavira', 1000], ['ondu savira', 1000],
  ['rendu aayiram', 2000], ['oru aayiram', 1000],
  ['aayiram', 1000], ['ayiram', 1000], ['saavira', 1000], ['savira', 1000], ['hazaar', 1000], ['hazar', 1000],

  // Fractional Hindi/Hinglish hundreds
  ['saade nau sau', 950], ['sade nau sau', 950], ['साढ़े नौ सौ', 950],
  ['saade aath sau', 850], ['sade aath sau', 850], ['साढ़े आठ सौ', 850],
  ['saade saat sau', 750], ['sade saat sau', 750], ['साढ़े सात सौ', 750],
  ['saade chhe sau', 650], ['saade che sau', 650], ['sade che sau', 650], ['साढ़े छह सौ', 650],
  ['saade paanch sau', 550], ['saade panch sau', 550], ['sade panch sau', 550], ['साढ़े पांच सौ', 550],
  ['saade chaar sau', 450], ['saade char sau', 450], ['sade char sau', 450], ['sade chaar sau', 450], ['साढ़े चार सौ', 450], ['साढे चार सौ', 450],
  ['saade teen sau', 350], ['sade teen sau', 350], ['साढ़े तीन सौ', 350], ['साढे तीन सौ', 350],
  ['saade do sau', 250], ['sade do sau', 250],
  ['paune paanch sau', 475], ['paune chaar sau', 375], ['paune teen sau', 275], ['paune do sau', 175],
  ['sawa chaar sau', 425], ['sawa teen sau', 325], ['sawa do sau', 225], ['sawa sau', 125], ['सवा सौ', 125],
  ['dhai sau', 250], ['dhaai sau', 250], ['ढाई सौ', 250],
  ['dedh sau', 150], ['derh sau', 150], ['डेढ़ सौ', 150],

  // Kannada/Kanglish compound hundreds
  ['eradu nooru aivathu', 250], ['eradu noora aivathu', 250],
  ['mooru nooru aivathu', 350], ['mooru noora aivathu', 350],
  ['naalku nooru aivathu', 450], ['naalku noora aivathu', 450],
  ['nooru aivathu', 150], ['noora aivathu', 150], ['nooru aivattu', 150], ['noora aivattu', 150],
  ['ombattu nooru', 900], ['entu nooru', 800], ['elu nooru', 700], ['aaru nooru', 600],
  ['naalku nooru', 400], ['nalku nooru', 400], ['mooru nooru', 300], ['muru nooru', 300],
  ['eradu nooru', 200], ['yeradu nooru', 200], ['ondu nooru', 100],

  // Tamil/Tanglish compound hundreds
  ['nooru ambathu', 150], ['noorthi ambathu', 150], ['irunooru ambathu', 250],
  ['thollayiram', 900], ['ennooru', 800], ['ezhunooru', 700], ['arunooru', 600],
  ['ainooru', 500], ['aynooru', 500], ['naanooru', 400], ['nanooru', 400],
  ['munnooru', 300], ['munooru', 300], ['irunooru', 200], ['irunuru', 200],

  // Hindi/Hinglish compound hundreds + tens (e.g., "do sau pachas", "do sau assi")
  ['ek sau pachas', 150], ['ek sau assi', 180], ['ek sau bees', 120], ['ek sau tees', 130], ['ek sau chaalis', 140],
  ['do sau pachas', 250], ['do sau pachaas', 250], ['दो सौ पचास', 250],
  ['do sau assi', 280], ['दो सौ अस्सी', 280],
  ['do sau bees', 220], ['do sau tees', 230], ['do sau chaalis', 240], ['do sau saath', 260], ['do sau sattar', 270],
  ['teen sau pachas', 350], ['teen sau pachaas', 350], ['तीन सौ पचास', 350],
  ['teen sau bees', 320], ['teen sau assi', 380],
  ['chaar sau pachas', 450], ['char sau pachas', 450], ['चार सौ पचास', 450],
  ['paanch sau pachas', 550], ['panch sau pachas', 550],
  ['chhe sau pachas', 650], ['saat sau pachas', 750], ['aath sau pachas', 850],

  // Exact hundreds (Hindi/Hinglish/English/Kannada/Tamil)
  ['nau sau', 900], ['नौ सौ', 900], ['nine hundred', 900],
  ['aath sau', 800], ['आठ सौ', 800], ['eight hundred', 800],
  ['saat sau', 700], ['सात सौ', 700], ['seven hundred', 700],
  ['chhe sau', 600], ['che sau', 600], ['छह सौ', 600], ['six hundred', 600],
  ['paanch sau', 500], ['panch sau', 500], ['पांच सौ', 500], ['पाँच सौ', 500], ['five hundred', 500],
  ['chaar sau', 400], ['char sau', 400], ['चार सौ', 400], ['four hundred', 400],
  ['teen sau', 300], ['तीन सौ', 300], ['three hundred', 300],
  ['do sau', 200], ['दो सौ', 200], ['two hundred', 200],
  ['ek sau', 100], ['एक सौ', 100], ['one hundred', 100],
  ['nooru', 100], ['nuru', 100], ['सौ', 100], ['sau', 100],

  // Common standalone tens (Hindi/Kannada/Tamil)
  ['nabbe', 90], ['assi', 80], ['sattar', 70], ['saath', 60],
  ['pachas', 50], ['pachaas', 50], ['पचास', 50], ['aivathu', 50], ['aivattu', 50], ['ambathu', 50],
  ['chaalis', 40], ['chalis', 40], ['tees', 30], ['bees', 20],
  ['pachis', 25], ['pachees', 25], ['pachattar', 75]
];

/**
 * Phonetic repair term dictionary (ordered longest-first when applied).
 * Normalizes Indian-accented STT output and vernacular garage slang into crisp bill labels.
 */
export const PHONETIC_REPAIR_TERMS = [
  // Two-wheeler & scooter parts
  { variants: ['engine oil change', 'enjin oil change', 'engine aayil change', 'enjin aayil change', 'oil change', 'aayil change', 'इंजन ऑयल चेंज'], canonical: 'Engine Oil Change' },
  { variants: ['engine oil', 'enjin oil', 'engine aayil', 'enjin aayil', 'engine oyl', 'mobil oil', 'mobiloil', 'aayil', 'इंजन ऑयल', 'ऑयल'], canonical: 'Engine Oil' },
  { variants: ['front brake shoe', 'front break shoe', 'front brake su', 'front brek su', 'front brek shoe', 'फ्रंट ब्रेक शू'], canonical: 'Front Brake Shoe' },
  { variants: ['rear brake shoe', 'back brake shoe', 'rear brake su', 'back brake su', 'rear brek su', 'रियर ब्रेक शू'], canonical: 'Rear Brake Shoe' },
  { variants: ['disc brake pad', 'disk brake pad', 'disc pad', 'disk pad', 'brake pad', 'break pad'], canonical: 'Disc Brake Pad' },
  { variants: ['brake shoe', 'break shoe', 'brake su', 'brek su', 'brek shoe', 'brakeshoe', 'ब्रेक शू'], canonical: 'Brake Shoe' },
  { variants: ['brake cable', 'break cable', 'brake wire', 'brek wire', 'brake tar'], canonical: 'Brake Cable' },
  { variants: ['clutch cable', 'klach cable', 'clutch wire', 'klach wire', 'clutch tar', 'kalach cable', 'क्लच केबल'], canonical: 'Clutch Cable' },
  { variants: ['clutch plate', 'klach plate', 'kalach plate'], canonical: 'Clutch Plate' },
  { variants: ['accelerator cable', 'accel cable', 'race wire', 'race cable'], canonical: 'Accelerator Cable' },
  { variants: ['spark plug', 'spak plag', 'spark plag', 'ispaark plug', 'sparkplug', 'स्पार्क प्लग'], canonical: 'Spark Plug' },
  { variants: ['air filter', 'eyer filter', 'air filtar', 'airfilter', 'एयर फिल्टर'], canonical: 'Air Filter' },
  { variants: ['oil filter', 'aayil filter', 'oil filtar'], canonical: 'Oil Filter' },
  { variants: ['chain sprocket', 'chen sproket', 'chain set', 'chen set', 'chain spoket', 'चेन स्प्रॉकेट'], canonical: 'Chain Sprocket' },
  { variants: ['chain lubrication', 'chain lube', 'chain tightening', 'chain tight'], canonical: 'Chain Service' },
  { variants: ['tyre puncture', 'tire puncture', 'panchar', 'punchar', 'puncture', 'पंचर'], canonical: 'Tyre Puncture' },
  { variants: ['tubeless valve', 'tyre valve', 'tube change', 'tyre tube', 'front tube', 'rear tube'], canonical: 'Tyre Tube' },
  { variants: ['battery charge', 'battery charging', 'batri charge', 'batri charging'], canonical: 'Battery Charging' },
  { variants: ['new battery', 'battery change', 'battery replace', 'batri change'], canonical: 'Battery Replacement' },
  { variants: ['headlight bulb', 'head light bulb', 'hedlight bulb', 'bulb change', 'led bulb'], canonical: 'Headlight Bulb' },
  { variants: ['indicator bulb', 'indicator change', 'indikator'], canonical: 'Indicator Assembly' },
  { variants: ['side mirror', 'mirror change', 'sheesha', 'mirror'], canonical: 'Side Mirror' },
  { variants: ['kick spring', 'kick lever', 'kik spring'], canonical: 'Kick Spring' },
  { variants: ['carburetor cleaning', 'carburettor cleaning', 'carburator clean', 'carb clean'], canonical: 'Carburettor Cleaning' },
  { variants: ['fork oil seal', 'shocker seal', 'fork seal', 'shocker repair'], canonical: 'Fork Oil Seal' },
  { variants: ['full service', 'general service', 'genral service', 'periodic service', 'servicing', 'फुल सर्विस'], canonical: 'General Service' },
  { variants: ['water wash', 'foam wash', 'washing', 'dhulai'], canonical: 'Water Wash' },
  { variants: ['horn change', 'horn replace', 'horan'], canonical: 'Horn Replacement' },
  { variants: ['coolant top up', 'coolant change', 'coolant', 'kulant'], canonical: 'Coolant Top-Up' },
  { variants: ['seat cover', 'sit cover'], canonical: 'Seat Cover' },

  // AC & Home Appliance terms
  { variants: ['ac gas refill', 'gas refil', 'gas refill', 'gas charging', 'ac gas', 'gas top up', 'गैस रिफिल'], canonical: 'AC Gas Refill' },
  { variants: ['jet pump service', 'jet wash', 'ac jet service', 'ac cleaning', 'ac service', 'ac servicing'], canonical: 'AC Jet Service' },
  { variants: ['capacitor change', 'capacitor replace', 'capasitor', 'kapasitor', 'capacitor', 'fan condenser', 'condensor', 'condenser', 'कैपेसिटर'], canonical: 'Capacitor' },
  { variants: ['pcb repair', 'pcb board', 'motherboard repair', 'inverter pcb'], canonical: 'PCB Repair' },
  { variants: ['drain pipe', 'water leakage fix', 'water leak', 'drain clean'], canonical: 'Drain Pipe & Leak Fix' },
  { variants: ['copper pipe', 'flare nut', 'gas valve'], canonical: 'Copper Pipe & Valve' },
  { variants: ['compressor relay', 'overload protector', 'relay switch', 'compressor'], canonical: 'Compressor Service' },
  { variants: ['thermostat', 'temp sensor', 'temperature sensor', 'coil sensor'], canonical: 'Temperature Sensor' },

  // Electrician terms
  { variants: ['mcb change', 'mcb switch', 'em si bi', 'mcb', 'breaker switch'], canonical: 'MCB Switch' },
  { variants: ['switch board', 'switchbord', 'switch bord', 'modular switch', 'socket change', 'power socket'], canonical: 'Switch & Socket' },
  { variants: ['fan regulator', 'regulator change', 'dimmer'], canonical: 'Fan Regulator' },
  { variants: ['ceiling fan repair', 'fan winding', 'fan bearing', 'fan coil'], canonical: 'Ceiling Fan Repair' },
  { variants: ['wiring repair', 'wairing', 'wire change', 'house wiring', 'short circuit fix', 'short circuit'], canonical: 'Wiring Repair' },
  { variants: ['geyser element', 'heating coil', 'geyser repair', 'geyser thermostat'], canonical: 'Geyser Heating Element' },
  { variants: ['inverter wiring', 'inverter connection', 'stabilizer repair'], canonical: 'Inverter Connection' }
];

export const VEHICLE_AND_APPLIANCE_MODELS = [
  'Honda Activa 6G', 'Honda Activa', 'Activa 6G', 'Activa 5G', 'Activa 125', 'Activa', 'एक्टिवा',
  'TVS Jupiter', 'Jupiter', 'TVS Ntorq', 'Ntorq', 'TVS Apache', 'Apache', 'TVS XL100',
  'Suzuki Access 125', 'Access 125', 'Access', 'Burgman',
  'Honda Shine', 'Shine', 'Honda Dio', 'Dio', 'Honda Unicorn', 'Unicorn', 'SP 125',
  'Hero Splendor', 'Splendor', 'Hero Passion', 'Passion', 'HF Deluxe', 'Glamour', 'Maestro', 'Pleasure',
  'Bajaj Pulsar', 'Pulsar', 'Bajaj Platina', 'Platina', 'Chetak', 'CT 100', 'Avenger',
  'Royal Enfield Classic 350', 'Classic 350', 'Royal Enfield', 'Bullet', 'Meteor', 'Hunter 350',
  'Yamaha FZ', 'Yamaha R15', 'Fascino', 'RayZR',
  'Ola S1', 'Ather 450X', 'Ather', 'iQube',
  'LG 1.5T Split AC', 'LG Split AC', 'Daikin Split AC', 'Voltas Split AC', 'Blue Star AC',
  'Split AC', 'Window AC', 'Inverter AC', 'AC Unit',
  'Washing Machine', 'Refrigerator', 'Fridge', 'Geyser', 'Ceiling Fan', 'MCB Board', 'Inverter', 'Water Purifier'
];

export const MODEL_CANONICAL_MAP = {
  'एक्टिवा': 'Activa',
  'activa': 'Activa',
  'honda activa': 'Honda Activa',
  'activa 6g': 'Activa 6G',
  'jupiter': 'TVS Jupiter',
  'tvs jupiter': 'TVS Jupiter',
  'shine': 'Honda Shine',
  'honda shine': 'Honda Shine',
  'splendor': 'Hero Splendor',
  'pulsar': 'Bajaj Pulsar',
  'access': 'Suzuki Access 125',
  'access 125': 'Suzuki Access 125',
  'split ac': 'Split AC',
  'window ac': 'Window AC',
  'inverter ac': 'Inverter AC'
};

export const LABOUR_KEYWORDS = [
  'labour charge', 'labor charge', 'labour', 'labor', 'lebar', 'lebor',
  'service charge', 'visiting charge', 'mazdoori', 'majduri', 'majdoori',
  'coolie', 'kooli', 'charge', 'लेबर', 'मजदूरी', 'चार्ज'
];

export const CONFIRM_KEYWORDS = [
  'haan', 'han', 'ha', 'yes', 'yeah', 'confirm', 'bhej do', 'bhejdo', 'bhejo',
  'send', 'ok', 'okay', 'done', 'lock', 'save', 'finalize',
  'sari', 'seri', 'haudu', 'howdu', 'kalsi', 'kalisi',
  'aama', 'ama', 'anuppu', 'anupu', 'pothum',
  'हाँ', 'हां', 'भेज दो', 'कन्फर्म', 'ठीक है', 'ಸರಿ', 'ಹೌದು', 'சரி', 'ஆமா'
];

export const REMOVE_KEYWORDS = [
  'hatao', 'hata do', 'hatado', 'nikalo', 'nikal do', 'remove', 'delete',
  'cancel', 'drop', 'thegi', 'tegi', 'beda', 'eduthuru', 'venda',
  'हटाओ', 'हटा दो', 'निकालो'
];

export const ADD_KEYWORDS = [
  'add karo', 'add', 'jodo', 'jod do', 'daal do', 'dal do', 'plus', 'extra',
  'serisu', 'seru', 'जोड़ो', 'ऐड करो'
];

export const HISTORY_KEYWORDS = [
  'purana bill', 'purana record', 'purana history', 'pichla bill', 'pichla service',
  'last service', 'last bill', 'service history', 'old bill', 'history dikhao',
  'bill dikhao', 'record dikhao', 'history', 'haleya bill', 'pazhaya bill',
  'पुराना बिल', 'हिस्ट्री', 'पिछला बिल'
];

export const LANGUAGE_MARKERS = {
  hinglish: ['saade', 'chaar', 'sau', 'agla', 'baad', 'nahi', 'karo', 'hatao', 'haan', 'bhej', 'purana', 'dikhao', 'kitna', 'hai', 'hazaar', 'pachas', 'dedh', 'dhai', 'साढ़े', 'हाँ', 'भेज', 'अगला'],
  kanglish: ['nooru', 'aivathu', 'eradu', 'mooru', 'naalku', 'saavira', 'haudu', 'sari', 'kalsi', 'eshtu', 'mundina', 'thegi', 'beda', 'haleya', 'ಸರಿ', 'ಹೌದು'],
  tanglish: ['aayiram', 'munnooru', 'irunooru', 'naanooru', 'ainooru', 'ambathu', 'aama', 'anuppu', 'adutha', 'maasam', 'evlo', 'pazhaya', 'venda', 'சரி', 'ஆமா']
};

/**
 * One-click Demo Voice Presets for testing without a microphone
 */
export const DEMO_VOICE_PRESETS = [
  {
    id: 'hinglish-activa',
    label: 'Hinglish · Activa',
    badge: 'Hinglish',
    lang: 'hinglish',
    type: 'bill',
    transcript: 'KA 06 AB 1234 Activa, engine oil change saade chaar sau, front brake shoe 280, labour 200, agla service 3000 km baad'
  },
  {
    id: 'kanglish-jupiter',
    label: 'Kanglish · Jupiter',
    badge: 'Kanglish',
    lang: 'kanglish',
    type: 'bill',
    transcript: 'KA 01 MJ 4821 Jupiter, air filter nooru aivathu, clutch cable 320, labour nooru, next service 2500 km'
  },
  {
    id: 'tanglish-ac',
    label: 'Tanglish · Split AC',
    badge: 'Tanglish',
    lang: 'tanglish',
    type: 'bill',
    transcript: 'TN 09 CD 7712 Split AC, gas refil aayiram, capacitor munnooru, labour 400, next service 6 months'
  },
  {
    id: 'english-shine',
    label: 'English · Shine',
    badge: 'English',
    lang: 'english',
    type: 'bill',
    transcript: 'MH 12 DE 9011 Honda Shine, spak plag 180, chain sprocket 650, labour 250, next service 4000 km'
  },
  {
    id: 'missing-price',
    label: 'Missing Price (Amber)',
    badge: 'Edge Case',
    lang: 'hinglish',
    type: 'missing',
    transcript: 'KA 06 AB 1234 Activa, engine aayil saade chaar sau, front brake su, labour 200, agla service 3000 km baad'
  },
  {
    id: 'history-lookup',
    label: 'History Lookup',
    badge: 'Lookup',
    lang: 'hinglish',
    type: 'history',
    transcript: 'KA 06 AB 1234 ka purana bill dikhao'
  }
];
