const VERSION = 5;
const SIZE = VERSION * 4 + 17;
const DATA_CODEWORDS = 108;
const ECC_CODEWORDS = 26;

function gfMultiply(x: number, y: number) {
  let z = 0;
  for (let i = 7; i >= 0; i--) {
    z = (z << 1) ^ ((z >>> 7) * 0x11d);
    z ^= ((y >>> i) & 1) * x;
  }
  return z;
}

function reedSolomon(data: number[]) {
  const divisor = Array(ECC_CODEWORDS).fill(0);
  divisor[ECC_CODEWORDS - 1] = 1;
  let root = 1;
  for (let i = 0; i < ECC_CODEWORDS; i++) {
    for (let j = 0; j < ECC_CODEWORDS; j++) {
      divisor[j] = gfMultiply(divisor[j], root);
      if (j + 1 < ECC_CODEWORDS) divisor[j] ^= divisor[j + 1];
    }
    root = gfMultiply(root, 2);
  }
  const remainder = Array(ECC_CODEWORDS).fill(0);
  for (const byte of data) {
    const factor = byte ^ remainder.shift()!;
    remainder.push(0);
    for (let i = 0; i < ECC_CODEWORDS; i++) remainder[i] ^= gfMultiply(divisor[i], factor);
  }
  return remainder;
}

export function makeQrMatrix(text: string): boolean[][] {
  const bytes = [...Buffer.from(text, 'utf8')];
  if (bytes.length > 106) throw new Error('Verification URL is too long for the card QR code.');
  const bits: number[] = [];
  const append = (value: number, count: number) => { for (let i = count - 1; i >= 0; i--) bits.push((value >>> i) & 1); };
  append(0b0100, 4); append(bytes.length, 8); bytes.forEach(byte => append(byte, 8));
  for (let i = 0; i < Math.min(4, DATA_CODEWORDS * 8 - bits.length); i++) bits.push(0);
  while (bits.length % 8) bits.push(0);
  const data: number[] = [];
  for (let i = 0; i < bits.length; i += 8) data.push(bits.slice(i, i + 8).reduce((v, bit) => (v << 1) | bit, 0));
  for (let pad = 0; data.length < DATA_CODEWORDS; pad++) data.push(pad % 2 === 0 ? 0xec : 0x11);
  const codewords = [...data, ...reedSolomon(data)];
  const matrix = Array.from({ length: SIZE }, () => Array(SIZE).fill(false));
  const reserved = Array.from({ length: SIZE }, () => Array(SIZE).fill(false));
  const setFunction = (x: number, y: number, dark: boolean) => { if (x >= 0 && x < SIZE && y >= 0 && y < SIZE) { matrix[y][x] = dark; reserved[y][x] = true; } };
  const finder = (left: number, top: number) => {
    for (let dy = -1; dy <= 7; dy++) for (let dx = -1; dx <= 7; dx++) {
      const x = left + dx, y = top + dy;
      const dark = dx >= 0 && dx <= 6 && dy >= 0 && dy <= 6 && (dx === 0 || dx === 6 || dy === 0 || dy === 6 || (dx >= 2 && dx <= 4 && dy >= 2 && dy <= 4));
      setFunction(x, y, dark);
    }
  };
  finder(0, 0); finder(SIZE - 7, 0); finder(0, SIZE - 7);
  for (let i = 8; i < SIZE - 8; i++) { setFunction(6, i, i % 2 === 0); setFunction(i, 6, i % 2 === 0); }
  for (let dy = -2; dy <= 2; dy++) for (let dx = -2; dx <= 2; dx++) setFunction(30 + dx, 30 + dy, Math.max(Math.abs(dx), Math.abs(dy)) !== 1);

  const formatData = (0b01 << 3) | 0;
  let rem = formatData;
  for (let i = 0; i < 10; i++) rem = (rem << 1) ^ (((rem >>> 9) & 1) * 0x537);
  const format = ((formatData << 10) | rem) ^ 0x5412;
  const formatPoint = (x: number, y: number, i: number) => setFunction(x, y, ((format >>> i) & 1) !== 0);
  for (let i = 0; i <= 5; i++) formatPoint(8, i, i);
  formatPoint(8, 7, 6); formatPoint(8, 8, 7); formatPoint(7, 8, 8);
  for (let i = 9; i < 15; i++) formatPoint(14 - i, 8, i);
  for (let i = 0; i < 8; i++) formatPoint(SIZE - 1 - i, 8, i);
  for (let i = 8; i < 15; i++) formatPoint(8, SIZE - 15 + i, i);
  setFunction(8, SIZE - 8, true);

  let bitIndex = 0;
  for (let right = SIZE - 1; right >= 1; right -= 2) {
    if (right === 6) right--;
    for (let vert = 0; vert < SIZE; vert++) {
      const y = (((right + 1) & 2) === 0) ? SIZE - 1 - vert : vert;
      for (let j = 0; j < 2; j++) {
        const x = right - j;
        if (!reserved[y][x]) {
          const raw = bitIndex < codewords.length * 8 ? ((codewords[bitIndex >>> 3] >>> (7 - (bitIndex & 7))) & 1) !== 0 : false;
          matrix[y][x] = raw !== ((x + y) % 2 === 0);
          bitIndex++;
        }
      }
    }
  }
  return matrix;
}

export function qrSvg(text: string) {
  const matrix = makeQrMatrix(text);
  const quiet = 4, size = matrix.length + quiet * 2;
  const squares = matrix.flatMap((row, y) => row.map((dark, x) => dark ? `<rect x="${x + quiet}" y="${y + quiet}" width="1" height="1"/>` : '')).join('');
  return `<svg xmlns="http://www.w3.org/2000/svg" width="100%" height="100%" viewBox="0 0 ${size} ${size}" shape-rendering="crispEdges"><rect width="${size}" height="${size}" fill="#fff"/><g fill="#0f172a">${squares}</g></svg>`;
}
