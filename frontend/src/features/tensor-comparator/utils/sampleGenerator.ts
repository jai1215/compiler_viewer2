import type { TensorDtype, Endianness } from '../types';

export interface SamplePreset {
  id: string;
  title: string;
  description: string;
  category: string;
  shape: number[];
  dtype: TensorDtype;
  endianness: Endianness;
  expectedOutcome: string;
}

export const PRESET_SAMPLES: SamplePreset[] = [
  {
    id: 'identical_int8',
    title: '1. Identical Tensor (int8)',
    description: 'Two identical int8 tensors [1, 16, 28, 28] with zero differences.',
    category: 'Baseline',
    shape: [1, 16, 28, 28],
    dtype: 'int8',
    endianness: 'little',
    expectedOutcome: '100% Match (0 errors, MAE = 0)',
  },
  {
    id: 'quant_noise_int8',
    title: '2. Quantization Tolerance (±1, ±2)',
    description: 'Realistic quantization rounding noise where 100% of diffs are within ±1 or ±2.',
    category: 'Quantization',
    shape: [1, 32, 14, 14],
    dtype: 'int8',
    endianness: 'little',
    expectedOutcome: 'Quantization Tolerance (All mismatches are ±1 or ±2)',
  },
  {
    id: 'channel_corruption_int8',
    title: '3. Channel Outlier (Channel #3 & #7)',
    description: 'Channels #3 and #7 have severe data corruption, while all other channels match perfectly.',
    category: 'Structural Fault',
    shape: [1, 8, 32, 32],
    dtype: 'int8',
    endianness: 'little',
    expectedOutcome: 'Localized Channel Error (Channel #3 and #7 highlighted)',
  },
  {
    id: 'stride_periodic_int16',
    title: '4. Periodic Stride Error (Every 16 elems)',
    description: 'Periodic memory alignment error occurring systematically every 16 elements (int16).',
    category: 'Memory/HW Alignment',
    shape: [1, 4, 32, 32],
    dtype: 'int16',
    endianness: 'little',
    expectedOutcome: 'Stride Periodic Pattern Detected (Period = 16 elements)',
  },
  {
    id: 'spatial_block_fp32',
    title: '5. Spatial Corner Block Mismatch (float32)',
    description: 'A 2D tile block in the bottom-right quadrant of each spatial slice has mismatching float32 data.',
    category: 'Spatial/Tile',
    shape: [1, 4, 16, 16],
    dtype: 'float32',
    endianness: 'little',
    expectedOutcome: 'Spatial Heatmap shows bottom-right quadrant localized error',
  },
  {
    id: 'int4_packed_tensor',
    title: '6. Packed 4-Bit Tensor (int4)',
    description: 'int4 nibble-packed tensor [1, 16, 16, 16] with subtle ±1 quantization diffs.',
    category: 'Quantization',
    shape: [1, 16, 16, 16],
    dtype: 'int4',
    endianness: 'little',
    expectedOutcome: '4-bit Nibble Unpacking & comparison',
  },
  {
    id: 'bf16_precision',
    title: '7. BFloat16 Tensor Comparison',
    description: 'bfloat16 precision tensor [1, 8, 16, 16] comparing FP32 conversion rounding.',
    category: 'Floating Point',
    shape: [1, 8, 16, 16],
    dtype: 'bfloat16',
    endianness: 'little',
    expectedOutcome: 'bfloat16 decoded floating point error analysis',
  },
];

// Helper to encode float32 to bfloat16 (upper 16 bits)
function float32ToBFloat16(val: number): number {
  const buf = new ArrayBuffer(4);
  const view = new DataView(buf);
  view.setFloat32(0, val, false);
  return view.getUint16(0, false);
}

