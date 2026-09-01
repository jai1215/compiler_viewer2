import type { TensorDtype, Endianness, ParsedTensor } from '../types';

export function getBytesPerElement(dtype: TensorDtype): number {
  switch (dtype) {
    case 'int4':
    case 'uint4':
      return 0.5;
    case 'int8':
    case 'uint8':
      return 1;
    case 'int16':
    case 'uint16':
    case 'float16':
    case 'bfloat16':
      return 2;
    case 'int32':
    case 'uint32':
    case 'float32':
      return 4;
    default:
      return 1;
  }
}

export function computeStrides(shape: number[]): number[] {
  const rank = shape.length;
  const strides = new Array(rank);
  let stride = 1;
  for (let i = rank - 1; i >= 0; i--) {
    strides[i] = stride;
    stride *= shape[i] || 1;
  }
  return strides;
}

export function flatIndexToCoords(flatIndex: number, strides: number[], shape: number[]): number[] {
  const rank = shape.length;
  const coords = new Array(rank);
  let rem = flatIndex;
  for (let i = 0; i < rank; i++) {
    const s = strides[i];
    coords[i] = Math.floor(rem / s);
    rem %= s;
  }
  return coords;
}

export function coordsToFlatIndex(coords: number[], strides: number[]): number {
  let idx = 0;
  for (let i = 0; i < coords.length; i++) {
    idx += coords[i] * strides[i];
  }
  return idx;
}

// Convert 16-bit Float16 (IEEE 754 half precision) to 32-bit float
export function decodeFloat16(h: number): number {
  const s = (h & 0x8000) >> 15;
  const e = (h & 0x7c00) >> 10;
  const f = h & 0x03ff;

  if (e === 0) {
    return (s ? -1 : 1) * Math.pow(2, -14) * (f / 1024);
  }
  if (e === 0x1f) {
    return f ? NaN : (s ? -Infinity : Infinity);
  }
  return (s ? -1 : 1) * Math.pow(2, e - 15) * (1 + f / 1024);
}

// Convert 16-bit BFloat16 to 32-bit float
export function decodeBFloat16(bf: number): number {
  // bfloat16 is simply the upper 16 bits of IEEE 754 float32
  const buf = new ArrayBuffer(4);
  const view = new DataView(buf);
  view.setUint32(0, bf << 16, false); // big-endian
  return view.getFloat32(0, false);
}

export function parseTensorBuffer(
  buffer: ArrayBuffer,
  shape: number[],
  dtype: TensorDtype,
  endianness: Endianness = 'little'
): ParsedTensor {
  const isLittle = endianness === 'little';
  const expectedElementCount = shape.reduce((a, b) => a * b, 1);
  const bytesPerElem = getBytesPerElement(dtype);
  const totalBytes = buffer.byteLength;
  const strides = computeStrides(shape);
  const rawBytes = new Uint8Array(buffer);

  let elementCount = expectedElementCount;
  if (bytesPerElem >= 1) {
    const maxPossibleElements = Math.floor(totalBytes / bytesPerElem);
    elementCount = Math.min(expectedElementCount, maxPossibleElements);
  } else {
    // 4-bit
    const maxPossibleElements = totalBytes * 2;
    elementCount = Math.min(expectedElementCount, maxPossibleElements);
  }

  const data = new Float64Array(elementCount);
  const view = new DataView(buffer);

  if (dtype === 'int8') {
    const i8 = new Int8Array(buffer, 0, elementCount);
    for (let i = 0; i < elementCount; i++) data[i] = i8[i];
  } else if (dtype === 'uint8') {
    const u8 = new Uint8Array(buffer, 0, elementCount);
    for (let i = 0; i < elementCount; i++) data[i] = u8[i];
  } else if (dtype === 'int4') {
    // Nibble extraction: each byte has 2 values
    for (let i = 0; i < elementCount; i++) {
      const byteIdx = Math.floor(i / 2);
      const isUpper = i % 2 === 1;
      const b = rawBytes[byteIdx];
      let val = isUpper ? (b >> 4) & 0x0f : b & 0x0f;
      // Sign-extend 4-bit signed (-8 to +7)
      if (val >= 8) val -= 16;
      data[i] = val;
    }
  } else if (dtype === 'uint4') {
    for (let i = 0; i < elementCount; i++) {
      const byteIdx = Math.floor(i / 2);
      const isUpper = i % 2 === 1;
      const b = rawBytes[byteIdx];
      data[i] = isUpper ? (b >> 4) & 0x0f : b & 0x0f;
    }
  } else if (dtype === 'int16') {
    for (let i = 0; i < elementCount; i++) {
      data[i] = view.getInt16(i * 2, isLittle);
    }
  } else if (dtype === 'uint16') {
    for (let i = 0; i < elementCount; i++) {
      data[i] = view.getUint16(i * 2, isLittle);
    }
  } else if (dtype === 'int32') {
    for (let i = 0; i < elementCount; i++) {
      data[i] = view.getInt32(i * 4, isLittle);
    }
  } else if (dtype === 'uint32') {
    for (let i = 0; i < elementCount; i++) {
      data[i] = view.getUint32(i * 4, isLittle);
    }
  } else if (dtype === 'float32') {
    for (let i = 0; i < elementCount; i++) {
      data[i] = view.getFloat32(i * 4, isLittle);
    }
  } else if (dtype === 'float16') {
    for (let i = 0; i < elementCount; i++) {
      const u16 = view.getUint16(i * 2, isLittle);
      data[i] = decodeFloat16(u16);
    }
  } else if (dtype === 'bfloat16') {
    for (let i = 0; i < elementCount; i++) {
      const u16 = view.getUint16(i * 2, isLittle);
      data[i] = decodeBFloat16(u16);
    }
  }

  return {
    shape,
    strides,
    dtype,
    endianness,
    data,
    rawBytes,
    elementCount,
  };
}

export function flatIndexToByteOffset(flatIndex: number, dtype: TensorDtype): number {
  const bytesPerElem = getBytesPerElement(dtype);
  return Math.floor(flatIndex * bytesPerElem);
}
