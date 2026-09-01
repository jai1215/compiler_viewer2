import type {
  ParsedTensor,
  ComparisonStatistics,
  MismatchLocation,
  DiffHistogramBucket,
  ErrorSeverity,
} from '../types';
import { flatIndexToCoords, flatIndexToByteOffset } from './binaryParser';

export function computeComparisonStatistics(
  tensorA: ParsedTensor,
  tensorB: ParsedTensor
): {
  stats: ComparisonStatistics;
  mismatches: MismatchLocation[];
} {
  const countA = tensorA.elementCount;
  const countB = tensorB.elementCount;
  const commonCount = Math.min(countA, countB);
  const dataA = tensorA.data;
  const dataB = tensorB.data;

  let matchCount = 0;
  let mismatchCount = 0;

  let sumDiff = 0;
  let sumAbsDiff = 0;
  let sumSqDiff = 0;
  let maxDiff = 0;
  let minDiff = 0;
  let maxAbsValA = 0;

  let dotProduct = 0;
  let normASq = 0;
  let normBSq = 0;

  let diffWithin1Count = 0;
  let diffWithin2Count = 0;

  const mismatches: MismatchLocation[] = [];
  const maxMismatchesToCollect = 50000; // Cap detailed record to prevent UI lockup on huge data

  // Define histogram buckets for Absolute Diff
  const absBuckets = [
    { label: '0 (Exact)', min: 0, max: 0, count: 0 },
    { label: '±1 (Quant Err)', min: 0.000001, max: 1.0, count: 0 },
    { label: '±2', min: 1.000001, max: 2.0, count: 0 },
    { label: '3 ~ 5', min: 2.000001, max: 5.0, count: 0 },
    { label: '6 ~ 15', min: 5.000001, max: 15.0, count: 0 },
    { label: '16 ~ 50', min: 15.000001, max: 50.0, count: 0 },
    { label: '> 50', min: 50.000001, max: Infinity, count: 0 },
  ];

  // Signed buckets
  const signedBuckets = [
    { label: '< -10', min: -Infinity, max: -10.000001, count: 0 },
    { label: '-10 ~ -3', min: -10, max: -2.000001, count: 0 },
    { label: '-2 ~ -1', min: -2, max: -0.000001, count: 0 },
    { label: '0', min: 0, max: 0, count: 0 },
    { label: '+1 ~ +2', min: 0.000001, max: 2, count: 0 },
    { label: '+3 ~ +10', min: 2.000001, max: 10, count: 0 },
    { label: '> +10', min: 10.000001, max: Infinity, count: 0 },
  ];

  for (let i = 0; i < commonCount; i++) {
    const valA = dataA[i];
    const valB = dataB[i];
    const diff = valB - valA;
    const absDiff = Math.abs(diff);

    if (Math.abs(valA) > maxAbsValA) maxAbsValA = Math.abs(valA);

    dotProduct += valA * valB;
    normASq += valA * valA;
    normBSq += valB * valB;

    if (absDiff < 1e-9) {
      matchCount++;
      absBuckets[0].count++;
      signedBuckets[3].count++;
    } else {
      mismatchCount++;
      sumDiff += diff;
      sumAbsDiff += absDiff;
      sumSqDiff += diff * diff;

      if (mismatchCount === 1) {
        maxDiff = diff;
        minDiff = diff;
      } else {
        if (diff > maxDiff) maxDiff = diff;
        if (diff < minDiff) minDiff = diff;
      }

      if (absDiff <= 1.0001) diffWithin1Count++;
      if (absDiff <= 2.0001) diffWithin2Count++;

      // Populate histogram
      for (let b = 1; b < absBuckets.length; b++) {
        if (absDiff >= absBuckets[b].min && absDiff <= absBuckets[b].max) {
          absBuckets[b].count++;
          break;
        }
      }

      for (let sb = 0; sb < signedBuckets.length; sb++) {
        if (diff >= signedBuckets[sb].min && diff <= signedBuckets[sb].max) {
          signedBuckets[sb].count++;
          break;
        }
      }

      // Collect sample mismatch locations
      if (mismatches.length < maxMismatchesToCollect) {
        mismatches.push({
          flatIndex: i,
          byteOffset: flatIndexToByteOffset(i, tensorA.dtype),
          coords: flatIndexToCoords(i, tensorA.strides, tensorA.shape),
          valA,
          valB,
          diff,
          absDiff,
        });
      }
    }
  }

  const matchRate = commonCount > 0 ? (matchCount / commonCount) * 100 : 100;
  const mismatchRate = commonCount > 0 ? (mismatchCount / commonCount) * 100 : 0;
  const mae = mismatchCount > 0 ? sumAbsDiff / commonCount : 0;
  const meanDiff = mismatchCount > 0 ? sumDiff / commonCount : 0;
  const mse = commonCount > 0 ? sumSqDiff / commonCount : 0;
  const rmse = Math.sqrt(mse);

  let cosineSimilarity = 1.0;
  const normA = Math.sqrt(normASq);
  const normB = Math.sqrt(normBSq);
  if (normA > 0 && normB > 0) {
    cosineSimilarity = Math.min(1.0, Math.max(-1.0, dotProduct / (normA * normB)));
  }

  // PSNR calculation
  const maxVal = maxAbsValA > 0 ? maxAbsValA : 255;
  const psnr = mse > 0 ? 20 * Math.log10(maxVal / rmse) : 999.0;

  const diffWithin1Rate = mismatchCount > 0 ? (diffWithin1Count / mismatchCount) * 100 : 100;
  const diffWithin2Rate = mismatchCount > 0 ? (diffWithin2Count / mismatchCount) * 100 : 100;

  // Determine error severity classification
  let severity: ErrorSeverity = 'IDENTICAL';
  if (mismatchCount === 0) {
    severity = 'IDENTICAL';
  } else if (diffWithin2Count === mismatchCount || (diffWithin1Rate > 95 && mae <= 1.2)) {
    severity = 'QUANTIZATION_TOLERANCE';
  } else if (mismatchRate < 25 && cosineSimilarity > 0.98) {
    severity = 'LOCALIZED_PATTERN';
  } else {
    severity = 'SIGNIFICANT_DIFF';
  }

  // Format histograms with percentages
  const histogram: DiffHistogramBucket[] = absBuckets.map((b) => ({
    ...b,
    percentage: commonCount > 0 ? (b.count / commonCount) * 100 : 0,
  }));

  const signedHistogram: DiffHistogramBucket[] = signedBuckets.map((b) => ({
    ...b,
    percentage: commonCount > 0 ? (b.count / commonCount) * 100 : 0,
  }));

  const stats: ComparisonStatistics = {
    totalElements: Math.max(countA, countB),
    totalBytesA: tensorA.rawBytes.byteLength,
    totalBytesB: tensorB.rawBytes.byteLength,
    bytesCompared: Math.min(tensorA.rawBytes.byteLength, tensorB.rawBytes.byteLength),
    elementsCompared: commonCount,
    matchCount,
    mismatchCount,
    matchRate,
    mismatchRate,
    severity,
    maxDiff,
    minDiff,
    meanDiff,
    mae,
    rmse,
    cosineSimilarity,
    psnr,
    diffWithin1Count,
    diffWithin1Rate,
    diffWithin2Count,
    diffWithin2Rate,
    histogram,
    signedHistogram,
    periodicPatterns: [],
    blockPatterns: [],
  };

  return { stats, mismatches };
}
