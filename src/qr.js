/**
 * Pure-JS ISO/IEC 18004 QR Code Generator (Byte Mode, Error Correction Level M, Versions 1–10)
 * Zero external dependencies — generates genuine, phone-scannable UPI Payment QR codes
 * with real GF(256) Reed-Solomon error correction and ISO penalty mask evaluation.
 */

// GF(256) exp/log lookup tables with primitive polynomial x^8 + x^4 + x^3 + x^2 + 1 (0x11D)
const GF_EXP = new Uint8Array(512);
const GF_LOG = new Uint8Array(256);
(() => {
  let x = 1;
  for (let i = 0; i < 255; i++) {
    GF_EXP[i] = x;
    GF_LOG[x] = i;
    x <<= 1;
    if (x & 0x100) x ^= 0x11d;
  }
  for (let i = 255; i < 512; i++) {
    GF_EXP[i] = GF_EXP[i - 255];
  }
})();

function gfMul(a, b) {
  if (a === 0 || b === 0) return 0;
  return GF_EXP[GF_LOG[a] + GF_LOG[b]];
}

function rsGeneratorPoly(degree) {
  let poly = [1];
  for (let i = 0; i < degree; i++) {
    const next = new Array(poly.length + 1).fill(0);
    const factor = GF_EXP[i];
    for (let j = 0; j < poly.length; j++) {
      next[j] ^= poly[j];
      next[j + 1] ^= gfMul(poly[j], factor);
    }
    poly = next;
  }
  return poly;
}

export function rsComputeRemainder(data, ecCount) {
  const gen = rsGeneratorPoly(ecCount);
  const rem = new Array(ecCount).fill(0);
  for (const byte of data) {
    const factor = byte ^ rem.shift();
    rem.push(0);
    if (factor !== 0) {
      for (let i = 0; i < ecCount; i++) {
        rem[i] ^= gfMul(gen[i + 1], factor);
      }
    }
  }
  return rem;
}

// ISO/IEC 18004 Table 9 — Versions 1 to 10, Error Correction Level M (format bits 00)
const VERSION_SPEC_M = {
  1:  { totalDataCw: 16,  ecPerBlock: 10, g1Blocks: 1, g1DataCw: 16, g2Blocks: 0, g2DataCw: 0,  align: [],           remBits: 0 },
  2:  { totalDataCw: 28,  ecPerBlock: 16, g1Blocks: 1, g1DataCw: 28, g2Blocks: 0, g2DataCw: 0,  align: [6, 18],      remBits: 7 },
  3:  { totalDataCw: 44,  ecPerBlock: 26, g1Blocks: 1, g1DataCw: 44, g2Blocks: 0, g2DataCw: 0,  align: [6, 22],      remBits: 7 },
  4:  { totalDataCw: 64,  ecPerBlock: 18, g1Blocks: 2, g1DataCw: 32, g2Blocks: 0, g2DataCw: 0,  align: [6, 26],      remBits: 7 },
  5:  { totalDataCw: 86,  ecPerBlock: 24, g1Blocks: 2, g1DataCw: 43, g2Blocks: 0, g2DataCw: 0,  align: [6, 30],      remBits: 7 },
  6:  { totalDataCw: 108, ecPerBlock: 16, g1Blocks: 4, g1DataCw: 27, g2Blocks: 0, g2DataCw: 0,  align: [6, 34],      remBits: 7 },
  7:  { totalDataCw: 124, ecPerBlock: 18, g1Blocks: 4, g1DataCw: 31, g2Blocks: 0, g2DataCw: 0,  align: [6, 22, 38],  remBits: 0 },
  8:  { totalDataCw: 154, ecPerBlock: 22, g1Blocks: 2, g1DataCw: 38, g2Blocks: 2, g2DataCw: 39, align: [6, 24, 42],  remBits: 0 },
  9:  { totalDataCw: 182, ecPerBlock: 22, g1Blocks: 3, g1DataCw: 36, g2Blocks: 2, g2DataCw: 37, align: [6, 26, 46],  remBits: 0 },
  10: { totalDataCw: 216, ecPerBlock: 26, g1Blocks: 4, g1DataCw: 43, g2Blocks: 1, g2DataCw: 44, align: [6, 28, 50],  remBits: 0 }
};

