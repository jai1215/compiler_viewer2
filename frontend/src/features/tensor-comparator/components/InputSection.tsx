import { useState, useRef } from 'react';
import { Upload, FileCode, CheckCircle, Play, Sparkles } from 'lucide-react';
import type { TensorDtype, Endianness, BinarySource } from '../types';
import { PRESET_SAMPLES, generatePresetBuffers } from '../utils/sampleGenerator';

interface InputSectionProps {
  sourceA: BinarySource;
  sourceB: BinarySource;
  shapeStr: string;
  dtype: TensorDtype;
  endianness: Endianness;
  isLoading: boolean;
  onSourceAChange: (src: BinarySource) => void;
  onSourceBChange: (src: BinarySource) => void;
  onShapeChange: (shape: string) => void;
  onDtypeChange: (dtype: TensorDtype) => void;
  onEndiannessChange: (endian: Endianness) => void;
  onCompare: () => void;
}

export default function InputSection({
  sourceA,
  sourceB,
  shapeStr,
  dtype,
  endianness,
  isLoading,
  onSourceAChange,
  onSourceBChange,
  onShapeChange,
  onDtypeChange,
  onEndiannessChange,
  onCompare,
}: InputSectionProps) {
  const [pathA, setPathA] = useState('');
  const [pathB, setPathB] = useState('');
  const [loadingServerA, setLoadingServerA] = useState(false);
  const [loadingServerB, setLoadingServerB] = useState(false);

  const fileRefA = useRef<HTMLInputElement>(null);
  const fileRefB = useRef<HTMLInputElement>(null);

  // Handle local file drop or selection
  const handleFile = (file: File, isA: boolean) => {
    const reader = new FileReader();
    reader.onload = (e) => {
      const buffer = e.target?.result as ArrayBuffer;
      const src: BinarySource = {
        type: 'file',
        name: file.name,
        size: file.size,
        buffer,
      };
      if (isA) onSourceAChange(src);
      else onSourceBChange(src);
    };
    reader.readAsArrayBuffer(file);
  };

  // Load from backend server path
  const loadFromServer = async (path: string, isA: boolean) => {
    if (!path.trim()) return;
    if (isA) setLoadingServerA(true);
    else setLoadingServerB(true);

    try {
      const resp = await fetch('/api/comparator/read-binary', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ file_path: path.trim() }),
      });
      const data = await resp.json();
      if (!resp.ok) {
        throw new Error(data.detail || 'Failed to read server binary');
      }

      // Convert base64 to ArrayBuffer
      const binaryString = window.atob(data.data_base64);
      const len = binaryString.length;
      const bytes = new Uint8Array(len);
      for (let i = 0; i < len; i++) {
        bytes[i] = binaryString.charCodeAt(i);
      }

      const src: BinarySource = {
        type: 'path',
        name: data.file_name,
        size: data.file_size,
        path: path.trim(),
        buffer: bytes.buffer,
      };

      if (isA) onSourceAChange(src);
      else onSourceBChange(src);
    } catch (err: any) {
      alert(`Error loading file: ${err.message}`);
    } finally {
      if (isA) setLoadingServerA(false);
      else setLoadingServerB(false);
    }
  };

  // Load validation preset
  const handlePresetSelect = (presetId: string) => {
    const { bufferA, bufferB, preset } = generatePresetBuffers(presetId);
    onSourceAChange({
      type: 'preset',
      name: `Preset A (${preset.title})`,
      size: bufferA.byteLength,
      buffer: bufferA,
    });
    onSourceBChange({
      type: 'preset',
      name: `Preset B (${preset.title})`,
      size: bufferB.byteLength,
      buffer: bufferB,
    });
    onShapeChange(preset.shape.join(', '));
    onDtypeChange(preset.dtype);
    onEndiannessChange(preset.endianness);
  };

  return (
    <div className="tc-card">
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '8px' }}>
        <h3 className="tc-card__title">
          <FileCode size={16} className="tc-icon-primary" />
          Binary Tensor Input & Configuration
        </h3>
        <div style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
          <Sparkles size={14} style={{ color: '#818cf8' }} />
          <span style={{ fontSize: '11px', color: '#94a3b8', fontWeight: 600 }}>Validation Presets:</span>
          <div className="tc-preset-bar">
            {PRESET_SAMPLES.map((p) => (
              <button
                key={p.id}
                className="tc-preset-btn"
                onClick={() => handlePresetSelect(p.id)}
                title={`${p.description}\nExpected: ${p.expectedOutcome}`}
              >
                {p.title}
              </button>
            ))}
          </div>
        </div>
      </div>

      {/* Binary A and Binary B input columns */}
      <div className="tc-input-grid">
        {/* Binary A */}
        <div className={`tc-file-box ${sourceA.buffer ? 'tc-file-box--active' : ''}`}>
          <div className="tc-file-box__header">
            <span className="tc-file-box__label" style={{ color: '#38bdf8' }}>
              <CheckCircle size={14} /> Tensor Binary A (Reference / Golden)
            </span>
            {sourceA.buffer && (
              <span style={{ fontSize: '11px', color: '#4ade80', fontWeight: 600 }}>
                {(sourceA.size / 1024).toFixed(2)} KB Loaded
              </span>
            )}
          </div>

          <div
            className="tc-file-box__dropzone"
            onClick={() => fileRefA.current?.click()}
            onDragOver={(e) => e.preventDefault()}
            onDrop={(e) => {
              e.preventDefault();
              if (e.dataTransfer.files[0]) handleFile(e.dataTransfer.files[0], true);
            }}
          >
            <Upload size={18} style={{ color: '#94a3b8' }} />
            <span style={{ fontSize: '12px', fontWeight: 500 }}>
              {sourceA.name ? sourceA.name : 'Drag & drop binary file or click to browse'}
            </span>
            <input
              type="file"
              ref={fileRefA}
              style={{ display: 'none' }}
              onChange={(e) => e.target.files?.[0] && handleFile(e.target.files[0], true)}
            />
          </div>

          <div className="tc-file-box__input-row">
            <input
              type="text"
              className="tc-input"
              placeholder="Or server path (e.g. /workspace/tensor_a.bin)"
              value={pathA}
              onChange={(e) => setPathA(e.target.value)}
            />
            <button
              className="tc-btn tc-btn--sm"
              onClick={() => loadFromServer(pathA, true)}
              disabled={loadingServerA}
            >
              {loadingServerA ? 'Loading...' : 'Load'}
            </button>
          </div>
        </div>

        {/* Binary B */}
        <div className={`tc-file-box ${sourceB.buffer ? 'tc-file-box--active' : ''}`}>
          <div className="tc-file-box__header">
            <span className="tc-file-box__label" style={{ color: '#f472b6' }}>
              <CheckCircle size={14} /> Tensor Binary B (Target / Under Test)
            </span>
            {sourceB.buffer && (
              <span style={{ fontSize: '11px', color: '#4ade80', fontWeight: 600 }}>
                {(sourceB.size / 1024).toFixed(2)} KB Loaded
              </span>
            )}
          </div>

          <div
            className="tc-file-box__dropzone"
            onClick={() => fileRefB.current?.click()}
            onDragOver={(e) => e.preventDefault()}
            onDrop={(e) => {
              e.preventDefault();
              if (e.dataTransfer.files[0]) handleFile(e.dataTransfer.files[0], false);
            }}
          >
            <Upload size={18} style={{ color: '#94a3b8' }} />
            <span style={{ fontSize: '12px', fontWeight: 500 }}>
              {sourceB.name ? sourceB.name : 'Drag & drop binary file or click to browse'}
            </span>
            <input
              type="file"
              ref={fileRefB}
              style={{ display: 'none' }}
              onChange={(e) => e.target.files?.[0] && handleFile(e.target.files[0], false)}
            />
          </div>

          <div className="tc-file-box__input-row">
            <input
              type="text"
              className="tc-input"
              placeholder="Or server path (e.g. /workspace/tensor_b.bin)"
              value={pathB}
              onChange={(e) => setPathB(e.target.value)}
            />
            <button
              className="tc-btn tc-btn--sm"
              onClick={() => loadFromServer(pathB, false)}
              disabled={loadingServerB}
            >
              {loadingServerB ? 'Loading...' : 'Load'}
            </button>
          </div>
        </div>
      </div>

      {/* Configuration Controls (Shape, Dtype, Endianness) */}
      <div className="tc-config-row">
        <div className="tc-config-item" style={{ flex: '1 1 200px' }}>
          <label>Tensor Shape:</label>
          <input
            type="text"
            className="tc-input"
            value={shapeStr}
            onChange={(e) => onShapeChange(e.target.value)}
            placeholder="e.g. 1, 64, 56, 56 or [1, 64, 56, 56]"
          />
        </div>

        <div className="tc-config-item">
          <label>Dtype:</label>
          <select
            className="tc-select"
            value={dtype}
            onChange={(e) => onDtypeChange(e.target.value as TensorDtype)}
          >
            <option value="int8">int8 (8-bit signed)</option>
            <option value="uint8">uint8 (8-bit unsigned)</option>
            <option value="int4">int4 (4-bit nibble signed)</option>
            <option value="uint4">uint4 (4-bit nibble unsigned)</option>
            <option value="int16">int16 (16-bit signed)</option>
            <option value="uint16">uint16 (16-bit unsigned)</option>
            <option value="int32">int32 (32-bit signed)</option>
            <option value="uint32">uint32 (32-bit unsigned)</option>
            <option value="float32">float32 (32-bit IEEE 754)</option>
            <option value="float16">float16 (16-bit half precision)</option>
            <option value="bfloat16">bfloat16 (Brain Floating Point)</option>
          </select>
        </div>

        <div className="tc-config-item">
          <label>Endianness:</label>
          <select
            className="tc-select"
            value={endianness}
            onChange={(e) => onEndiannessChange(e.target.value as Endianness)}
          >
            <option value="little">Little Endian (Standard)</option>
            <option value="big">Big Endian</option>
          </select>
        </div>

        <button
          className="tc-btn tc-btn--primary"
          onClick={onCompare}
          disabled={isLoading || !sourceA.buffer || !sourceB.buffer}
          style={{ minWidth: '130px', marginLeft: 'auto' }}
        >
          <Play size={14} />
          {isLoading ? 'Comparing...' : 'Compare Tensors'}
        </button>
      </div>
    </div>
  );
}
