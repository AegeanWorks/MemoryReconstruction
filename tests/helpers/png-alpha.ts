import { readFileSync } from 'node:fs';
import { inflateSync } from 'node:zlib';

/** Minimal 8-bit RGBA PNG reader, so art guards need no image dependency. */
export function decodePng(path: string): { width: number; height: number; pixels: Uint8Array } {
  const buf = readFileSync(path);
  let off = 8;
  let width = 0;
  let height = 0;
  let bitDepth = 0;
  let colorType = 0;
  const chunks: Buffer[] = [];
  while (off + 8 <= buf.length) {
    const len = buf.readUInt32BE(off);
    const type = buf.toString('ascii', off + 4, off + 8);
    const data = buf.subarray(off + 8, off + 8 + len);
    if (type === 'IHDR') {
      width = data.readUInt32BE(0);
      height = data.readUInt32BE(4);
      bitDepth = data[8];
      colorType = data[9];
    } else if (type === 'IDAT') chunks.push(Buffer.from(data));
    else if (type === 'IEND') break;
    off += 12 + len;
  }
  if (bitDepth !== 8 || colorType !== 6)
    throw new Error(`unsupported PNG ${path}: depth ${bitDepth}, type ${colorType}`);
  const raw = inflateSync(Buffer.concat(chunks));
  const stride = width * 4;
  const pixels = new Uint8Array(stride * height);
  let prev = new Uint8Array(stride);
  let p = 0;
  for (let y = 0; y < height; y++) {
    const filter = raw[p++];
    const row = pixels.subarray(y * stride, (y + 1) * stride);
    for (let x = 0; x < stride; x++) {
      const a = x >= 4 ? row[x - 4] : 0;
      const b = prev[x];
      const c = x >= 4 ? prev[x - 4] : 0;
      let value = raw[p++];
      if (filter === 1) value = (value + a) & 255;
      else if (filter === 2) value = (value + b) & 255;
      else if (filter === 3) value = (value + Math.floor((a + b) / 2)) & 255;
      else if (filter === 4) {
        const pa = Math.abs(b - c), pb = Math.abs(a - c), pc = Math.abs(a + b - 2 * c);
        const pred = pa <= pb && pa <= pc ? a : pb <= pc ? b : c;
        value = (value + pred) & 255;
      } else if (filter !== 0) throw new Error(`bad PNG filter ${filter}`);
      row[x] = value;
    }
    prev = row;
  }
  return { width, height, pixels };
}

/** Opaque mask of one animation frame, indexed row-major. */
export function frameAlpha(path: string, frame: number, row: number, col: number): Uint8Array {
  const { width, pixels } = decodePng(path);
  const out = new Uint8Array(frame * frame);
  for (let y = 0; y < frame; y++)
    for (let x = 0; x < frame; x++)
      out[y * frame + x] = pixels[((row * frame + y) * width + col * frame + x) * 4 + 3];
  return out;
}

export function maskIoU(a: Uint8Array, b: Uint8Array): number {
  let overlap = 0;
  let union = 0;
  for (let i = 0; i < a.length; i++) {
    const x = a[i] > 128;
    const y = b[i] > 128;
    if (x && y) overlap++;
    if (x || y) union++;
  }
  return union === 0 ? 1 : overlap / union;
}
