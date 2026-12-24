import { makeQrMatrix } from './qr.js';

function plain(value: string) { return value.normalize('NFKD').replace(/[^\x20-\x7E]/g, '').replace(/[\\()]/g, '\\$&'); }
function jpegSize(data: Buffer) {
  for (let i = 2; i + 9 < data.length;) {
    if (data[i] !== 0xff) { i++; continue; }
    const marker = data[i + 1];
    if ([0xc0,0xc1,0xc2,0xc3,0xc5,0xc6,0xc7,0xc9,0xca,0xcb,0xcd,0xce,0xcf].includes(marker)) return { width: data.readUInt16BE(i + 7), height: data.readUInt16BE(i + 5) };
    if (marker === 0xd8 || marker === 0xd9) { i += 2; continue; }
    const length = data.readUInt16BE(i + 2);
    if (length < 2) break;
    i += 2 + length;
  }
  throw new Error('The student photograph could not be decoded as a JPEG.');
}

export function makeStudentCardPdf(input: { cardNo: string; fullName: string; registrationNo: string; email: string; department: string; program: string; batch: string; section: string; verifyUrl: string; photo?: Buffer }) {
  const width = 242.65, height = 153.07;
  const commands: string[] = ['1 1 1 rg 0 0 242.65 153.07 re f', '0.157 0.498 0.514 rg 0 95 242.65 58.07 re f', '1 1 1 rg BT /F1 16 Tf 14 130 Td (NFC-IET) Tj ET', '1 1 1 rg BT /F1 7 Tf 14 116 Td (UNIVERSITY MANAGEMENT SYSTEM  |  MULTAN) Tj ET'];
  const imageObjectId = input.photo ? 5 : undefined;
  if (input.photo) {
    const { width: imageWidth, height: imageHeight } = jpegSize(input.photo);
    commands.push('q 48 0 0 59 14 27 cm /Photo Do Q');
    void imageWidth; void imageHeight;
  } else commands.push('0.91 0.95 0.95 rg 14 27 48 59 re f', '0.157 0.498 0.514 rg BT /F1 8 Tf 23 55 Td (PHOTO) Tj ET');
  const lines = [
    [input.fullName, 10, 91], [`Reg: ${input.registrationNo}`, 8, 75], [input.email, 7, 61], [input.department, 8, 46], [input.program, 8, 34], [`Batch ${input.batch}   Section ${input.section}`, 7, 22], [`Card ${input.cardNo}`, 6, 9]
  ] as const;
  for (const [text, size, yTop] of lines) commands.push(`0.12 0.18 0.23 rg BT /F1 ${size} Tf 70 ${height - yTop} Td (${plain(text)}) Tj ET`);
  const qr = makeQrMatrix(input.verifyUrl), quiet = 4, moduleSize = 1.25, originX = 177, originY = 17;
  commands.push('0.94 0.96 0.96 rg 173 13 61 61 re f');
  for (let y = 0; y < qr.length; y++) for (let x = 0; x < qr.length; x++) if (qr[y][x]) commands.push(`0.05 0.09 0.14 rg ${(originX + (x + quiet) * moduleSize).toFixed(2)} ${(originY + (qr.length + quiet * 2 - y - 1) * moduleSize).toFixed(2)} ${moduleSize} ${moduleSize} re f`);
  commands.push(`0.3 0.37 0.42 rg BT /F1 5 Tf 182 8 Td (SCAN TO VERIFY) Tj ET`);
  const content = Buffer.from(commands.join('\n'), 'ascii');
  const contentId = imageObjectId ? 6 : 5;
  const objects: Buffer[] = [];
  const add = (body: Buffer | string) => objects.push(Buffer.isBuffer(body) ? body : Buffer.from(body, 'binary'));
  add('<< /Type /Catalog /Pages 2 0 R >>');
  add('<< /Type /Pages /Kids [3 0 R] /Count 1 >>');
  add(`<< /Type /Page /Parent 2 0 R /MediaBox [0 0 ${width} ${height}] /Resources << /Font << /F1 4 0 R >>${imageObjectId ? ' /XObject << /Photo 5 0 R >>' : ''} >> /Contents ${contentId} 0 R >>`);
  add('<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>');
  if (input.photo) {
    const dimensions = jpegSize(input.photo);
    add(Buffer.concat([Buffer.from(`<< /Type /XObject /Subtype /Image /Width ${dimensions.width} /Height ${dimensions.height} /ColorSpace /DeviceRGB /BitsPerComponent 8 /Filter /DCTDecode /Length ${input.photo.length} >>\nstream\n`, 'binary'), input.photo, Buffer.from('\nendstream', 'binary')]));
  }
  add(Buffer.concat([Buffer.from(`<< /Length ${content.length} >>\nstream\n`, 'binary'), content, Buffer.from('\nendstream', 'binary')]));
  const chunks: Buffer[] = [Buffer.from('%PDF-1.4\n%\xE2\xE3\xCF\xD3\n', 'binary')];
  const offsets = [0];
  for (let i = 0; i < objects.length; i++) {
    offsets.push(Buffer.concat(chunks).length);
    chunks.push(Buffer.from(`${i + 1} 0 obj\n`, 'binary'), objects[i], Buffer.from('\nendobj\n', 'binary'));
  }
  const xrefOffset = Buffer.concat(chunks).length;
  chunks.push(Buffer.from(`xref\n0 ${objects.length + 1}\n0000000000 65535 f \n${offsets.slice(1).map(offset => `${String(offset).padStart(10, '0')} 00000 n \n`).join('')}trailer\n<< /Size ${objects.length + 1} /Root 1 0 R >>\nstartxref\n${xrefOffset}\n%%EOF`, 'binary'));
  return Buffer.concat(chunks);
}
