# BolBill — 3-Minute YouTube Demo Script (≤ 3:00)

Use **OBS Studio** (or Windows Snipping Tool / Loom) recording **Chrome** at `http://localhost:3000` (or your live HTTPS GitHub Pages / Netlify URL) with your microphone enabled and browser tab audio captured so judges hear BolBill's spoken replies!

> **Pro Tip Before Recording:**
> - Open BolBill in Chrome (`1280×720` or `1920×1080` window so both the phone UI AND the right-hand Judge Guide are cleanly framed, or zoom to `110%` on the phone UI).
> - Allow Microphone permission once beforehand so no popup interrupts the recording.
> - Click ⚙️ **Settings → Reset Pre-loaded Sample History** right before hitting Record so `KA 06 AB 1234` starts clean.

---

## Timed Shot-by-Shot Script

### 0:00 – 0:25 · The Problem (Stay on Mic Home screen)
**Say:**
> "Hi, I'm Abdullah, and this is **BolBill** — a voice-first billing and service-log assistant built for India's 4 to 5 million independent two-wheeler mechanics, electricians, and AC technicians.
> Today, mechanics finish a job with oil-stained hands and give a vague verbal total like *'950 rupees ho gaya'*. Typing English spare-part names into billing apps never happens — which leads to haggling, delayed payments, and zero service history."

---

### 0:25 – 1:15 · Live Hinglish Voice Billing + Surgical Voice Edit
**Action 1:** Tap the big orange **`Bolkar Bill Banao`** mic button (or click **`Hinglish · Activa`** preset if your room mic is noisy).  
**Speak clearly:**
> *"KA 06 AB 1234 Activa, engine oil change saade chaar sau, front brake shoe 280, labour 200, agla service 3000 km baad"*

*(Pause 2 seconds — let the silence countdown bar auto-parse and let BolBill speak back: **"Activa 1234, 3 items, total 930 rupees. Confirm karein?"**)*

**Point out on screen:**
- `"saade chaar sau"` normalized automatically to **₹450**.
- Total calculated cleanly to **₹930**, with next service due at **3000 km**.

**Action 2 (Surgical Voice Edit):** Tap **`Speak Edit or "Haan, Bhej Do"`** (or click the **`"Labour 250 karo"`** demo chip).  
**Speak:**
> *"Labour 200 nahi, 250 karo"*

*(BolBill updates ONLY the labour row in green flash to ₹250, recalculates total to **₹980**, and speaks only the updated total without re-recording!)*

---

### 1:15 – 1:55 · Voice Finalize → Scannable UPI QR & WhatsApp Receipt
**Action:** Tap **`Speak Edit or "Haan, Bhej Do"`** and say:
> *"Haan, bhej do"*

*(Confirmation chime plays! Bill switches to **🔒 Locked & Saved**.)*

**Point out on screen:**
1. **Dynamic Scannable UPI QR Code** (`upi://pay?pa=sharma.garage@upi&am=980.00&cu=INR...`) — genuinely scannable by GPay, PhonePe, or Paytm!
2. Expand **Preview WhatsApp Receipt Message** so judges see the exact formatted bill + UPI ID + Next Service reminder, and hover over the big green **Send on WhatsApp** button.
3. Briefly toggle **🔍 Structured JSON & Phonetic Parser Trace** to show `"saade chaar sau" → ₹450` and clean JSON output.

---

### 1:55 – 2:35 · Real Workshop Edge Cases (Amber Missing Price + 2× Fail Keypad + Loud Garage Mode + Voice History)
**Action 1 (Missing Price → Amber Prompt → 2× Fail Keypad):**
- Tap **Mic Home** → tap **`Missing Price (Amber)`** preset (`"engine aayil saade chaar sau, front brake su, labour 200"`).
- Point out: `"engine aayil"` → **Engine Oil ₹450**, `"front brake su"` → **Front Brake Shoe** highlighted in **Amber** — BolBill NEVER guesses prices silently and asks aloud: *"Front Brake Shoe ka price kitna hai?"*
- Click **`Sim 2× Fail`** → soft tone plays → oversized **Single-Field Numeric Keypad** pops up for Front Brake Shoe ONLY! Tap `2 8 0` → **Save Price & Resume Voice**.

**Action 2 (Loud Garage Mode + Sunlight Mode):**
- Tap **Mic Home** → toggle **`🔊 Loud Garage Mode`** to show the **"Noisy environment — speak closer"** banner and Press-and-Hold fallback, and briefly toggle **`☀ Sun`** high-contrast outdoor mode.

**Action 3 (Voice History Lookup):**
- Tap **`History Lookup`** preset (or tap History Mic and say *"KA 06 AB 1234 ka purana bill dikhao"*).
- Show past Activa visits grouped by plate and let BolBill read the last visit aloud!

---

### 2:35 – 3:00 · Wrap-Up
**Say:**
> "BolBill runs 100% client-side in the browser with zero API keys, supports Hinglish, Kanglish, Tanglish, and Indian English, and works on any budget Android phone alongside existing UPI and WhatsApp rails. All code, tests, live link, and pitch deck are linked below. Thank you!"
