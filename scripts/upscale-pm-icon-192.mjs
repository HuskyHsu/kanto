import fs from 'node:fs';
import path from 'node:path';
import zlib from 'node:zlib';

const SRC_DIR = path.resolve('public/images/pmIcon');
const OUT_DIR = path.resolve('public/images/pmIcon192');
const TARGET_SIZE = 192;
const MAX_CONTENT = 176; // Leave >= 8px margin on each side of 192x192
const MAX_SCALE = 5;

const CRC_TABLE = new Uint32Array(256);
for (let n = 0; n < 256; n++) {
  let c = n;
  for (let k = 0; k < 8; k++) {
    c = (c & 1) !== 0 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
  }
  CRC_TABLE[n] = c >>> 0;
}

function crc32(buf) {
  let c = 0xffffffff;
  for (let i = 0; i < buf.length; i++) {
    c = CRC_TABLE[(c ^ buf[i]) & 0xff] ^ (c >>> 8);
  }
  return (c ^ 0xffffffff) >>> 0;
}

function makeChunk(type, data) {
  const len = Buffer.alloc(4);
  len.writeUInt32BE(data.length, 0);
  const typeBuf = Buffer.from(type, 'ascii');
  const crcBuf = Buffer.alloc(4);
  crcBuf.writeUInt32BE(crc32(Buffer.concat([typeBuf, data])), 0);
  return Buffer.concat([len, typeBuf, data, crcBuf]);
}

function paethPredictor(a, b, c) {
  const p = a + b - c;
  const pa = Math.abs(p - a);
  const pb = Math.abs(p - b);
  const pc = Math.abs(p - c);
  if (pa <= pb && pa <= pc) return a;
  if (pb <= pc) return b;
  return c;
}

function unfilterScanlines(raw, width, height, bpp) {
  const stride = width * bpp;
  const out = Buffer.alloc(height * stride);
  for (let y = 0; y < height; y++) {
    const filterType = raw[y * (stride + 1)];
    const srcOff = y * (stride + 1) + 1;
    const dstOff = y * stride;
    const prevOff = (y - 1) * stride;

    for (let x = 0; x < stride; x++) {
      const filt = raw[srcOff + x];
      const a = x >= bpp ? out[dstOff + x - bpp] : 0;
      const b = y > 0 ? out[prevOff + x] : 0;
      const c = y > 0 && x >= bpp ? out[prevOff + x - bpp] : 0;
      let val = filt;
      if (filterType === 1) val = (filt + a) & 0xff;
      else if (filterType === 2) val = (filt + b) & 0xff;
      else if (filterType === 3) val = (filt + ((a + b) >> 1)) & 0xff;
      else if (filterType === 4) val = (filt + paethPredictor(a, b, c)) & 0xff;
      out[dstOff + x] = val;
    }
  }
  return out;
}

