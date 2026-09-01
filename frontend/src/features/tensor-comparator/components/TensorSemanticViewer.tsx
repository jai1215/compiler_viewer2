import React, { useState, useEffect, useRef, useMemo } from 'react';
import { Layers, ZoomIn, ZoomOut, Info } from 'lucide-react';
import type { ParsedTensor } from '../types';
import { coordsToFlatIndex, flatIndexToByteOffset } from '../utils/binaryParser';

interface TensorSemanticViewerProps {
  tensorA: ParsedTensor;
  tensorB: ParsedTensor;
}

type HeatmapMode = 'abs_diff' | 'error_mask' | 'val_a' | 'val_b';

export default function TensorSemanticViewer({ tensorA, tensorB }: TensorSemanticViewerProps) {
  const shape = tensorA.shape;
  const rank = shape.length;
  const strides = tensorA.strides;
  const dataA = tensorA.data;
  const dataB = tensorB.data;

  // Slicing state for dimensions other than the last 2 (which form the 2D grid: H x W)
  // For 4D [N, C, H, W], sliceDimIndices will hold [n_val, c_val]
  const [sliceCoords, setSliceCoords] = useState<number[]>(() => {
    return shape.slice(0, Math.max(0, rank - 2)).map(() => 0);
  });

  const [viewMode, setViewMode] = useState<HeatmapMode>('abs_diff');
  const [zoomScale, setZoomScale] = useState(12); // Pixel size in canvas
  const [hoverInfo, setHoverInfo] = useState<{
    coords: number[];
    flatIndex: number;
    byteOffset: number;
    valA: number;
    valB: number;
    diff: number;
    x: number;
    y: number;
  } | null>(null);

  const canvasRef = useRef<HTMLCanvasElement>(null);

  // Determine H and W
  const H = rank >= 2 ? shape[rank - 2] : 1;
  const W = rank >= 1 ? shape[rank - 1] : shape[0] || 1;

  // Reset slice coords if tensor shape changes
  useEffect(() => {
    setSliceCoords(shape.slice(0, Math.max(0, rank - 2)).map(() => 0));
  }, [shape, rank]);

  // Color helper functions
  const getColorForVal = (val: number, minVal: number, maxVal: number) => {
    const norm = maxVal > minVal ? (val - minVal) / (maxVal - minVal) : 0.5;
    // Cool to warm colormap (blue -> cyan -> yellow -> red)
    const r = Math.round(Math.min(255, Math.max(0, 255 * (norm * 2 - 0.5))));
    const g = Math.round(Math.min(255, Math.max(0, 255 * (1 - Math.abs(norm - 0.5) * 2))));
    const b = Math.round(Math.min(255, Math.max(0, 255 * (1.5 - norm * 2))));
    return `rgb(${r}, ${g}, ${b})`;
  };

  const getColorForDiff = (absDiff: number, maxDiff: number) => {
    if (absDiff === 0) return '#10b981'; // green match
    if (absDiff <= 1.0) return '#fbbf24'; // yellow minor ±1
    if (absDiff <= 2.0) return '#f97316'; // orange minor ±2
    const norm = maxDiff > 2 ? Math.min(1.0, (absDiff - 2) / (maxDiff - 2)) : 1.0;
    const r = 239;
    const g = Math.round(68 * (1 - norm));
    const b = Math.round(68 * (1 - norm));
    return `rgb(${r}, ${g}, ${b})`; // crimson to red
  };

  // Draw Heatmap Canvas
  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    canvas.width = W * zoomScale;
    canvas.height = H * zoomScale;

    // Find min and max for scaling in val_a / val_b modes
    let minVal = Infinity;
    let maxVal = -Infinity;
    let maxAbsDiff = 0;

    for (let h = 0; h < H; h++) {
      for (let w = 0; w < W; w++) {
        const fullCoords = [...sliceCoords, h, w];
        const flatIdx = coordsToFlatIndex(fullCoords, strides);
        const vA = dataA[flatIdx] ?? 0;
        const vB = dataB[flatIdx] ?? 0;
        const diff = Math.abs(vB - vA);

        if (vA < minVal) minVal = vA;
        if (vA > maxVal) maxVal = vA;
        if (vB < minVal) minVal = vB;
        if (vB > maxVal) maxVal = vB;
        if (diff > maxAbsDiff) maxAbsDiff = diff;
      }
    }

    // Render cells
    for (let h = 0; h < H; h++) {
      for (let w = 0; w < W; w++) {
        const fullCoords = [...sliceCoords, h, w];
        const flatIdx = coordsToFlatIndex(fullCoords, strides);
        const vA = dataA[flatIdx] ?? 0;
        const vB = dataB[flatIdx] ?? 0;
        const diff = Math.abs(vB - vA);

        let fillStyle = '#000000';
        if (viewMode === 'abs_diff') {
          fillStyle = getColorForDiff(diff, maxAbsDiff);
        } else if (viewMode === 'error_mask') {
          fillStyle = diff === 0 ? '#10b981' : diff <= 2 ? '#f59e0b' : '#ef4444';
        } else if (viewMode === 'val_a') {
          fillStyle = getColorForVal(vA, minVal, maxVal);
        } else if (viewMode === 'val_b') {
          fillStyle = getColorForVal(vB, minVal, maxVal);
        }

        ctx.fillStyle = fillStyle;
        ctx.fillRect(w * zoomScale, h * zoomScale, zoomScale, zoomScale);

        // Draw subtle grid border if zoom is sufficient
        if (zoomScale >= 10) {
          ctx.strokeStyle = 'rgba(0, 0, 0, 0.2)';
          ctx.lineWidth = 0.5;
          ctx.strokeRect(w * zoomScale, h * zoomScale, zoomScale, zoomScale);
        }
      }
    }
  }, [sliceCoords, viewMode, zoomScale, H, W, strides, dataA, dataB]);

  // Handle canvas mouse move for interactive tooltip
  const handleMouseMove = (e: React.MouseEvent<HTMLCanvasElement>) => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const rect = canvas.getBoundingClientRect();
    const clientX = e.clientX - rect.left;
    const clientY = e.clientY - rect.top;

    const w = Math.floor(clientX / zoomScale);
    const h = Math.floor(clientY / zoomScale);

    if (w >= 0 && w < W && h >= 0 && h < H) {
      const fullCoords = [...sliceCoords, h, w];
      const flatIdx = coordsToFlatIndex(fullCoords, strides);
      const valA = dataA[flatIdx] ?? 0;
      const valB = dataB[flatIdx] ?? 0;
      const byteOffset = flatIndexToByteOffset(flatIdx, tensorA.dtype);

      setHoverInfo({
        coords: fullCoords,
        flatIndex: flatIdx,
        byteOffset,
        valA,
        valB,
        diff: valB - valA,
        x: e.clientX,
        y: e.clientY,
      });
    } else {
      setHoverInfo(null);
    }
  };

  const handleMouseLeave = () => {
    setHoverInfo(null);
  };

  const dimNames = useMemo(() => {
    if (rank === 4) return ['Batch (N)', 'Channel (C)', 'Height (H)', 'Width (W)'];
    if (rank === 3) return ['Channel/Batch', 'Height (H)', 'Width (W)'];
    if (rank === 2) return ['Height (H)', 'Width (W)'];
    return ['Dim 0', 'Dim 1'];
  }, [rank]);

  return (
    <div className="tc-card">
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '8px' }}>
        <h3 className="tc-card__title">
          <Layers size={16} style={{ color: '#818cf8' }} />
          Tensor Semantic 2D Heatmap & Coordinate Inspector
        </h3>

        {/* View Mode Switcher */}
        <div style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
          <span style={{ fontSize: '11px', color: '#94a3b8' }}>Mode:</span>
          <div style={{ display: 'flex', gap: '2px', background: '#0b0f17', padding: '2px', borderRadius: '6px', border: '1px solid #1e293b' }}>
            <button
              className={`tc-btn tc-btn--sm ${viewMode === 'abs_diff' ? 'tc-btn--primary' : ''}`}
              onClick={() => setViewMode('abs_diff')}
            >
              Abs Diff Heatmap
            </button>
            <button
              className={`tc-btn tc-btn--sm ${viewMode === 'error_mask' ? 'tc-btn--primary' : ''}`}
              onClick={() => setViewMode('error_mask')}
            >
              Error Mask
            </button>
            <button
              className={`tc-btn tc-btn--sm ${viewMode === 'val_a' ? 'tc-btn--primary' : ''}`}
              onClick={() => setViewMode('val_a')}
            >
              Tensor A (Ref)
            </button>
            <button
              className={`tc-btn tc-btn--sm ${viewMode === 'val_b' ? 'tc-btn--primary' : ''}`}
              onClick={() => setViewMode('val_b')}
            >
              Tensor B (Target)
            </button>
          </div>

          {/* Zoom controls */}
          <div style={{ display: 'flex', alignItems: 'center', gap: '2px', marginLeft: '6px' }}>
            <button
              className="tc-btn tc-btn--sm"
              onClick={() => setZoomScale((z) => Math.max(3, z - 3))}
              title="Zoom Out"
            >
              <ZoomOut size={12} />
            </button>
            <span style={{ fontSize: '11px', color: '#94a3b8', minWidth: '35px', textAlign: 'center' }}>
              {zoomScale}px
            </span>
            <button
              className="tc-btn tc-btn--sm"
              onClick={() => setZoomScale((z) => Math.min(32, z + 3))}
              title="Zoom In"
            >
              <ZoomIn size={12} />
            </button>
          </div>
        </div>
      </div>

      <div className="tc-semantic-grid">
        {/* Left: Slice Dimension Controls */}
        <div className="tc-slice-controls">
          <strong style={{ fontSize: '12px', color: '#cbd5e1' }}>Tensor Dimension Slicing</strong>
          <span style={{ fontSize: '11px', color: '#64748b' }}>
            Shape: [{shape.join(', ')}] ({rank}D Tensor)
          </span>

          {sliceCoords.map((coordVal, dimIdx) => {
            const dimMax = shape[dimIdx] - 1;
            return (
              <div key={dimIdx} className="tc-slice-dim">
                <div className="tc-slice-dim__label">
                  <span>{dimNames[dimIdx] || `Dim ${dimIdx}`}:</span>
                  <span style={{ color: '#818cf8', fontFamily: 'monospace' }}>
                    {coordVal} / {dimMax}
                  </span>
                </div>
                <input
                  type="range"
                  min={0}
                  max={dimMax}
                  value={coordVal}
                  onChange={(e) => {
                    const next = [...sliceCoords];
                    next[dimIdx] = parseInt(e.target.value, 10);
                    setSliceCoords(next);
                  }}
                  style={{ width: '100%', cursor: 'pointer' }}
                />
              </div>
            );
          })}

          <div style={{ marginTop: 'auto', paddingTop: '10px', borderTop: '1px solid #1e293b', fontSize: '11px', color: '#94a3b8' }}>
            <div>Viewing Plane:</div>
            <div style={{ color: '#f1f5f9', fontWeight: 600, marginTop: '2px' }}>
              {dimNames[rank - 2] || 'H'} ({H}) × {dimNames[rank - 1] || 'W'} ({W})
            </div>
            <div style={{ marginTop: '6px', display: 'flex', alignItems: 'center', gap: '4px' }}>
              <Info size={12} /> Hover over cells to see exact (N,C,H,W) and Byte Offset.
            </div>
          </div>
        </div>

        {/* Right: Canvas Heatmap Card */}
        <div className="tc-heatmap-canvas-card">
          <canvas
            ref={canvasRef}
            className="tc-heatmap-canvas"
            onMouseMove={handleMouseMove}
            onMouseLeave={handleMouseLeave}
          />

          {/* Floating Hover Tooltip */}
          {hoverInfo && (
            <div
              className="tc-heatmap-tooltip"
              style={{
                top: '16px',
                right: '16px',
              }}
            >
              <div style={{ color: '#818cf8', fontWeight: 700, borderBottom: '1px solid #334155', paddingBottom: '3px' }}>
                Coordinate: ({hoverInfo.coords.join(', ')})
              </div>
              <div style={{ color: '#94a3b8' }}>
                Flat Index: <span style={{ color: '#f8fafc' }}>{hoverInfo.flatIndex.toLocaleString()}</span>
              </div>
              <div style={{ color: '#94a3b8' }}>
                Byte Offset:{' '}
                <span style={{ color: '#38bdf8' }}>0x{hoverInfo.byteOffset.toString(16).toUpperCase().padStart(6, '0')}</span>
              </div>
              <div style={{ display: 'flex', gap: '8px', marginTop: '3px' }}>
                <span style={{ color: '#38bdf8' }}>A: {hoverInfo.valA}</span>
                <span style={{ color: '#f472b6' }}>B: {hoverInfo.valB}</span>
              </div>
              <div style={{ fontWeight: 700, color: hoverInfo.diff === 0 ? '#4ade80' : Math.abs(hoverInfo.diff) <= 2 ? '#facc15' : '#f87171' }}>
                Diff: {hoverInfo.diff > 0 ? `+${hoverInfo.diff}` : hoverInfo.diff}{' '}
                {hoverInfo.diff === 0 ? '(Match)' : Math.abs(hoverInfo.diff) <= 2 ? '(Quantization Noise)' : '(Mismatch)'}
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
