import zlib from "node:zlib";

export interface DecodedPng {
  width: number;
  height: number;
  data: Uint8Array;
}

function readUInt32(buffer: Buffer, offset: number): number {
  return buffer.readUInt32BE(offset);
}

function paethPredictor(a: number, b: number, c: number): number {
  const p = a + b - c;
  const pa = Math.abs(p - a);
  const pb = Math.abs(p - b);
  const pc = Math.abs(p - c);
  if (pa <= pb && pa <= pc) return a;
  if (pb <= pc) return b;
  return c;
}

function unfilterScanlines(
  raw: Buffer,
  width: number,
  height: number,
  bytesPerPixel: number,
): Uint8Array {
  const stride = width * bytesPerPixel;
  const output = new Uint8Array(height * stride);
  let inputOffset = 0;
  let outputOffset = 0;

  for (let y = 0; y < height; y++) {
    const filter = raw[inputOffset++];
    for (let x = 0; x < stride; x++) {
      const value = raw[inputOffset++];
      const left = x >= bytesPerPixel ? output[outputOffset + x - bytesPerPixel] : 0;
      const up = y > 0 ? output[outputOffset + x - stride] : 0;
      const upLeft = y > 0 && x >= bytesPerPixel ? output[outputOffset + x - stride - bytesPerPixel] : 0;

      switch (filter) {
        case 0:
          output[outputOffset + x] = value;
          break;
        case 1:
          output[outputOffset + x] = (value + left) & 0xff;
          break;
        case 2:
          output[outputOffset + x] = (value + up) & 0xff;
          break;
        case 3:
          output[outputOffset + x] = (value + Math.floor((left + up) / 2)) & 0xff;
          break;
        case 4:
          output[outputOffset + x] = (value + paethPredictor(left, up, upLeft)) & 0xff;
          break;
        default:
          throw new Error(`Unsupported PNG filter type: ${filter}`);
      }
    }
    outputOffset += stride;
  }

  return output;
}

function toRgba(
  pixels: Uint8Array,
  width: number,
  height: number,
  colorType: number,
): Uint8Array {
  const rgba = new Uint8Array(width * height * 4);
  if (colorType === 6) {
    rgba.set(pixels);
    return rgba;
  }

  if (colorType === 2) {
    for (let index = 0, out = 0; index < pixels.length; index += 3, out += 4) {
      rgba[out] = pixels[index];
      rgba[out + 1] = pixels[index + 1];
      rgba[out + 2] = pixels[index + 2];
      rgba[out + 3] = 255;
    }
    return rgba;
  }

  if (colorType === 0) {
    for (let index = 0, out = 0; index < pixels.length; index += 1, out += 4) {
      const value = pixels[index];
      rgba[out] = value;
      rgba[out + 1] = value;
      rgba[out + 2] = value;
      rgba[out + 3] = 255;
    }
    return rgba;
  }

  throw new Error(`Unsupported PNG color type: ${colorType}`);
}

export function decodePng(buffer: Buffer): DecodedPng {
  const signature = buffer.subarray(0, 8);
  const expected = Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]);
  if (!signature.equals(expected)) {
    throw new Error("Invalid PNG signature");
  }

  let width = 0;
  let height = 0;
  let bitDepth = 0;
  let colorType = 0;
  const idatChunks: Buffer[] = [];
  let offset = 8;

  while (offset < buffer.length) {
    const length = readUInt32(buffer, offset);
    offset += 4;
    const type = buffer.toString("ascii", offset, offset + 4);
    offset += 4;
    const chunk = buffer.subarray(offset, offset + length);
    offset += length;
    offset += 4;

    if (type === "IHDR") {
      width = readUInt32(chunk, 0);
      height = readUInt32(chunk, 4);
      bitDepth = chunk[8];
      colorType = chunk[9];
      if (bitDepth !== 8) {
        throw new Error(`Unsupported PNG bit depth: ${bitDepth}`);
      }
      if (chunk[12] !== 0) {
        throw new Error("Unsupported interlaced PNG");
      }
    } else if (type === "IDAT") {
      idatChunks.push(chunk);
    } else if (type === "IEND") {
      break;
    }
  }

  if (width <= 0 || height <= 0) {
    throw new Error("Missing PNG dimensions");
  }

  const bytesPerPixel = colorType === 6 ? 4 : colorType === 2 ? 3 : colorType === 0 ? 1 : 0;
  if (bytesPerPixel === 0) {
    throw new Error(`Unsupported PNG color type: ${colorType}`);
  }

  const inflated = zlib.inflateSync(Buffer.concat(idatChunks));
  const pixels = unfilterScanlines(inflated, width, height, bytesPerPixel);
  return {
    width,
    height,
    data: toRgba(pixels, width, height, colorType),
  };
}
