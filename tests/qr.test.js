import test from 'node:test';
import assert from 'node:assert/strict';
import { encodeQrMatrix, generateQrSvg, buildUpiUri, rsComputeRemainder } from '../src/qr.js';

// GF(256) syndrome check: a valid Reed-Solomon codeword polynomial evaluated at alpha^0..alpha^(ecLen-1) MUST be 0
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
  for (let i = 255; i < 512; i++) GF_EXP[i] = GF_EXP[i - 255];
})();

function gfMul(a, b) {
  if (a === 0 || b === 0) return 0;
  return GF_EXP[GF_LOG[a] + GF_LOG[b]];
}

function verifyRsSyndromeZero(dataBlock, ecBlock) {
  const codeword = [...dataBlock, ...ecBlock];
  for (let root = 0; root < ecBlock.length; root++) {
    const alpha = GF_EXP[root];
    let val = 0;
    for (const byte of codeword) {
      val = gfMul(val, alpha) ^ byte;
    }
    if (val !== 0) return false;
  }
  return true;
}

test('generates ISO-compliant UPI QR codes with mathematically zero Reed-Solomon syndromes', () => {
  const upiUri = buildUpiUri({
    upiId: 'sharma.garage@upi',
    shopName: 'Sharma Auto Works',
    amount: 930,
    note: 'BolBill KA 06 AB 1234'
  });

  assert.match(upiUri, /^upi:\/\/pay\?/);
  assert.match(upiUri, /pa=sharma\.garage%40upi/);
  assert.match(upiUri, /am=930\.00/);
  assert.match(upiUri, /cu=INR/);

  const qr = encodeQrMatrix(upiUri);
  assert.ok(qr.version >= 1 && qr.version <= 10);
  assert.equal(qr.size, 17 + 4 * qr.version);

  // Verify every Reed-Solomon block has zero syndrome
  for (let i = 0; i < qr.dataBlocks.length; i++) {
    assert.equal(
      verifyRsSyndromeZero(qr.dataBlocks[i], qr.ecBlocks[i]),
      true,
      `RS syndrome failed on block ${i}`
    );
  }

  // Verify finder pattern corners & dark module
  assert.equal(qr.matrix[0][0], 1);
  assert.equal(qr.matrix[3][3], 1);
  assert.equal(qr.matrix[0][qr.size - 1], 1);
  assert.equal(qr.matrix[qr.size - 1][0], 1);
  assert.equal(qr.matrix[qr.size - 8][8], 1);
});

test('handles Versions 1 through 10 payload lengths cleanly and outputs valid SVG', () => {
  const payloads = [
    'upi://pay?pa=a@b', // V2
    'upi://pay?pa=sharma.garage@upi&pn=Sharma%20Auto&am=930.00&cu=INR&tn=Activa', // V4-5
    'upi://pay?pa=sharma.auto.garage.bengaluru@okaxis&pn=Sharma%20Two%20Wheeler%20Service%20Center&am=1750.00&cu=INR&tn=BolBill%20Invoice%20BB-1095%20TN09CD7712%20Next%20Service%206%20Months' // V8-9
  ];

  for (const p of payloads) {
    const qr = encodeQrMatrix(p);
    for (let i = 0; i < qr.dataBlocks.length; i++) {
      assert.equal(verifyRsSyndromeZero(qr.dataBlocks[i], qr.ecBlocks[i]), true);
    }
    const svg = generateQrSvg(p);
    assert.match(svg, /^<svg /);
    assert.match(svg, /<\/svg>$/);
  }
});

test('RS remainder matches known ISO/IEC 18004 reference vector', () => {
  // Known ISO/IEC 18004 Version 1-M example data codewords (16 bytes -> 10 EC bytes)
  const data = [32, 91, 11, 120, 209, 114, 220, 77, 67, 64, 236, 17, 236, 17, 236, 17];
  const ec = rsComputeRemainder(data, 10);
  assert.deepEqual(ec, [196, 35, 39, 119, 235, 215, 231, 226, 93, 23]);
});