function selectVersion(byteLen) {
  for (let v = 1; v <= 10; v++) {
    const spec = VERSION_SPEC_M[v];
    const countBits = v <= 9 ? 8 : 16;
    const capacityBits = spec.totalDataCw * 8;
    const neededBits = 4 + countBits + byteLen * 8;
    if (neededBits <= capacityBits) return v;
  }
  throw new Error(`QR payload too long (${byteLen} bytes > 213 byte limit)`);
}

function encodeDataCodewords(bytes, version) {
  const spec = VERSION_SPEC_M[version];
  const bits = [];
  const pushBits = (val, len) => {
    for (let i = len - 1; i >= 0; i--) bits.push((val >>> i) & 1);
  };

  // Byte mode indicator: 0100
  pushBits(0b0100, 4);
  // Character count indicator: 8 bits (V1–9) or 16 bits (V10+)
  pushBits(bytes.length, version <= 9 ? 8 : 16);
  // Payload bytes
  for (const b of bytes) pushBits(b, 8);

  const totalBits = spec.totalDataCw * 8;
  // Terminator (up to 4 zero bits)
  const termLen = Math.min(4, totalBits - bits.length);
  pushBits(0, termLen);
  // Pad to byte boundary
  while (bits.length % 8 !== 0) bits.push(0);

  const codewords = [];
  for (let i = 0; i < bits.length; i += 8) {
    let cw = 0;
    for (let b = 0; b < 8; b++) cw = (cw << 1) | bits[i + b];
    codewords.push(cw);
  }

  // Pad codewords 0xEC, 0x11 alternating
  const padBytes = [0xec, 0x11];
  let padIdx = 0;
  while (codewords.length < spec.totalDataCw) {
    codewords.push(padBytes[padIdx % 2]);
    padIdx++;
  }

  return codewords;
}

function buildFinalBitStream(dataCodewords, version) {
  const spec = VERSION_SPEC_M[version];
  const dataBlocks = [];
  const ecBlocks = [];
  let offset = 0;

  for (let i = 0; i < spec.g1Blocks; i++) {
    const blk = dataCodewords.slice(offset, offset + spec.g1DataCw);
    offset += spec.g1DataCw;
    dataBlocks.push(blk);
    ecBlocks.push(rsComputeRemainder(blk, spec.ecPerBlock));
  }
  for (let i = 0; i < spec.g2Blocks; i++) {
    const blk = dataCodewords.slice(offset, offset + spec.g2DataCw);
    offset += spec.g2DataCw;
    dataBlocks.push(blk);
    ecBlocks.push(rsComputeRemainder(blk, spec.ecPerBlock));
  }

  const interleaved = [];
  const maxDataLen = Math.max(spec.g1DataCw, spec.g2DataCw);
  for (let i = 0; i < maxDataLen; i++) {
    for (const blk of dataBlocks) {
      if (i < blk.length) interleaved.push(blk[i]);
    }
  }
  for (let i = 0; i < spec.ecPerBlock; i++) {
    for (const blk of ecBlocks) {
      interleaved.push(blk[i]);
    }
  }

  const bits = [];
  for (const cw of interleaved) {
    for (let b = 7; b >= 0; b--) bits.push((cw >>> b) & 1);
  }
  for (let r = 0; r < spec.remBits; r++) bits.push(0);
  return { bits, dataBlocks, ecBlocks };
}