function upscaleCroppedCentered192(inputBuf) {
  const sig = inputBuf.subarray(0, 8);
  const PNG_SIG = Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]);
  if (!sig.equals(PNG_SIG)) {
    throw new Error('Not a valid PNG file');
  }

  let offset = 8;
  let width = 0;
  let height = 0;
  let bitDepth = 0;
  let colorType = 0;
  let trnsData = null;
  const preservedChunks = [];
  const idatParts = [];

  while (offset < inputBuf.length) {
    const length = inputBuf.readUInt32BE(offset);
    const type = inputBuf.toString('ascii', offset + 4, offset + 8);
    const data = inputBuf.subarray(offset + 8, offset + 8 + length);
    offset += 12 + length;

    if (type === 'IHDR') {
      width = data.readUInt32BE(0);
      height = data.readUInt32BE(4);
      bitDepth = data[8];
      colorType = data[9];
      if (
        (colorType === 3 && ![1, 2, 4, 8].includes(bitDepth)) ||
        (colorType !== 3 && (bitDepth !== 8 || (colorType !== 6 && colorType !== 2)))
      ) {
        throw new Error(`Unsupported PNG format: bitDepth=${bitDepth}, colorType=${colorType}`);
      }
    } else if (type === 'PLTE' || type === 'tRNS') {
      if (type === 'tRNS') trnsData = data;
      preservedChunks.push({ type, data });
    } else if (type === 'IDAT') {
      idatParts.push(data);
    } else if (type === 'IEND') {
      break;
    }
  }

  const inflated = zlib.inflateSync(Buffer.concat(idatParts));
  let pixels;
  let bpp;
  let outBitDepth = bitDepth;

  if (colorType === 3 && bitDepth < 8) {
    const stride = Math.ceil((width * bitDepth) / 8);
    const packed = Buffer.alloc(height * stride);
    for (let y = 0; y < height; y++) {
      const filterType = inflated[y * (stride + 1)];
      const srcOff = y * (stride + 1) + 1;
      const dstOff = y * stride;
      const prevOff = (y - 1) * stride;
      for (let x = 0; x < stride; x++) {
        const filt = inflated[srcOff + x];
        const a = x >= 1 ? packed[dstOff + x - 1] : 0;
        const b = y > 0 ? packed[prevOff + x] : 0;
        const c = y > 0 && x >= 1 ? packed[prevOff + x - 1] : 0;
        let val = filt;
        if (filterType === 1) val = (filt + a) & 0xff;
        else if (filterType === 2) val = (filt + b) & 0xff;
        else if (filterType === 3) val = (filt + ((a + b) >> 1)) & 0xff;
        else if (filterType === 4) val = (filt + paethPredictor(a, b, c)) & 0xff;
        packed[dstOff + x] = val;
      }
    }
    pixels = Buffer.alloc(width * height);
    const mask = (1 << bitDepth) - 1;
    const perByte = 8 / bitDepth;
    for (let y = 0; y < height; y++) {
      for (let x = 0; x < width; x++) {
        const byteVal = packed[y * stride + Math.floor(x / perByte)];
        const shift = (perByte - 1 - (x % perByte)) * bitDepth;
        pixels[y * width + x] = (byteVal >> shift) & mask;
      }
    }
    bpp = 1;
    outBitDepth = 8;
  } else {
    bpp = colorType === 3 ? 1 : colorType === 2 ? 3 : 4;
    pixels = unfilterScanlines(inflated, width, height, bpp);
  }

  // Determine transparent index (for indexed PNG)
  let transparentIdx = 0;
  if (colorType === 3 && trnsData) {
    for (let i = 0; i < trnsData.length; i++) {
      if (trnsData[i] === 0) {
        transparentIdx = i;
        break;
      }
    }
  }

  const isOpaque = (x, y) => {
    const off = (y * width + x) * bpp;
    if (colorType === 3) {
      const idx = pixels[off];
      if (trnsData && idx < trnsData.length) {
        return trnsData[idx] > 0;
      }
      return idx !== transparentIdx;
    }
    if (colorType === 6) {
      return pixels[off + 3] > 0;
    }
    return true;
  };

  // Compute bounding box of non-transparent pixels
  let minX = width;
  let minY = height;
  let maxX = -1;
  let maxY = -1;
  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      if (isOpaque(x, y)) {
        if (x < minX) minX = x;
        if (x > maxX) maxX = x;
        if (y < minY) minY = y;
        if (y > maxY) maxY = y;
      }
    }
  }

  if (maxX < minX || maxY < minY) {
    minX = 0;
    minY = 0;
    maxX = width - 1;
    maxY = height - 1;
  }

  const cropW = maxX - minX + 1;
  const cropH = maxY - minY + 1;
  const maxDim = Math.max(cropW, cropH);
  const scale = Math.max(1, Math.min(MAX_SCALE, Math.floor(MAX_CONTENT / maxDim)));

  const scaledW = cropW * scale;
  const scaledH = cropH * scale;
  const padLeft = Math.floor((TARGET_SIZE - scaledW) / 2);
  const padTop = Math.floor((TARGET_SIZE - scaledH) / 2);

  const outStride = TARGET_SIZE * bpp;
  const outRaw = Buffer.alloc(TARGET_SIZE * (outStride + 1));

  // Pre-fill transparent background
  for (let y = 0; y < TARGET_SIZE; y++) {
    const rowOff = y * (outStride + 1);
    outRaw[rowOff] = 0; // Filter None
    if (colorType === 3 && transparentIdx !== 0) {
      outRaw.fill(transparentIdx, rowOff + 1, rowOff + 1 + outStride);
    }
  }

  for (let y = 0; y < cropH; y++) {
    for (let x = 0; x < cropW; x++) {
      const sOff = ((minY + y) * width + (minX + x)) * bpp;
      for (let sy = 0; sy < scale; sy++) {
        const outY = padTop + y * scale + sy;
        const dstRow = outY * (outStride + 1) + 1;
        for (let sx = 0; sx < scale; sx++) {
          const outX = padLeft + x * scale + sx;
          const dOff = dstRow + outX * bpp;
          for (let k = 0; k < bpp; k++) {
            outRaw[dOff + k] = pixels[sOff + k];
          }
        }
      }
    }
  }

  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(TARGET_SIZE, 0);
  ihdr.writeUInt32BE(TARGET_SIZE, 4);
  ihdr[8] = outBitDepth;
  ihdr[9] = colorType;
  ihdr[10] = 0;
  ihdr[11] = 0;
  ihdr[12] = 0;

  const compressed = zlib.deflateSync(outRaw, { level: 9 });
  const outChunks = [
    PNG_SIG,
    makeChunk('IHDR', ihdr),
    ...preservedChunks.map((c) => makeChunk(c.type, c.data)),
    makeChunk('IDAT', compressed),
    makeChunk('IEND', Buffer.alloc(0)),
  ];
  return Buffer.concat(outChunks);
}

const args = process.argv.slice(2);
const runAll = args.includes('--all');
const idArg = args.find((a) => a.startsWith('--id='))?.split('=')[1] ?? '1';

fs.mkdirSync(OUT_DIR, { recursive: true });

if (runAll) {
  const files = fs.readdirSync(SRC_DIR).filter((f) => f.endsWith('.png'));
  let ok = 0;
  for (const file of files) {
    const out = upscaleCroppedCentered192(fs.readFileSync(path.join(SRC_DIR, file)));
    fs.writeFileSync(path.join(OUT_DIR, file), out);
    ok++;
  }
  console.log(`Upscaled ${ok} PNGs (auto-crop + max integer scale centered in ${TARGET_SIZE}x${TARGET_SIZE}) into ${OUT_DIR}`);
} else {
  const file = `${idArg}.png`;
  const srcPath = path.join(SRC_DIR, file);
  const outPath = path.join(OUT_DIR, file);
  const out = upscaleCroppedCentered192(fs.readFileSync(srcPath));
  fs.writeFileSync(outPath, out);
  console.log(`Upscaled ${srcPath} -> ${outPath} (${out.length} bytes)`);
}
