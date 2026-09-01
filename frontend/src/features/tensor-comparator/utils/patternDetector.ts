import type {
  ParsedTensor,
  MismatchLocation,
  PeriodicPatternMatch,
  DimensionErrorProfile,
} from '../types';

export function detectPeriodicPatterns(
  mismatches: MismatchLocation[],
  _totalElements?: number
): PeriodicPatternMatch[] {
  if (mismatches.length < 4) return [];

  const intervals = new Map<number, number>();
  const strideCandidates = [2, 4, 8, 16, 32, 64, 128, 256, 512, 1024];

  // 1. Check direct deltas between consecutive mismatches
  for (let i = 1; i < Math.min(mismatches.length, 5000); i++) {
    const delta = mismatches[i].flatIndex - mismatches[i - 1].flatIndex;
    if (delta > 0 && delta <= 4096) {
      intervals.set(delta, (intervals.get(delta) || 0) + 1);
    }
  }

  // 2. Modulo alignment check for typical power-of-two strides and dimension strides
  const patterns: PeriodicPatternMatch[] = [];

  // Check the most frequent direct intervals
  const sortedIntervals = Array.from(intervals.entries()).sort((a, b) => b[1] - a[1]);
  for (const [interval, count] of sortedIntervals.slice(0, 3)) {
    const ratio = count / (mismatches.length - 1);
    if (ratio > 0.3) {
      patterns.push({
        stride: interval,
        confidence: Math.round(ratio * 100),
        description: `Exact periodic delta detected: every ${interval} elements (~${(ratio * 100).toFixed(1)}% of mismatches)`,
      });
    }
  }

  // Check candidate strides modulo consistency
  for (const stride of strideCandidates) {
    if (patterns.some((p) => p.stride === stride)) continue;

    const modCounts = new Array(stride).fill(0);
    const sampleSize = Math.min(mismatches.length, 10000);
    for (let i = 0; i < sampleSize; i++) {
      const rem = mismatches[i].flatIndex % stride;
      modCounts[rem]++;
    }

    // If mismatches are heavily concentrated on specific remainders
    const activeRemainders = modCounts.filter((c) => c > sampleSize * 0.15).length;
    const maxRemainderCount = Math.max(...modCounts);
    const concentration = maxRemainderCount / sampleSize;

    if (activeRemainders <= 2 && concentration > 0.4 && mismatches.length > 10) {
      patterns.push({
        stride,
        confidence: Math.round(concentration * 100),
        description: `Stride alignment (${stride}): ~${(concentration * 100).toFixed(1)}% concentrated at offset (idx % ${stride})`,
      });
    }
  }

  return patterns;
}

export function computeDimensionProfiles(
  tensorA: ParsedTensor,
  tensorB: ParsedTensor
): {
  channelProfile?: DimensionErrorProfile[];
  spatialProfile?: {
    heightMismatches: number[];
    widthMismatches: number[];
  };
  blockPatterns: string[];
} {
  const shape = tensorA.shape;
  const rank = shape.length;
  const strides = tensorA.strides;
  const dataA = tensorA.data;
  const dataB = tensorB.data;
  const count = Math.min(tensorA.elementCount, tensorB.elementCount);

  const blockPatterns: string[] = [];

  // If 3D or 4D tensor (e.g. [N, C, H, W] or [C, H, W])
  let channelDimIndex = -1;
  let heightDimIndex = -1;
  let widthDimIndex = -1;

  if (rank === 4) {
    // [N, C, H, W]
    channelDimIndex = 1;
    heightDimIndex = 2;
    widthDimIndex = 3;
  } else if (rank === 3) {
    // [C, H, W] or [N, H, W]
    channelDimIndex = 0;
    heightDimIndex = 1;
    widthDimIndex = 2;
  } else if (rank === 2) {
    heightDimIndex = 0;
    widthDimIndex = 1;
  }

  let channelProfile: DimensionErrorProfile[] | undefined = undefined;

  if (channelDimIndex >= 0) {
    const numChannels = shape[channelDimIndex];
    const channelElems = count / numChannels;

    const channelStats = Array.from({ length: numChannels }, (_, idx) => ({
      dimIndex: idx,
      dimName: `Channel ${idx}`,
      size: channelElems,
      mismatchCount: 0,
      mismatchRate: 0,
      sumDiff: 0,
      meanDiff: 0,
      maxDiff: 0,
    }));

    for (let i = 0; i < count; i++) {
      const c = Math.floor(i / strides[channelDimIndex]) % numChannels;
      const diff = Math.abs(dataB[i] - dataA[i]);
      if (diff > 1e-9) {
        channelStats[c].mismatchCount++;
        channelStats[c].sumDiff += diff;
        if (diff > channelStats[c].maxDiff) {
          channelStats[c].maxDiff = diff;
        }
      }
    }

    const corruptedChannels: number[] = [];
    channelProfile = channelStats.map((st) => {
      const rate = channelElems > 0 ? (st.mismatchCount / channelElems) * 100 : 0;
      const mean = st.mismatchCount > 0 ? st.sumDiff / st.mismatchCount : 0;
      if (rate > 50) {
        corruptedChannels.push(st.dimIndex);
      }
      return {
        dimIndex: st.dimIndex,
        dimName: st.dimName,
        size: channelElems,
        mismatchCount: st.mismatchCount,
        mismatchRate: rate,
        meanDiff: mean,
        maxDiff: st.maxDiff,
      };
    });

    if (corruptedChannels.length > 0 && corruptedChannels.length <= 4) {
      blockPatterns.push(
        `Specific Channel Outliers: Channel(s) [${corruptedChannels.join(', ')}] have extreme error rates (>50%).`
      );
    }
  }

  let spatialProfile: { heightMismatches: number[]; widthMismatches: number[] } | undefined = undefined;

  if (heightDimIndex >= 0 && widthDimIndex >= 0) {
    const H = shape[heightDimIndex];
    const W = shape[widthDimIndex];
    const heightMismatches = new Array(H).fill(0);
    const widthMismatches = new Array(W).fill(0);

    for (let i = 0; i < count; i++) {
      const diff = Math.abs(dataB[i] - dataA[i]);
      if (diff > 1e-9) {
        const h = Math.floor(i / strides[heightDimIndex]) % H;
        const w = Math.floor(i / strides[widthDimIndex]) % W;
        heightMismatches[h]++;
        widthMismatches[w]++;
      }
    }

    spatialProfile = { heightMismatches, widthMismatches };

    // Check padding / border issues (e.g., top/bottom row or left/right col only)
    const topBottomErrors = heightMismatches[0] + heightMismatches[H - 1];
    const totalSpatialErrors = heightMismatches.reduce((a, b) => a + b, 0);
    if (totalSpatialErrors > 0 && topBottomErrors / totalSpatialErrors > 0.7) {
      blockPatterns.push('Border/Padding Bias: Over 70% of spatial mismatches are concentrated on edge rows (Height 0 or H-1).');
    }
  }

  return { channelProfile, spatialProfile, blockPatterns };
}