function computeFormatBits(maskPattern) {
  // EC Level M = 0b00, 3-bit maskPattern
  const data = (0b00 << 3) | (maskPattern & 0b111);
  let rem = data << 10;
  const poly = 0b10100110111; // x^10 + x^8 + x^5 + x^4 + x^2 + x + 1
  for (let i = 14; i >= 10; i--) {
    if ((rem >>> i) & 1) rem ^= poly << (i - 10);
  }
  return ((data << 10) | rem) ^ 0b101010000010010;
}

function computeVersionBits(version) {
  let rem = version << 12;
  const poly = 0x1f25; // x^12 + x^11 + x^10 + x^9 + x^8 + x^5 + x^2 + 1
  for (let i = 17; i >= 12; i--) {
    if ((rem >>> i) & 1) rem ^= poly << (i - 12);
  }
  return (version << 12) | rem;
}

function createMatrixWithFunctions(version) {
  const size = 17 + 4 * version;
  const matrix = Array.from({ length: size }, () => new Uint8Array(size));
  const isFunc = Array.from({ length: size }, () => new Uint8Array(size));

  const setFunc = (r, c, val) => {
    if (r >= 0 && r < size && c >= 0 && c < size) {
      matrix[r][c] = val ? 1 : 0;
      isFunc[r][c] = 1;
    }
  };

  // Finder patterns + separators (top-left, top-right, bottom-left)
  const drawFinder = (top, left) => {
    for (let dr = -1; dr <= 7; dr++) {
      for (let dc = -1; dc <= 7; dc++) {
        const r = top + dr;
        const c = left + dc;
        if (r < 0 || r >= size || c < 0 || c >= size) continue;
        const inOuter = dr >= 0 && dr <= 6 && dc >= 0 && dc <= 6;
        const dark = inOuter && (
          dr === 0 || dr === 6 || dc === 0 || dc === 6 ||
          (dr >= 2 && dr <= 4 && dc >= 2 && dc <= 4)
        );
        setFunc(r, c, dark ? 1 : 0);
      }
    }
  };

  drawFinder(0, 0);
  drawFinder(0, size - 7);
  drawFinder(size - 7, 0);

  // Timing patterns
  for (let i = 8; i < size - 8; i++) {
    setFunc(6, i, i % 2 === 0 ? 1 : 0);
    setFunc(i, 6, i % 2 === 0 ? 1 : 0);
  }

  // Alignment patterns
  const centers = VERSION_SPEC_M[version].align;
  for (const cr of centers) {
    for (const cc of centers) {
      // Skip corners occupied by finder patterns
      if ((cr === 6 && cc === 6) ||
          (cr === 6 && cc === size - 7) ||
          (cr === size - 7 && cc === 6)) {
        continue;
      }
      for (let dr = -2; dr <= 2; dr++) {
        for (let dc = -2; dc <= 2; dc++) {
          const dist = Math.max(Math.abs(dr), Math.abs(dc));
          setFunc(cr + dr, cc + dc, dist !== 1 ? 1 : 0);
        }
      }
    }
  }

  // Reserve format info areas + Dark Module
  for (let i = 0; i <= 8; i++) {
    if (i !== 6) {
      setFunc(8, i, 0);
      setFunc(i, 8, 0);
    }
  }
  for (let i = 0; i < 8; i++) {
    setFunc(8, size - 1 - i, 0);
  }
  for (let i = 0; i < 7; i++) {
    setFunc(size - 1 - i, 8, 0);
  }
  // Dark module at (4*version + 9, 8)
  setFunc(size - 8, 8, 1);

  // Version information blocks (Versions 7+)
  if (version >= 7) {
    const vBits = computeVersionBits(version);
    for (let i = 0; i < 18; i++) {
      const bit = (vBits >>> i) & 1;
      const a = Math.floor(i / 3);
      const b = size - 11 + (i % 3);
      setFunc(a, b, bit);
      setFunc(b, a, bit);
    }
  }

  return { size, matrix, isFunc };
}

