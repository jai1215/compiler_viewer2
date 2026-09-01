import { useState, useEffect } from 'react';
import {
  FileDiff,
  Binary,
  Layers,
  BarChart3,
  CheckCircle,
} from 'lucide-react';
import type {
  TensorDtype,
  Endianness,
  BinarySource,
  ComparisonResult,
} from '../types';
import { parseTensorBuffer } from '../utils/binaryParser';
import { computeComparisonStatistics } from '../utils/statistics';
import { detectPeriodicPatterns, computeDimensionProfiles } from '../utils/patternDetector';
import { generatePresetBuffers } from '../utils/sampleGenerator';

import InputSection from './InputSection';
import SummaryDashboard from './SummaryDashboard';
import HexDiffViewer from './HexDiffViewer';
import TensorSemanticViewer from './TensorSemanticViewer';
import PatternAnalysisView from './PatternAnalysisView';

import '../styles/comparator.css';

type ActiveTab = 'summary' | 'hex' | 'semantic' | 'pattern';

export default function TensorComparator() {
  const [sourceA, setSourceA] = useState<BinarySource>({
    type: 'preset',
    name: 'Preset A (Quantization Tolerance)',
    size: 0,
  });
  const [sourceB, setSourceB] = useState<BinarySource>({
    type: 'preset',
    name: 'Preset B (Quantization Tolerance)',
    size: 0,
  });

  const [shapeStr, setShapeStr] = useState('1, 32, 14, 14');
  const [dtype, setDtype] = useState<TensorDtype>('int8');
  const [endianness, setEndianness] = useState<Endianness>('little');
  const [activeTab, setActiveTab] = useState<ActiveTab>('summary');
  const [isComparing, setIsComparing] = useState(false);
  const [result, setResult] = useState<ComparisonResult | null>(null);

  // Initialize with Preset 2 (Quantization Tolerance) on initial load
  useEffect(() => {
    const { bufferA, bufferB, preset } = generatePresetBuffers('quant_noise_int8');
    const srcA: BinarySource = {
      type: 'preset',
      name: `Preset A (${preset.title})`,
      size: bufferA.byteLength,
      buffer: bufferA,
    };
    const srcB: BinarySource = {
      type: 'preset',
      name: `Preset B (${preset.title})`,
      size: bufferB.byteLength,
      buffer: bufferB,
    };
    setSourceA(srcA);
    setSourceB(srcB);
    setShapeStr(preset.shape.join(', '));
    setDtype(preset.dtype);
    setEndianness(preset.endianness);

    // Run initial comparison
    runComparison(srcA.buffer, srcB.buffer, preset.shape, preset.dtype, preset.endianness);
  }, []);

  const parseShape = (input: string): number[] => {
    const cleaned = input.replace(/[\[\]\s]/g, '');
    const parts = cleaned.split(',').map((p) => parseInt(p, 10)).filter((n) => !isNaN(n) && n > 0);
    return parts.length > 0 ? parts : [1];
  };

  const runComparison = (
    bufA?: ArrayBuffer,
    bufB?: ArrayBuffer,
    customShape?: number[],
    customDtype?: TensorDtype,
    customEndian?: Endianness
  ) => {
    const bA = bufA || sourceA.buffer;
    const bB = bufB || sourceB.buffer;
    if (!bA || !bB) return;

    setIsComparing(true);
    try {
      const shape = customShape || parseShape(shapeStr);
      const dt = customDtype || dtype;
      const endian = customEndian || endianness;

      // 1. Parse tensors
      const tensorA = parseTensorBuffer(bA, shape, dt, endian);
      const tensorB = parseTensorBuffer(bB, shape, dt, endian);

      // 2. Compute basic comparison statistics & mismatches
      const { stats, mismatches } = computeComparisonStatistics(tensorA, tensorB);

      // 3. Detect periodic patterns
      const periodicPatterns = detectPeriodicPatterns(mismatches, stats.totalElements);
      stats.periodicPatterns = periodicPatterns;

      // 4. Compute dimension profiles (channel-wise, spatial)
      const { channelProfile, spatialProfile, blockPatterns } = computeDimensionProfiles(
        tensorA,
        tensorB
      );
      stats.channelProfile = channelProfile;
      stats.spatialProfile = spatialProfile;
      stats.blockPatterns = blockPatterns;

      // Check shape consistency warning
      const expectedBytes = Math.ceil(shape.reduce((a, b) => a * b, 1) * (dt === 'int4' || dt === 'uint4' ? 0.5 : dt === 'int16' || dt === 'uint16' || dt === 'float16' || dt === 'bfloat16' ? 2 : dt === 'int32' || dt === 'uint32' || dt === 'float32' ? 4 : 1));
      let hasShapeWarning = false;
      let shapeWarningMessage = '';

      if (bA.byteLength !== expectedBytes || bB.byteLength !== expectedBytes) {
        hasShapeWarning = true;
        shapeWarningMessage = `Input shape [${shape.join(', ')}] expects ${expectedBytes.toLocaleString()} bytes for ${dt}, but Binary A has ${bA.byteLength.toLocaleString()} bytes and Binary B has ${bB.byteLength.toLocaleString()} bytes. Comparison truncated to valid range.`;
      }

      setResult({
        stats,
        tensorA,
        tensorB,
        mismatches,
        hasShapeWarning,
        shapeWarningMessage,
      });
    } catch (err: any) {
      alert(`Comparison error: ${err.message}`);
    } finally {
      setIsComparing(false);
    }
  };

  const handleManualCompare = () => {
    runComparison();
  };

  return (
    <div className="tc-root">
      {/* Top Header */}
      <div className="tc-header">
        <div className="tc-header__title-group">
          <div className="tc-header__icon">
            <FileDiff size={22} />
          </div>
          <div>
            <h1 className="tc-header__title">Tensor Binary Comparator</h1>
            <p className="tc-header__subtitle">
              Deep binary-level & coordinate-semantic tensor verification with pattern & quantization diagnostics
            </p>
          </div>
        </div>

        <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
          <span className="tc-header__badge">
            <CheckCircle size={12} /> Standalone Modular Component
          </span>
        </div>
      </div>

      {/* Input & Config Section */}
      <InputSection
        sourceA={sourceA}
        sourceB={sourceB}
        shapeStr={shapeStr}
        dtype={dtype}
        endianness={endianness}
        isLoading={isComparing}
        onSourceAChange={setSourceA}
        onSourceBChange={setSourceB}
        onShapeChange={setShapeStr}
        onDtypeChange={setDtype}
        onEndiannessChange={setEndianness}
        onCompare={handleManualCompare}
      />

      {/* Comparison Results */}
      {result && (
        <>
          {/* Executive Summary (Always Visible) */}
          <SummaryDashboard result={result} />

          {/* Navigation Tabs for Deep Inspection */}
          <div className="tc-tabs">
            <button
              className={`tc-tab-btn ${activeTab === 'summary' ? 'tc-tab-btn--active' : ''}`}
              onClick={() => setActiveTab('summary')}
            >
              <BarChart3 size={15} /> Error Distribution & Breakdown
            </button>
            <button
              className={`tc-tab-btn ${activeTab === 'hex' ? 'tc-tab-btn--active' : ''}`}
              onClick={() => setActiveTab('hex')}
            >
              <Binary size={15} /> Binary Address View (Hex Diff)
            </button>
            <button
              className={`tc-tab-btn ${activeTab === 'semantic' ? 'tc-tab-btn--active' : ''}`}
              onClick={() => setActiveTab('semantic')}
            >
              <Layers size={15} /> Tensor Semantic View (N-D Heatmap)
            </button>
            <button
              className={`tc-tab-btn ${activeTab === 'pattern' ? 'tc-tab-btn--active' : ''}`}
              onClick={() => setActiveTab('pattern')}
            >
              <FileDiff size={15} /> Pattern & Stride Analysis
            </button>
          </div>

          {/* Tab Content */}
          {activeTab === 'summary' && (
            <PatternAnalysisView stats={result.stats} tensorA={result.tensorA} />
          )}

          {activeTab === 'hex' && (
            <HexDiffViewer
              tensorA={result.tensorA}
              tensorB={result.tensorB}
              mismatches={result.mismatches}
            />
          )}

          {activeTab === 'semantic' && (
            <TensorSemanticViewer
              tensorA={result.tensorA}
              tensorB={result.tensorB}
            />
          )}

          {activeTab === 'pattern' && (
            <PatternAnalysisView stats={result.stats} tensorA={result.tensorA} />
          )}
        </>
      )}
    </div>
  );
}
