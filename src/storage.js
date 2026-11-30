/**
 * BolBill Local Storage & Pre-Loaded Sample Service Histories
 * Zero backend / zero API keys — persists bills and shop UPI settings in localStorage.
 */

const BILLS_KEY = 'bolbill_saved_bills_v1';
const PROFILE_KEY = 'bolbill_shop_profile_v1';

export const DEFAULT_SHOP_PROFILE = {
  shopName: 'Sharma Auto & Repair Works',
  shopUpiId: 'sharma.garage@upi',
  shopCity: 'Bengaluru',
  sunlightMode: false,
  handsFreeMode: true,
  preferredLang: 'hinglish'
};

/**
 * 3 realistic pre-loaded sample vehicle/appliance histories
 * so the prototype is immediately testable with voice history lookup & recent bills.
 */
export const PRELOADED_SAMPLE_BILLS = [
  {
    id: 'BB-1042',
    vehicle_id: 'KA 06 AB 1234',
    customer_id: '9845012345',
    appliance_or_model: 'Honda Activa 6G',
    items: [
      { id: 's1', name: 'General Service', price: 300, confidence: 'high' },
      { id: 's2', name: 'Air Filter', price: 180, confidence: 'high' },
      { id: 's3', name: 'Spark Plug', price: 120, confidence: 'high' }
    ],
    labour: 150,
    total: 750,
    next_service: '3000 km',
    language: 'hinglish',
    locked: true,
    createdAt: '2026-10-18T11:20:00+05:30',
    dateLabel: '18 Oct'
  },
  {
    id: 'BB-1019',
    vehicle_id: 'KA 06 AB 1234',
    customer_id: '9845012345',
    appliance_or_model: 'Honda Activa 6G',
    items: [
      { id: 's4', name: 'Rear Brake Shoe', price: 260, confidence: 'high' },
      { id: 's5', name: 'Tyre Puncture', price: 70, confidence: 'high' }
    ],
    labour: 100,
    total: 430,
    next_service: '2500 km',
    language: 'hinglish',
    locked: true,
    createdAt: '2026-07-24T16:45:00+05:30',
    dateLabel: '24 Jul'
  },
  {
    id: 'BB-1088',
    vehicle_id: 'KA 01 MJ 4821',
    customer_id: '9900122334',
    appliance_or_model: 'TVS Jupiter',
    items: [
      { id: 's6', name: 'Engine Oil', price: 420, confidence: 'high' },
      { id: 's7', name: 'Disc Brake Pad', price: 250, confidence: 'high' }
    ],
    labour: 150,
    total: 820,
    next_service: '2500 km',
    language: 'kanglish',
    locked: true,
    createdAt: '2026-11-12T10:15:00+05:30',
    dateLabel: '12 Nov'
  },
  {
    id: 'BB-1095',
    vehicle_id: 'TN 09 CD 7712',
    customer_id: '9840155667',
    appliance_or_model: 'LG 1.5T Split AC',
    items: [
      { id: 's8', name: 'AC Jet Service', price: 500, confidence: 'high' },
      { id: 's9', name: 'Drain Pipe & Leak Fix', price: 200, confidence: 'high' }
    ],
    labour: 250,
    total: 950,
    next_service: '6 months',
    language: 'tanglish',
    locked: true,
    createdAt: '2026-09-29T15:30:00+05:30',
    dateLabel: '29 Sep'
  }
];

function formatShortDate(isoStr) {
  try {
    const d = new Date(isoStr);
    return d.toLocaleDateString('en-IN', { day: 'numeric', month: 'short' });
  } catch {
    return 'Today';
  }
}

export function loadShopProfile() {
  try {
    const raw = localStorage.getItem(PROFILE_KEY);
    if (!raw) return { ...DEFAULT_SHOP_PROFILE };
    return { ...DEFAULT_SHOP_PROFILE, ...JSON.parse(raw) };
  } catch {
    return { ...DEFAULT_SHOP_PROFILE };
  }
}

export function saveShopProfile(profile) {
  try {
    localStorage.setItem(PROFILE_KEY, JSON.stringify(profile));
  } catch {}
}

export function loadSavedBills() {
  try {
    const raw = localStorage.getItem(BILLS_KEY);
    if (!raw) {
      localStorage.setItem(BILLS_KEY, JSON.stringify(PRELOADED_SAMPLE_BILLS));
      return PRELOADED_SAMPLE_BILLS.map((b) => ({ ...b }));
    }
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed) || parsed.length === 0) {
      return PRELOADED_SAMPLE_BILLS.map((b) => ({ ...b }));
    }
    return parsed;
  } catch {
    return PRELOADED_SAMPLE_BILLS.map((b) => ({ ...b }));
  }
}