function placeDataBits(matrix, isFunc, bits) {
  const size = matrix.length;
  let bitIdx = 0;
  let upward = true;

  for (let right = size - 1; right >= 1; right -= 2) {
    if (right === 6) right = 5; // Skip vertical timing column
    for (let step = 0; step < size; step++) {
      const r = upward ? size - 1 - step : step;
      for (let dx = 0; dx < 2; dx++) {
        const c = right - dx;
        if (!isFunc[r][c]) {
          matrix[r][c] = bitIdx < bits.length ? bits[bitIdx++] : 0;
        }
      }
    }
    upward = !upward;
  }
}

function maskCondition(pattern, r, c) {
  switch (pattern) {
    case 0: return (r + c) % 2 === 0;
    case 1: return r % 2 === 0;
    case 2: return c % 3 === 0;
    case 3: return (r + c) % 3 === 0;
    case 4: return (Math.floor(r / 2) + Math.floor(c / 3)) % 2 === 0;
    case 5: return ((r * c) % 2) + ((r * c) % 3) === 0;
    case 6: return (((r * c) % 2) + ((r * c) % 3)) % 2 === 0;
    case 7: return (((r + c) % 2) + ((r * c) % 3)) % 2 === 0;
    default: return false;
  }
}

function writeFormatInfo(matrix, maskPattern) {
  const size = matrix.length;
  const fBits = computeFormatBits(maskPattern);
  // Bit 14 (MSB) placed first around top-left; bit 0 (LSB) placed last
  const getBit = (idx) => (fBits >>> (14 - idx)) & 1;

  // Around top-left finder
  const tlRow8 = [0, 1, 2, 3, 4, 5, 7, 8];
  for (let i = 0; i < 8; i++) {
    matrix[8][tlRow8[i]] = getBit(i);
  }
  const tlCol8 = [7, 5, 4, 3, 2, 1, 0];
  for (let i = 0; i < 7; i++) {
    matrix[tlCol8[i]][8] = getBit(8 + i);
  }

  // Bottom-left & top-right copies
  for (let i = 0; i < 7; i++) {
    matrix[size - 1 - i][8] = getBit(i);
  }
  for (let i = 0; i < 8; i++) {
    matrix[8][size - 8 + i] = getBit(7 + i);
  }
}

function evaluatePenalty(matrix) {
  const size = matrix.length;
  let penalty = 0;

  // N1: 5+ consecutive same-color modules in rows/cols
  for (let r = 0; r < size; r++) {
    let runColor = matrix[r][0];
    let runLen = 1;
    for (let c = 1; c < size; c++) {
      if (matrix[r][c] === runColor) {
        runLen++;
      } else {
        if (runLen >= 5) penalty += 3 + (runLen - 5);
        runColor = matrix[r][c];
        runLen = 1;
      }
    }
    if (runLen >= 5) penalty += 3 + (runLen - 5);
  }
  for (let c = 0; c < size; c++) {
    let runColor = matrix[0][c];
    let runLen = 1;
    for (let r = 1; r < size; r++) {
      if (matrix[r][c] === runColor) {
        runLen++;
      } else {
        if (runLen >= 5) penalty += 3 + (runLen - 5);
        runColor = matrix[r][c];
        runLen = 1;
      }
    }
    if (runLen >= 5) penalty += 3 + (runLen - 5);
  }

  // N2: 2x2 blocks of same color
  for (let r = 0; r < size - 1; r++) {
    for (let c = 0; c < size - 1; c++) {
      const v = matrix[r][c];
      if (v === matrix[r][c + 1] && v === matrix[r + 1][c] && v === matrix[r + 1][c + 1]) {
        penalty += 3;
      }
    }
  }

  // N3: Finder-like 1:1:3:1:1 patterns preceded or followed by 4 light modules
  const p1 = [1, 0, 1, 1, 1, 0, 1, 0, 0, 0, 0];
  const p2 = [0, 0, 0, 0, 1, 0, 1, 1, 1, 0, 1];
  for (let r = 0; r < size; r++) {
    for (let c = 0; c <= size - 11; c++) {
      let m1 = true, m2 = true;
      for (let k = 0; k < 11; k++) {
        if (matrix[r][c + k] !== p1[k]) m1 = false;
        if (matrix[r][c + k] !== p2[k]) m2 = false;
      }
      if (m1 || m2) penalty += 40;
    }
  }
  for (let c = 0; c < size; c++) {
    for (let r = 0; r <= size - 11; r++) {
      let m1 = true, m2 = true;
      for (let k = 0; k < 11; k++) {
        if (matrix[r + k][c] !== p1[k]) m1 = false;
        if (matrix[r + k][c] !== p2[k]) m2 = false;
      }
      if (m1 || m2) penalty += 40;
    }
  }

  // N4: Balance of dark vs light modules
  let dark = 0;
  for (let r = 0; r < size; r++) {
    for (let c = 0; c < size; c++) dark += matrix[r][c];
  }
  const pct = (dark * 100) / (size * size);
  const k = Math.floor(Math.abs(pct - 50) / 5);
  penalty += k * 10;

  return penalty;
}

