export type TensorDtype =
  | 'int8'
  | 'uint8'
  | 'int4'
  | 'uint4'
  | 'int16'
  | 'uint16'
  | 'int32'
  | 'uint32'
  | 'float32'
  | 'float16'
  | 'bfloat16';

export type Endianness = 'little' | 'big';

export interface BinarySource {
  type: 'file' | 'path' | 'preset';
  name: string;
  size: number;
  buffer?: ArrayBuffer;
  path?: string;
  error?: string;
  isLoading?: boolean;
}

export type ErrorSeverity =
  | 'IDENTICAL'
  | 'QUANTIZATION_TOLERANCE'
  | 'LOCALIZED_PATTERN'
  | 'SIGNIFICANT_DIFF';

export interface DiffHistogramBucket {
  label: string;
  min: number;
  max: number;
  count: number;
  percentage: number;
}

export interface DimensionErrorProfile {
  dimIndex: number;
  dimName: string;
  size: number;
  mismatchCount: number;
  mismatchRate: number;
  meanDiff: number;
  maxDiff: number;
}

export interface PeriodicPatternMatch {
  stride: number;
  confidence: number;
  description: string;
}

export interface ComparisonStatistics {
  totalElements: number;
  totalBytesA: number;
  totalBytesB: number;
  bytesCompared: number;
  elementsCompared: number;
  matchCount: number;
  mismatchCount: number;
  matchRate: number; // 0 ~ 100%
  mismatchRate: number; // 0 ~ 100%

  // Error magnitudes
  severity: ErrorSeverity;
  maxDiff: number;
  minDiff: number;
  meanDiff: number; // Mean Signed Diff
  mae: number; // Mean Absolute Error
  rmse: number; // Root Mean Square Error
  cosineSimilarity: number;
  psnr: number; // Peak Signal-to-Noise Ratio (dB)

  // Quantization specific metrics
  diffWithin1Count: number;
  diffWithin1Rate: number; // % of mismatches that are ±1
  diffWithin2Count: number;
  diffWithin2Rate: number; // % of mismatches that are ±2

  // Histograms
  histogram: DiffHistogramBucket[];
  signedHistogram: DiffHistogramBucket[];

  // Dimension-wise analysis
  channelProfile?: DimensionErrorProfile[];
  spatialProfile?: {
    heightMismatches: number[];
    widthMismatches: number[];
  };

  // Pattern detection
  periodicPatterns: PeriodicPatternMatch[];
  blockPatterns: string[];
}

export interface ParsedTensor {
  shape: number[];
  strides: number[];
  dtype: TensorDtype;
  endianness: Endianness;
  data: Float64Array | Int32Array | Float32Array | Int8Array | Uint8Array;
  rawBytes: Uint8Array;
  elementCount: number;
}

export interface MismatchLocation {
  flatIndex: number;
  byteOffset: number;
  coords: number[];
  valA: number;
  valB: number;
  diff: number;
  absDiff: number;
}

export interface ComparisonResult {
  stats: ComparisonStatistics;
  tensorA: ParsedTensor;
  tensorB: ParsedTensor;
  mismatches: MismatchLocation[];
  hasShapeWarning: boolean;
  shapeWarningMessage?: string;
}