export function saveBillRecord(bill) {
  const bills = loadSavedBills();
  const record = {
    ...bill,
    locked: true,
    dateLabel: formatShortDate(bill.createdAt || new Date().toISOString())
  };
  const existingIdx = bills.findIndex((b) => b.id === record.id);
  if (existingIdx >= 0) {
    bills[existingIdx] = record;
  } else {
    bills.unshift(record);
  }
  try {
    localStorage.setItem(BILLS_KEY, JSON.stringify(bills));
  } catch {}
  return bills;
}

export function resetSampleData() {
  try {
    localStorage.setItem(BILLS_KEY, JSON.stringify(PRELOADED_SAMPLE_BILLS));
  } catch {}
  return PRELOADED_SAMPLE_BILLS.map((b) => ({ ...b }));
}

/**
 * Group bills by Vehicle ID or Customer Phone for the History Search view
 */
export function groupBillsByKey(bills, query = '') {
  const q = String(query || '').trim().toLowerCase().replace(/[\s-]+/g, '');
  const filtered = q
    ? bills.filter((b) => {
        const hay = `${b.vehicle_id || ''} ${b.customer_id || ''} ${b.appliance_or_model || ''} ${(b.items || []).map((i) => i.name).join(' ')}`
          .toLowerCase();
        const compactHay = hay.replace(/[\s-]+/g, '');
        return hay.includes(query.trim().toLowerCase()) || compactHay.includes(q);
      })
    : bills;

  const map = new Map();
  for (const bill of filtered) {
    const key = bill.vehicle_id || bill.customer_id || bill.appliance_or_model || 'Walk-in Customer';
    if (!map.has(key)) {
      map.set(key, {
        key,
        model: bill.appliance_or_model || 'Repair Job',
        customerPhone: bill.customer_id || '',
        totalSpend: 0,
        bills: []
      });
    }
    const group = map.get(key);
    group.bills.push(bill);
    group.totalSpend += Number(bill.total || 0);
    if (!group.customerPhone && bill.customer_id) group.customerPhone = bill.customer_id;
  }

  return Array.from(map.values());
}

/**
 * Format crisp itemized WhatsApp receipt with UPI ID & next-service reminder
 */
export function buildWhatsAppText(bill, shop) {
  const shopName = shop?.shopName || DEFAULT_SHOP_PROFILE.shopName;
  const shopUpi = shop?.shopUpiId || DEFAULT_SHOP_PROFILE.shopUpiId;
  const dateStr = new Date(bill.createdAt || Date.now()).toLocaleDateString('en-IN', {
    day: '2-digit',
    month: 'short',
    year: 'numeric'
  });

  const lines = [
    `*${shopName}*`,
    `🧾 *Digital Service Bill* (#${bill.id})`,
    `📅 Date: ${dateStr}`,
    bill.vehicle_id ? `🛵 Vehicle/ID: *${bill.vehicle_id}* (${bill.appliance_or_model})` : `🔧 Job: *${bill.appliance_or_model}*`,
    `────────────────────`
  ];

  for (const item of bill.items || []) {
    const priceTxt = typeof item.price === 'number' ? `₹${item.price}` : 'Pending';
    lines.push(`• ${item.name} — ${priceTxt}`);
  }
  if (bill.labour > 0) {
    lines.push(`• Labour Charges — ₹${bill.labour}`);
  }

  lines.push(
    `────────────────────`,
    `💰 *Total Payable: ₹${bill.total}*`,
    `💳 Pay via UPI: ${shopUpi}`,
    bill.next_service ? `🔔 *Next Service Due:* After ${bill.next_service}` : '',
    ``,
    `_Generated by voice with BolBill_`
  );

  return lines.filter((l) => l !== '').join('\n');
}

export function buildWhatsAppUrl(bill, shop) {
  const text = encodeURIComponent(buildWhatsAppText(bill, shop));
  const cleanPhone = String(bill.customer_id || '').replace(/\D/g, '');
  if (cleanPhone.length === 10) {
    return `https://wa.me/91${cleanPhone}?text=${text}`;
  }
  return `https://wa.me/?text=${text}`;
}