/**
 * Encode UTF-8 string into an ISO/IEC 18004 QR Code matrix
 */
export function encodeQrMatrix(text) {
  const bytes = new TextEncoder().encode(String(text));
  const version = selectVersion(bytes.length);
  const dataCodewords = encodeDataCodewords(bytes, version);
  const { bits, dataBlocks, ecBlocks } = buildFinalBitStream(dataCodewords, version);
  const { size, matrix: baseMatrix, isFunc } = createMatrixWithFunctions(version);

  placeDataBits(baseMatrix, isFunc, bits);

  let bestMask = 0;
  let bestPenalty = Infinity;
  let bestMatrix = null;

  for (let mask = 0; mask < 8; mask++) {
    const candidate = baseMatrix.map((row) => new Uint8Array(row));
    for (let r = 0; r < size; r++) {
      for (let c = 0; c < size; c++) {
        if (!isFunc[r][c] && maskCondition(mask, r, c)) {
          candidate[r][c] ^= 1;
        }
      }
    }
    writeFormatInfo(candidate, mask);
    const pen = evaluatePenalty(candidate);
    if (pen < bestPenalty) {
      bestPenalty = pen;
      bestMask = mask;
      bestMatrix = candidate;
    }
  }

  return {
    version,
    size,
    mask: bestMask,
    matrix: bestMatrix,
    dataBlocks,
    ecBlocks
  };
}

/**
 * Render an ISO QR Code as a crisp SVG string with 4-module quiet zone
 */
export function generateQrSvg(text, { pixelSize = 220, fg = '#0F172A', bg = '#FFFFFF', quietZone = 4 } = {}) {
  const { size, matrix } = encodeQrMatrix(text);
  const total = size + quietZone * 2;
  let pathData = '';

  for (let r = 0; r < size; r++) {
    for (let c = 0; c < size; c++) {
      if (matrix[r][c]) {
        pathData += `M${c + quietZone},${r + quietZone}h1v1h-1z`;
      }
    }
  }

  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${total} ${total}" width="${pixelSize}" height="${pixelSize}" role="img" aria-label="UPI Payment QR Code" shape-rendering="crispEdges"><rect width="${total}" height="${total}" fill="${bg}"/><path d="${pathData}" fill="${fg}"/></svg>`;
}

/**
 * Build standard NPCI UPI deep-link URI
 */
export function buildUpiUri({ upiId, shopName, amount, note }) {
  const params = new URLSearchParams({
    pa: (upiId || 'sharma.garage@upi').trim(),
    pn: (shopName || 'Sharma Auto Works').trim(),
    am: Number(amount || 0).toFixed(2),
    cu: 'INR',
    tn: (note || 'BolBill Service Receipt').slice(0, 50)
  });
  return `upi://pay?${params.toString()}`;
}
