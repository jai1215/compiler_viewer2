import {
  CheckCircle2,
  AlertTriangle,
  XCircle,
  Activity,
  Layers,
  Gauge,
  Info,
} from 'lucide-react';
import type { ComparisonStatistics, ComparisonResult, ErrorSeverity } from '../types';

interface SummaryDashboardProps {
  result: ComparisonResult;
}

export default function SummaryDashboard({ result }: SummaryDashboardProps) {
  const { stats, hasShapeWarning, shapeWarningMessage } = result;

  const getSeverityBadge = (severity: ErrorSeverity) => {
    switch (severity) {
      case 'IDENTICAL':
        return (
          <div className="tc-severity-badge tc-severity-badge--IDENTICAL">
            <CheckCircle2 size={16} />
            <span>100% IDENTICAL TENSORS (완전 동일)</span>
          </div>
        );
      case 'QUANTIZATION_TOLERANCE':
        return (
          <div className="tc-severity-badge tc-severity-badge--QUANTIZATION_TOLERANCE">
            <AlertTriangle size={16} />
            <span>QUANTIZATION TOLERANCE (±1, ±2 양자화 오차 수준)</span>
          </div>
        );
      case 'LOCALIZED_PATTERN':
        return (
          <div className="tc-severity-badge tc-severity-badge--LOCALIZED_PATTERN">
            <Layers size={16} />
            <span>LOCALIZED / STRUCTURAL ERROR (특정 영역/채널 국한 오차)</span>
          </div>
        );
      case 'SIGNIFICANT_DIFF':
        return (
          <div className="tc-severity-badge tc-severity-badge--SIGNIFICANT_DIFF">
            <XCircle size={16} />
            <span>SIGNIFICANT DIFFERENCE (전반적으로 큰 오차 발생)</span>
          </div>
        );
    }
  };

  const getVerdictExplanation = (stats: ComparisonStatistics) => {
    if (stats.severity === 'IDENTICAL') {
      return '두 바이너리 텐서의 모든 원소와 바이트가 100% 비트 단위까지 완벽하게 일치합니다.';
    }
    if (stats.severity === 'QUANTIZATION_TOLERANCE') {
      return `전체 불일치 항목의 ${stats.diffWithin2Rate.toFixed(1)}%가 ±1 또는 ±2 이내의 경미한 오차입니다. Rounding/양자화 과정에서 발생한 허용 가능한 오차일 가능성이 높습니다.`;
    }
    if (stats.severity === 'LOCALIZED_PATTERN') {
      return `코사인 유사도가 ${stats.cosineSimilarity.toFixed(4)}로 매우 높으나 특정 채널/스트라이드 영역에서 불일치가 발생하고 있습니다. 메모리 패딩이나 레이아웃 변환을 점검하세요.`;
    }
    return `두 텐서의 평균 절대 오차(MAE = ${stats.mae.toFixed(4)})와 불일치율(${stats.mismatchRate.toFixed(1)}%)이 큽니다. 데이터 파이프라인 또는 가중치/입력 불일치일 수 있습니다.`;
  };

  return (
    <div className="tc-card">
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '10px' }}>
        <div>
          <h3 className="tc-card__title">
            <Activity size={16} style={{ color: '#818cf8' }} />
            Comparison Executive Summary & Verification Verdict
          </h3>
          <p style={{ margin: '4px 0 0 0', fontSize: '12px', color: '#94a3b8' }}>
            {getVerdictExplanation(stats)}
          </p>
        </div>
        {getSeverityBadge(stats.severity)}
      </div>

      {hasShapeWarning && (
        <div
          style={{
            background: 'rgba(234, 179, 8, 0.1)',
            border: '1px solid rgba(234, 179, 8, 0.3)',
            borderRadius: '6px',
            padding: '8px 12px',
            fontSize: '12px',
            color: '#fde047',
            display: 'flex',
            alignItems: 'center',
            gap: '8px',
          }}
        >
          <Info size={16} />
          <span>{shapeWarningMessage}</span>
        </div>
      )}

      {/* KPI Cards Grid */}
      <div className="tc-kpi-grid">
        {/* Match Rate */}
        <div className={`tc-kpi-card ${stats.matchRate === 100 ? 'tc-kpi-card--highlight' : ''}`}>
          <span className="tc-kpi-card__label">Match Rate (일치율)</span>
          <span
            className="tc-kpi-card__value"
            style={{ color: stats.matchRate === 100 ? '#4ade80' : stats.matchRate > 90 ? '#facc15' : '#f87171' }}
          >
            {stats.matchRate.toFixed(2)}%
          </span>
          <span className="tc-kpi-card__sub">
            {stats.matchCount.toLocaleString()} / {stats.elementsCompared.toLocaleString()} elems
          </span>
        </div>

        {/* Mismatch Count */}
        <div className="tc-kpi-card">
          <span className="tc-kpi-card__label">Mismatches (불일치 수)</span>
          <span className="tc-kpi-card__value" style={{ color: stats.mismatchCount > 0 ? '#f87171' : '#94a3b8' }}>
            {stats.mismatchCount.toLocaleString()}
          </span>
          <span className="tc-kpi-card__sub">
            {stats.mismatchRate.toFixed(2)}% of total tensor
          </span>
        </div>

        {/* Quantization ±1 & ±2 Rate */}
        <div className="tc-kpi-card">
          <span className="tc-kpi-card__label">Quantization Error (±1, ±2)</span>
          <span className="tc-kpi-card__value" style={{ color: '#38bdf8' }}>
            {stats.diffWithin2Rate.toFixed(1)}%
          </span>
          <span className="tc-kpi-card__sub">
            ±1: {stats.diffWithin1Count.toLocaleString()} ({stats.diffWithin1Rate.toFixed(1)}%) | ±2: {stats.diffWithin2Count.toLocaleString()}
          </span>
        </div>

        {/* MAE (Mean Absolute Error) */}
        <div className="tc-kpi-card">
          <span className="tc-kpi-card__label">Mean Abs Error (MAE)</span>
          <span className="tc-kpi-card__value">{stats.mae.toFixed(4)}</span>
          <span className="tc-kpi-card__sub">
            Max Diff: {stats.maxDiff.toFixed(2)} / Min: {stats.minDiff.toFixed(2)}
          </span>
        </div>

        {/* RMSE */}
        <div className="tc-kpi-card">
          <span className="tc-kpi-card__label">RMSE</span>
          <span className="tc-kpi-card__value">{stats.rmse.toFixed(4)}</span>
          <span className="tc-kpi-card__sub">Root Mean Square Error</span>
        </div>

        {/* Cosine Similarity & PSNR */}
        <div className="tc-kpi-card">
          <span className="tc-kpi-card__label">Cosine Sim / PSNR</span>
          <span className="tc-kpi-card__value" style={{ color: '#a78bfa' }}>
            {stats.cosineSimilarity.toFixed(5)}
          </span>
          <span className="tc-kpi-card__sub">
            PSNR: {stats.psnr > 200 ? '∞' : `${stats.psnr.toFixed(1)} dB`}
          </span>
        </div>
      </div>

      {/* Pattern Alerts if any */}
      {stats.periodicPatterns.length > 0 && (
        <div
          style={{
            background: 'rgba(99, 102, 241, 0.1)',
            border: '1px solid rgba(99, 102, 241, 0.3)',
            borderRadius: '6px',
            padding: '8px 12px',
            fontSize: '12px',
            color: '#c7d2fe',
            display: 'flex',
            alignItems: 'center',
            gap: '8px',
          }}
        >
          <Gauge size={16} style={{ color: '#818cf8' }} />
          <div>
            <strong>Periodic Stride Pattern Detected:</strong>{' '}
            {stats.periodicPatterns.map((p) => p.description).join(' | ')}
          </div>
        </div>
      )}

      {stats.blockPatterns.length > 0 && (
        <div
          style={{
            background: 'rgba(56, 189, 248, 0.1)',
            border: '1px solid rgba(56, 189, 248, 0.3)',
            borderRadius: '6px',
            padding: '8px 12px',
            fontSize: '12px',
            color: '#bae6fd',
            display: 'flex',
            alignItems: 'center',
            gap: '8px',
          }}
        >
          <Layers size={16} style={{ color: '#38bdf8' }} />
          <div>
            <strong>Structural Anomaly Detected:</strong>{' '}
            {stats.blockPatterns.join(' ')}
          </div>
        </div>
      )}
    </div>
  );
}
