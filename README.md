# BolBill — Voice-First Billing & Service History for Bharat's Technicians

> **Build for Bharat · Round 2 Prototype**  
> **Theme:** Livelihoods and small business  
> **Repository:** https://github.com/Abdullahsaadsharief/Build-for-Bharat  
> **Live Demo (GitHub Pages):** https://abdullahsaadsharief.github.io/Build-for-Bharat/  
> **Zero API keys · Zero external dependencies · Runs 100% client-side**

BolBill turns a 5-minute typing chore that mechanics always skip into a **10-second spoken habit** done right beside a scooter, electrical board, or AC unit — in code-mixed **Hinglish, Kanglish, Tanglish, or Indian English**.

---

## Quick Start (One Command — Zero Secret Keys)

No `.env` file, no API keys, and no `npm install` required.

```bash
# Option 1 (Recommended): Start with Docker Compose
docker compose up --build
# Open http://localhost:3000
```

```bash
# Option 2: Start directly with Node.js (v18+)
npm start
# Open http://localhost:3000 in Chrome or Edge
```

Or open `index.html` directly over any static server (`npx serve .`, `python -m http.server 3000`, GitHub Pages, Netlify, or Vercel).

```bash
# Run automated unit tests (parser, code-mixed numbers, voice edits, ISO QR Reed-Solomon)
npm test
```

> **Microphone Note:** Browser Web Speech API requires `http://localhost` or `https://`. If you are testing without a microphone, use the **Demo Voice Presets** strip at the bottom of the app to run the complete voice pipeline in 1 tap.

---

## Core End-to-End Voice Flow

1. **Trigger (Hands-Free):** Giant centered circular **140px** Mic button (*"Bolkar Bill Banao"*) + Bluetooth headset hands-free toggle (`Space` key / Media Play button). Plays a short rising chime via Web Audio API and animates a live waveform.
2. **Dictate Job (Code-Mixed Speech):** Speak one continuous sentence:
   - **Hinglish:** `"KA 06 AB 1234 Activa, engine oil change saade chaar sau, front brake shoe 280, labour 200, agla service 3000 km baad"`
   - **Kanglish:** `"KA 01 MJ 4821 Jupiter, air filter nooru aivathu, clutch cable 320, labour nooru, next service 2500 km"`
   - **Tanglish:** `"TN 09 CD 7712 Split AC, gas refil aayiram, capacitor munnooru, labour 400, next service 6 months"`
   - **English:** `"MH 12 DE 9011 Honda Shine, spak plag 180, chain sprocket 650, labour 250, next service 4000 km"`
3. **Parse & 3-Second Spoken Confirmation:** After **2 seconds of silence**, BolBill parses the speech into structured JSON (`vehicle_id`, `appliance_or_model`, `items`, `labour`, `total`, `next_service`), renders the itemized bill, and speaks back a warm confirmation under 10 words (*"Activa 1234, 3 items, total 930 rupees. Confirm karein?"*).
4. **Surgical Voice Edit or Voice Finalize:**
   - **Finalize:** Say `"Haan"`, `"Confirm"`, `"Bhej do"`, or `"Sari"` → locks the bill, generates a **real phone-scannable ISO-18004 UPI QR code** (`upi://pay?...`), saves to `localStorage`, and prepares a pre-filled **WhatsApp (`wa.me`)** itemized receipt with next-service reminder.
   - **Surgical Edit:** Say `"Labour 200 nahi, 250 karo"`, `"Brake shoe hatao"`, or `"Spark plug 180 add karo"` → updates only that field, recalculates total, and re-speaks only the new total without re-recording.
5. **Voice History Lookup:** Say `"KA 06 AB 1234 ka purana bill dikhao"` or `"Last service history"` → jumps to History Search grouped by vehicle/phone and reads the last visit date and replaced parts aloud.

---

## Built for Real Indian Workshops (Edge-Case Handling)

| Workshop Challenge | How BolBill Handles It |
| --- | --- |
| **Loud Garage Noise** (engines, horns, compressors) | Live Web Audio ambient RMS monitor shows `"Noisy environment — speak closer"` banner, automatically switches to **Press-and-Hold** fallback, and ignores non-speech bursts `< 0.6s`. |
| **Accents & Code-Mixing** | Deterministic domain dictionary normalizes Indian number idioms (`saade chaar sau → ₹450`, `nooru aivathu → ₹150`, `aayiram → ₹1000`), Devanagari numerals, and phonetic slang (`spak plag → Spark Plug`, `brake su → Brake Shoe`, `gas refil → AC Gas Refill`). |
| **Missing / Low-Confidence Prices** | Never guesses prices silently. Highlights missing/ambiguous items in **Amber** and asks one targeted question aloud (*"Front Brake Shoe ka price kitna hai?"*). |
| **Repeated Recognition Failures** | If voice input fails **twice** on the same field, plays a soft tone and pops up an oversized **single-field numeric keypad** (62px keys), keeping the rest of the flow voice-first. |
| **Outdoor Sunlight & Greasy Hands** | Minimum **56px** tap targets, **140px** circular mic button, tabular ₹ numerals, and a 1-tap **Sunlight High-Contrast Mode** toggle. |

---

## Project Structure

```text
├── index.html              # Mobile-first 3-screen UI (Mic Home, Live Bill Preview, History Search)
├── styles.css              # Sunlight-readable, high-contrast industrial UI (56px+ tap targets)
├── manifest.json           # Web app manifest (PWA-ready for Android)
├── server.mjs              # Zero-dependency Node.js local static server
├── Dockerfile              # Container image definition (zero npm install / zero API keys)
├── docker-compose.yml      # One-command container startup on port 3000
├── pitch-deck.html         # 7-slide 16:9 widescreen Pitch Deck (source for BolBill_Pitch_Deck.pdf)
├── BolBill_Pitch_Deck.pdf  # Pitch deck PDF
├── src/
│   ├── dictionaries.js     # Hinglish/Kanglish/Tanglish numbers, phonetic repair slang & Demo Presets
│   ├── parser.js           # Deterministic NLP parser, surgical voice edits & intent classifier
│   ├── qr.js               # Pure-JS ISO/IEC 18004 QR Code encoder (real GF(256) Reed-Solomon, V1–10)
│   ├── audio.js            # Web Audio chimes + real-time waveform & ambient noise RMS monitor
│   ├── speech.js           # Web Speech API + SpeechSynthesis wrapper with 2s silence & 0.6s burst gate
│   ├── storage.js          # localStorage persistence, 3 pre-loaded sample histories & WhatsApp formatter
│   └── app.js              # Application state & 3-screen UI controller
└── tests/
    ├── parser.test.js      # Automated tests for Hinglish, Kanglish, Tanglish, Devanagari, edits & amber alerts
    └── qr.test.js          # ISO/IEC 18004 QR reference vector & Reed-Solomon zero-syndrome tests
```

---

## Deploying a Live HTTPS Link (Under 2 Minutes)

- **GitHub Pages:** Upload this folder to a public GitHub repo → **Settings → Pages → Branch: `main` / `/ (root)` → Save**. Your HTTPS live link works immediately with Chrome's microphone!
- **Netlify Drop:** Drag and drop the folder onto [app.netlify.com/drop](https://app.netlify.com/drop) for an instant HTTPS link.
- **Vercel:** Import the GitHub repository (Framework Preset: *Other*, zero build command needed).