export function generatePresetBuffers(presetId: string): {
  bufferA: ArrayBuffer;
  bufferB: ArrayBuffer;
  preset: SamplePreset;
} {
  const preset = PRESET_SAMPLES.find((p) => p.id === presetId) || PRESET_SAMPLES[0];
  const count = preset.shape.reduce((a, b) => a * b, 1);

  if (preset.id === 'identical_int8') {
    const bufA = new ArrayBuffer(count);
    const bufB = new ArrayBuffer(count);
    const u8A = new Uint8Array(bufA);
    const u8B = new Uint8Array(bufB);
    for (let i = 0; i < count; i++) {
      const val = (Math.sin(i * 0.05) * 60 + (i % 30) - 15) & 0xff;
      u8A[i] = val;
      u8B[i] = val;
    }
    return { bufferA: bufA, bufferB: bufB, preset };
  }

  if (preset.id === 'quant_noise_int8') {
    const bufA = new ArrayBuffer(count);
    const bufB = new ArrayBuffer(count);
    const i8A = new Int8Array(bufA);
    const i8B = new Int8Array(bufB);
    for (let i = 0; i < count; i++) {
      const base = Math.round(Math.sin(i * 0.08) * 80);
      i8A[i] = base;
      // Inject random ±1 or ±2 noise on ~30% of elements
      const rand = Math.sin(i * 997.1);
      let noise = 0;
      if (rand > 0.6) noise = 1;
      else if (rand > 0.4) noise = -1;
      else if (rand > 0.3) noise = 2;
      else if (rand > 0.2) noise = -2;

      i8B[i] = Math.max(-128, Math.min(127, base + noise));
    }
    return { bufferA: bufA, bufferB: bufB, preset };
  }

  if (preset.id === 'channel_corruption_int8') {
    const bufA = new ArrayBuffer(count);
    const bufB = new ArrayBuffer(count);
    const i8A = new Int8Array(bufA);
    const i8B = new Int8Array(bufB);
    const spatialSize = preset.shape[2] * preset.shape[3]; // 32 * 32 = 1024
    for (let i = 0; i < count; i++) {
      const c = Math.floor(i / spatialSize) % preset.shape[1];
      const base = Math.round(Math.cos(i * 0.02) * 50);
      i8A[i] = base;
      if (c === 3 || c === 7) {
        // Corrupted channels
        i8B[i] = Math.round((Math.sin(i * 0.1) * 120)) & 0x7f;
      } else {
        i8B[i] = base;
      }
    }
    return { bufferA: bufA, bufferB: bufB, preset };
  }

  if (preset.id === 'stride_periodic_int16') {
    const bufA = new ArrayBuffer(count * 2);
    const bufB = new ArrayBuffer(count * 2);
    const viewA = new DataView(bufA);
    const viewB = new DataView(bufB);
    for (let i = 0; i < count; i++) {
      const base = Math.round(Math.sin(i * 0.03) * 5000);
      viewA.setInt16(i * 2, base, true);
      if (i % 16 === 0) {
        // Every 16th element has systematic alignment error
        viewB.setInt16(i * 2, base + 250, true);
      } else {
        viewB.setInt16(i * 2, base, true);
      }
    }
    return { bufferA: bufA, bufferB: bufB, preset };
  }

  if (preset.id === 'spatial_block_fp32') {
    const bufA = new ArrayBuffer(count * 4);
    const bufB = new ArrayBuffer(count * 4);
    const viewA = new DataView(bufA);
    const viewB = new DataView(bufB);
    const H = preset.shape[2];
    const W = preset.shape[3];
    for (let i = 0; i < count; i++) {
      const h = Math.floor(i / W) % H;
      const w = i % W;
      const base = Math.sin(i * 0.1) * 2.5;
      viewA.setFloat32(i * 4, base, true);
      // Bottom right quadrant (h >= 10 && w >= 10)
      if (h >= 10 && w >= 10) {
        viewB.setFloat32(i * 4, base + 1.25, true);
      } else {
        viewB.setFloat32(i * 4, base, true);
      }
    }
    return { bufferA: bufA, bufferB: bufB, preset };
  }

  if (preset.id === 'int4_packed_tensor') {
    // 2 elements per byte
    const byteCount = Math.ceil(count / 2);
    const bufA = new ArrayBuffer(byteCount);
    const bufB = new ArrayBuffer(byteCount);
    const u8A = new Uint8Array(bufA);
    const u8B = new Uint8Array(bufB);
    for (let b = 0; b < byteCount; b++) {
      const low4A = (b % 7) & 0x0f;
      const high4A = ((b + 3) % 7) & 0x0f;
      u8A[b] = (high4A << 4) | low4A;

      // Small ±1 noise in low nibble on alternate bytes
      const low4B = (b % 2 === 0) ? ((low4A + 1) & 0x0f) : low4A;
      const high4B = high4A;
      u8B[b] = (high4B << 4) | low4B;
    }
    return { bufferA: bufA, bufferB: bufB, preset };
  }

  if (preset.id === 'bf16_precision') {
    const bufA = new ArrayBuffer(count * 2);
    const bufB = new ArrayBuffer(count * 2);
    const viewA = new DataView(bufA);
    const viewB = new DataView(bufB);
    for (let i = 0; i < count; i++) {
      const baseFloat = Math.sin(i * 0.05) * 10.0;
      const bfA = float32ToBFloat16(baseFloat);
      viewA.setUint16(i * 2, bfA, true);
      // Diff on ~15% of elements
      const bfB = (i % 7 === 0) ? float32ToBFloat16(baseFloat + 0.15) : bfA;
      viewB.setUint16(i * 2, bfB, true);
    }
    return { bufferA: bufA, bufferB: bufB, preset };
  }

  return {
    bufferA: new ArrayBuffer(0),
    bufferB: new ArrayBuffer(0),
    preset,
  };
}
