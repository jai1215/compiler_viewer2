import { useState, useMemo } from 'react';
import {
  ChevronLeft,
  ChevronRight,
  ChevronsLeft,
  ChevronsRight,
  Search,
  ArrowDown,
  ArrowUp,
  Binary,
  Layers,
  Info,
} from 'lucide-react';
import type { ParsedTensor, MismatchLocation } from '../types';
import { flatIndexToCoords, getBytesPerElement } from '../utils/binaryParser';

interface HexDiffViewerProps {
  tensorA: ParsedTensor;
  tensorB: ParsedTensor;
  mismatches: MismatchLocation[];
}

const BYTES_PER_ROW = 16;
const ROWS_PER_PAGE = 32; // 512 bytes per page

export default function HexDiffViewer({ tensorA, tensorB, mismatches }: HexDiffViewerProps) {
  const [page, setPage] = useState(0);
  const [onlyDiffs, setOnlyDiffs] = useState(false);
  const [jumpOffsetHex, setJumpOffsetHex] = useState('');
  const [currentDiffIndex, setCurrentDiffIndex] = useState(0);
  const [inspectedByteOffset, setInspectedByteOffset] = useState<number | null>(null);

  const bytesA = tensorA.rawBytes;
  const bytesB = tensorB.rawBytes;
  const totalBytes = Math.max(bytesA.byteLength, bytesB.byteLength);
  const totalRows = Math.ceil(totalBytes / BYTES_PER_ROW);

  const bytesPerElem = getBytesPerElement(tensorA.dtype);
  const shape = tensorA.shape;
  const strides = tensorA.strides;
  const dataA = tensorA.data;
  const dataB = tensorB.data;

  // Pre-calculate which rows have diffs
  const diffRowIndices = useMemo(() => {
    const rowSet = new Set<number>();
    const commonBytes = Math.min(bytesA.byteLength, bytesB.byteLength);
    for (let i = 0; i < commonBytes; i++) {
      if (bytesA[i] !== bytesB[i]) {
        rowSet.add(Math.floor(i / BYTES_PER_ROW));
      }
    }
    // If lengths differ, remaining rows are also diffs
    const maxCommonRow = Math.floor(commonBytes / BYTES_PER_ROW);
    for (let r = maxCommonRow; r < totalRows; r++) {
      rowSet.add(r);
    }
    return Array.from(rowSet).sort((a, b) => a - b);
  }, [bytesA, bytesB, totalRows]);

  const displayedRows = useMemo(() => {
    if (onlyDiffs) {
      return diffRowIndices;
    }
    return Array.from({ length: totalRows }, (_, i) => i);
  }, [onlyDiffs, diffRowIndices, totalRows]);

  const maxPages = Math.ceil(displayedRows.length / ROWS_PER_PAGE) || 1;
  const clampedPage = Math.min(page, maxPages - 1);

  const pageRowIndices = useMemo(() => {
    const start = clampedPage * ROWS_PER_PAGE;
    return displayedRows.slice(start, start + ROWS_PER_PAGE);
  }, [displayedRows, clampedPage]);

  // Jump to next mismatch
  const handleNextDiff = () => {
    if (mismatches.length === 0) return;
    const nextIdx = (currentDiffIndex + 1) % mismatches.length;
    setCurrentDiffIndex(nextIdx);
    const targetByte = mismatches[nextIdx].byteOffset;
    setInspectedByteOffset(targetByte);
    const targetRow = Math.floor(targetByte / BYTES_PER_ROW);

    if (onlyDiffs) {
      const targetPageRow = diffRowIndices.indexOf(targetRow);
      if (targetPageRow >= 0) {
        setPage(Math.floor(targetPageRow / ROWS_PER_PAGE));
      }
    } else {
      setPage(Math.floor(targetRow / ROWS_PER_PAGE));
    }
  };

  // Jump to prev mismatch
  const handlePrevDiff = () => {
    if (mismatches.length === 0) return;
    const prevIdx = (currentDiffIndex - 1 + mismatches.length) % mismatches.length;
    setCurrentDiffIndex(prevIdx);
    const targetByte = mismatches[prevIdx].byteOffset;
    setInspectedByteOffset(targetByte);
    const targetRow = Math.floor(targetByte / BYTES_PER_ROW);

    if (onlyDiffs) {
      const targetPageRow = diffRowIndices.indexOf(targetRow);
      if (targetPageRow >= 0) {
        setPage(Math.floor(targetPageRow / ROWS_PER_PAGE));
      }
    } else {
      setPage(Math.floor(targetRow / ROWS_PER_PAGE));
    }
  };

  // Jump to specific Hex offset
  const handleJumpOffset = () => {
    const cleanHex = jumpOffsetHex.trim().replace(/^0x/i, '');
    const offset = parseInt(cleanHex, 16);
    if (!isNaN(offset) && offset >= 0 && offset < totalBytes) {
      setInspectedByteOffset(offset);
      const targetRow = Math.floor(offset / BYTES_PER_ROW);
      if (onlyDiffs) {
        const found = diffRowIndices.findIndex((r) => r >= targetRow);
        if (found >= 0) setPage(Math.floor(found / ROWS_PER_PAGE));
      } else {
        setPage(Math.floor(targetRow / ROWS_PER_PAGE));
      }
    } else {
      alert(`Invalid hex offset. Enter a value between 0x0 and 0x${totalBytes.toString(16).toUpperCase()}`);
    }
  };

  const formatHex = (val: number, pad = 2) => {
    return val.toString(16).toUpperCase().padStart(pad, '0');
  };

  // Helper to get element index & coords from byte offset
  const getTensorPositionFromByte = (byteOffset: number) => {
    let flatIdx = 0;
    if (bytesPerElem >= 1) {
      flatIdx = Math.floor(byteOffset / bytesPerElem);
    } else {
      // 4-bit (2 elements per byte)
      flatIdx = byteOffset * 2;
    }
    const coords = flatIndexToCoords(flatIdx, strides, shape);
    const valA = dataA[flatIdx];
    const valB = dataB[flatIdx];
    const diff = valA !== undefined && valB !== undefined ? valB - valA : undefined;
    return { flatIdx, coords, valA, valB, diff };
  };

  // Compute tensor position for inspected byte
  const inspectedInfo = useMemo(() => {
    if (inspectedByteOffset === null) return null;
    return {
      byteOffset: inspectedByteOffset,
      ...getTensorPositionFromByte(inspectedByteOffset),
    };
  }, [inspectedByteOffset, bytesPerElem, strides, shape, dataA, dataB]);

  return (
    <div className="tc-card">
      <div className="tc-hex-toolbar">
        <div style={{ display: 'flex', alignItems: 'center', gap: '8px', flexWrap: 'wrap' }}>
          <Binary size={16} style={{ color: '#818cf8' }} />
          <strong style={{ fontSize: '13px' }}>Binary Hex Diff & Tensor Coordinate Mapping</strong>
          <span style={{ fontSize: '11px', color: '#94a3b8' }}>
            Total: {totalBytes.toLocaleString()} bytes | Shape: [{shape.join(', ')}] ({tensorA.dtype})
          </span>

          <label
            style={{
              display: 'inline-flex',
              alignItems: 'center',
              gap: '4px',
              fontSize: '11px',
              cursor: 'pointer',
              marginLeft: '12px',
              background: onlyDiffs ? 'rgba(99, 102, 241, 0.2)' : 'rgba(255, 255, 255, 0.05)',
              padding: '3px 8px',
              borderRadius: '4px',
              border: '1px solid #334155',
            }}
          >
            <input
              type="checkbox"
              checked={onlyDiffs}
              onChange={(e) => {
                setOnlyDiffs(e.target.checked);
                setPage(0);
              }}
            />
            Show Mismatch Rows Only ({diffRowIndices.length.toLocaleString()})
          </label>
        </div>

        {/* Diff Navigation & Jump Offset */}
        <div style={{ display: 'flex', alignItems: 'center', gap: '8px', flexWrap: 'wrap' }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: '4px' }}>
            <button
              className="tc-btn tc-btn--sm"
              onClick={handlePrevDiff}
              disabled={mismatches.length === 0}
              title="Previous Mismatch (Shift+P)"
            >
              <ArrowUp size={12} /> Prev Diff
            </button>
            <span style={{ fontSize: '11px', color: '#94a3b8', minWidth: '70px', textAlign: 'center' }}>
              {mismatches.length > 0 ? `${currentDiffIndex + 1} / ${mismatches.length}` : '0 diffs'}
            </span>
            <button
              className="tc-btn tc-btn--sm"
              onClick={handleNextDiff}
              disabled={mismatches.length === 0}
              title="Next Mismatch (Shift+N)"
            >
              Next Diff <ArrowDown size={12} />
            </button>
          </div>

          <div style={{ display: 'flex', alignItems: 'center', gap: '4px', marginLeft: '6px' }}>
            <input
              type="text"
              className="tc-input"
              placeholder="Offset (e.g. 0x01A0)"
              value={jumpOffsetHex}
              onChange={(e) => setJumpOffsetHex(e.target.value)}
              onKeyDown={(e) => e.key === 'Enter' && handleJumpOffset()}
              style={{ width: '120px', padding: '3px 6px' }}
            />
            <button className="tc-btn tc-btn--sm" onClick={handleJumpOffset}>
              <Search size={12} /> Jump
            </button>
          </div>
        </div>
      </div>

      {/* Live Tensor Position Inspection Banner */}
      <div
        style={{
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-between',
          flexWrap: 'wrap',
          background: 'rgba(15, 23, 42, 0.85)',
          border: '1px solid #334155',
          borderRadius: '6px',
          padding: '8px 14px',
          fontSize: '12px',
          gap: '12px',
        }}
      >
        <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
          <Layers size={15} style={{ color: '#818cf8' }} />
          <span style={{ fontWeight: 600, color: '#e2e8f0' }}>Hovered / Inspected Byte Tensor Position:</span>
        </div>

        {inspectedInfo ? (
          <div style={{ display: 'flex', alignItems: 'center', gap: '16px', flexWrap: 'wrap', fontFamily: 'monospace' }}>
            <span>
              Offset: <strong style={{ color: '#38bdf8' }}>0x{formatHex(inspectedInfo.byteOffset, 6)}</strong>
            </span>
            <span>
              Flat Index: <strong style={{ color: '#f8fafc' }}>#{inspectedInfo.flatIdx.toLocaleString()}</strong>
            </span>
            <span>
              Tensor Coords (N, C, H, W):{' '}
              <strong style={{ color: '#a78bfa', background: 'rgba(167, 139, 250, 0.15)', padding: '2px 6px', borderRadius: '4px' }}>
                ({inspectedInfo.coords.join(', ')})
              </strong>
            </span>
            <span>
              Val A: <span style={{ color: '#38bdf8' }}>{inspectedInfo.valA ?? '--'}</span> | Val B:{' '}
              <span style={{ color: '#f472b6' }}>{inspectedInfo.valB ?? '--'}</span>
            </span>
            {inspectedInfo.diff !== undefined && (
              <span
                style={{
                  fontWeight: 700,
                  color: inspectedInfo.diff === 0 ? '#4ade80' : Math.abs(inspectedInfo.diff) <= 2 ? '#facc15' : '#f87171',
                }}
              >
                Diff: {inspectedInfo.diff > 0 ? `+${inspectedInfo.diff}` : inspectedInfo.diff}{' '}
                {inspectedInfo.diff === 0 ? '(Match)' : Math.abs(inspectedInfo.diff) <= 2 ? '(Quantization Noise)' : '(Mismatch)'}
              </span>
            )}
          </div>
        ) : (
          <span style={{ color: '#64748b', fontSize: '11px', display: 'flex', alignItems: 'center', gap: '4px' }}>
            <Info size={12} /> Hover over any byte in the table below to see its exact (N,C,H,W) Tensor Position & Decoded Values.
          </span>
        )}
      </div>

      {/* Hex Table */}
      <div className="tc-hex-table-wrapper">
        <table className="tc-hex-table">
          <thead>
            <tr>
              <th style={{ width: '100px' }}>Offset (Hex)</th>
              <th style={{ width: '190px' }}>
                <div style={{ display: 'flex', alignItems: 'center', gap: '4px' }}>
                  <Layers size={13} style={{ color: '#a78bfa' }} />
                  <span>Tensor Position (Coords)</span>
                </div>
              </th>
              <th>Tensor A (Ref) Bytes</th>
              <th>Tensor B (Target) Bytes</th>
              <th style={{ width: '110px' }}>Diff Status</th>
            </tr>
          </thead>
          <tbody>
            {pageRowIndices.map((rowIndex) => {
              const startByte = rowIndex * BYTES_PER_ROW;
              const endByte = Math.min(startByte + BYTES_PER_ROW - 1, totalBytes - 1);
              const rowBytesA = bytesA.subarray(startByte, startByte + BYTES_PER_ROW);
              const rowBytesB = bytesB.subarray(startByte, startByte + BYTES_PER_ROW);

              // Calculate start coordinate for this row
              const startPos = getTensorPositionFromByte(startByte);
              const endPos = getTensorPositionFromByte(endByte);

              let rowHasDiff = false;
              let diffCountInRow = 0;

              for (let i = 0; i < BYTES_PER_ROW; i++) {
                const bA = rowBytesA[i];
                const bB = rowBytesB[i];
                if (bA !== bB || (bA === undefined && bB !== undefined) || (bA !== undefined && bB === undefined)) {
                  rowHasDiff = true;
                  diffCountInRow++;
                }
              }

              return (
                <tr key={rowIndex} className={rowHasDiff ? 'tc-hex-row--diff' : ''}>
                  {/* Address */}
                  <td className="tc-hex-offset">0x{formatHex(startByte, 8)}</td>

                  {/* Tensor Coordinate Range */}
                  <td
                    style={{
                      fontSize: '11px',
                      color: '#a78bfa',
                      fontFamily: 'monospace',
                      whiteSpace: 'nowrap',
                      background: 'rgba(99, 102, 241, 0.04)',
                      borderRight: '1px solid rgba(255, 255, 255, 0.05)',
                    }}
                    title={`Start: (${startPos.coords.join(', ')}) [Idx #${startPos.flatIdx}]\nEnd: (${endPos.coords.join(', ')}) [Idx #${endPos.flatIdx}]`}
                  >
                    ({startPos.coords.join(',')}) ~ ({endPos.coords.join(',')})
                  </td>

                  {/* Tensor A Bytes */}
                  <td>
                    {Array.from({ length: BYTES_PER_ROW }).map((_, col) => {
                      const byteOffset = startByte + col;
                      const byteVal = rowBytesA[col];
                      if (byteVal === undefined) return <span key={col} className="tc-hex-byte tc-hex-byte--same">--</span>;
                      const byteB = rowBytesB[col];
                      const isDiff = byteVal !== byteB;
                      const isMinor = isDiff && byteB !== undefined && Math.abs(byteVal - byteB) <= 2;
                      const isInspected = inspectedByteOffset === byteOffset;
                      const cls = isDiff ? (isMinor ? 'tc-hex-byte--minor' : 'tc-hex-byte--diff') : 'tc-hex-byte--same';
                      return (
                        <span
                          key={col}
                          className={`tc-hex-byte ${cls}`}
                          style={{
                            outline: isInspected ? '2px solid #38bdf8' : 'none',
                            cursor: 'pointer',
                          }}
                          onMouseEnter={() => setInspectedByteOffset(byteOffset)}
                          onClick={() => setInspectedByteOffset(byteOffset)}
                        >
                          {formatHex(byteVal)}
                        </span>
                      );
                    })}
                  </td>

                  {/* Tensor B Bytes */}
                  <td>
                    {Array.from({ length: BYTES_PER_ROW }).map((_, col) => {
                      const byteOffset = startByte + col;
                      const byteVal = rowBytesB[col];
                      if (byteVal === undefined) return <span key={col} className="tc-hex-byte tc-hex-byte--same">--</span>;
                      const byteA = rowBytesA[col];
                      const isDiff = byteVal !== byteA;
                      const isMinor = isDiff && byteA !== undefined && Math.abs(byteVal - byteA) <= 2;
                      const isInspected = inspectedByteOffset === byteOffset;
                      const cls = isDiff ? (isMinor ? 'tc-hex-byte--minor' : 'tc-hex-byte--diff') : 'tc-hex-byte--same';
                      return (
                        <span
                          key={col}
                          className={`tc-hex-byte ${cls}`}
                          style={{
                            outline: isInspected ? '2px solid #f472b6' : 'none',
                            cursor: 'pointer',
                          }}
                          onMouseEnter={() => setInspectedByteOffset(byteOffset)}
                          onClick={() => setInspectedByteOffset(byteOffset)}
                        >
                          {formatHex(byteVal)}
                        </span>
                      );
                    })}
                  </td>

                  {/* Diff Status */}
                  <td>
                    {rowHasDiff ? (
                      <span style={{ color: '#f87171', fontWeight: 600, fontSize: '11px' }}>
                        {diffCountInRow} byte diffs
                      </span>
                    ) : (
                      <span style={{ color: '#4ade80', fontSize: '11px' }}>Match</span>
                    )}
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>

      {/* Pagination Footer */}
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', fontSize: '12px', color: '#94a3b8' }}>
        <span>
          Showing rows {pageRowIndices.length > 0 ? pageRowIndices[0] + 1 : 0} ~{' '}
          {pageRowIndices.length > 0 ? pageRowIndices[pageRowIndices.length - 1] + 1 : 0} of {displayedRows.length.toLocaleString()}
        </span>

        <div style={{ display: 'flex', alignItems: 'center', gap: '4px' }}>
          <button className="tc-btn tc-btn--sm" onClick={() => setPage(0)} disabled={clampedPage === 0}>
            <ChevronsLeft size={14} />
          </button>
          <button className="tc-btn tc-btn--sm" onClick={() => setPage((p) => Math.max(0, p - 1))} disabled={clampedPage === 0}>
            <ChevronLeft size={14} />
          </button>
          <span style={{ padding: '0 8px' }}>
            Page {clampedPage + 1} / {maxPages}
          </span>
          <button className="tc-btn tc-btn--sm" onClick={() => setPage((p) => Math.min(maxPages - 1, p + 1))} disabled={clampedPage >= maxPages - 1}>
            <ChevronRight size={14} />
          </button>
          <button className="tc-btn tc-btn--sm" onClick={() => setPage(maxPages - 1)} disabled={clampedPage >= maxPages - 1}>
            <ChevronsRight size={14} />
          </button>
        </div>
      </div>
    </div>
  );
}
