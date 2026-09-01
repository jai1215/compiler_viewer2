import { BarChart3, TrendingUp, Grid, CheckCircle } from 'lucide-react';
import type { ComparisonStatistics, ParsedTensor } from '../types';

interface PatternAnalysisViewProps {
  stats: ComparisonStatistics;
  tensorA?: ParsedTensor;
}

export default function PatternAnalysisView({ stats }: PatternAnalysisViewProps) {
  const maxHistPct = Math.max(...stats.histogram.map((b) => b.percentage), 1);
  const maxChannelRate = stats.channelProfile ? Math.max(...stats.channelProfile.map((c) => c.mismatchRate), 1) : 100;

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '16px' }}>
      {/* Grid of 2 Cards: Histogram & Periodic Stride */}
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(360px, 1fr))', gap: '16px' }}>
        {/* Error Magnitude Histogram */}
        <div className="tc-card">
          <h3 className="tc-card__title">
            <BarChart3 size={16} style={{ color: '#818cf8' }} />
            Error Magnitude Distribution (오차 크기 히스토그램)
          </h3>
          <p style={{ margin: '0', fontSize: '11px', color: '#94a3b8' }}>
            오차의 크기가 ±1, ±2 양자화 라운딩 수준인지, 전반적으로 큰 오차인지 검증합니다.
          </p>

          <div style={{ display: 'flex', flexDirection: 'column', gap: '8px', marginTop: '6px' }}>
            {stats.histogram.map((bucket, idx) => {
              const isMatch = bucket.min === 0 && bucket.max === 0;
              const isQuant = bucket.max <= 2 && !isMatch;
              return (
                <div key={idx} className="tc-hist-row">
                  <span style={{ color: isMatch ? '#4ade80' : isQuant ? '#facc15' : '#f87171', fontWeight: 600 }}>
                    {bucket.label}
                  </span>
                  <div className="tc-hist-bar-bg">
                    <div
                      className={`tc-hist-bar-fill ${isMatch ? '' : isQuant ? 'tc-hist-bar-fill--quant' : 'tc-hist-bar-fill--error'}`}
                      style={{ width: `${(bucket.percentage / maxHistPct) * 100}%` }}
                    />
                  </div>
                  <span style={{ textAlign: 'right', fontFamily: 'monospace', color: '#cbd5e1' }}>
                    {bucket.count.toLocaleString()}
                  </span>
                  <span style={{ textAlign: 'right', color: '#94a3b8', fontSize: '10px' }}>
                    {bucket.percentage.toFixed(1)}%
                  </span>
                </div>
              );
            })}
          </div>
        </div>

        {/* Periodic Stride & Pattern Analysis */}
        <div className="tc-card">
          <h3 className="tc-card__title">
            <TrendingUp size={16} style={{ color: '#38bdf8' }} />
            Stride & Periodic Memory Pattern Analysis
          </h3>
          <p style={{ margin: '0', fontSize: '11px', color: '#94a3b8' }}>
            일정 원소/바이트 간격(Stride)으로 에러가 반복 발생하는 하드웨어/메모리 정렬 패턴을 감지합니다.
          </p>

          <div style={{ display: 'flex', flexDirection: 'column', gap: '10px', marginTop: '6px' }}>
            {stats.periodicPatterns.length > 0 ? (
              stats.periodicPatterns.map((p, idx) => (
                <div
                  key={idx}
                  style={{
                    background: 'rgba(99, 102, 241, 0.1)',
                    border: '1px solid rgba(99, 102, 241, 0.3)',
                    borderRadius: '6px',
                    padding: '10px 14px',
                    display: 'flex',
                    flexDirection: 'column',
                    gap: '4px',
                  }}
                >
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                    <strong style={{ color: '#818cf8', fontSize: '13px' }}>
                      Stride = {p.stride} Elements Detected
                    </strong>
                    <span style={{ fontSize: '11px', color: '#a5b4fc', fontWeight: 600 }}>
                      Confidence: {p.confidence}%
                    </span>
                  </div>
                  <span style={{ fontSize: '11px', color: '#cbd5e1' }}>{p.description}</span>
                </div>
              ))
            ) : (
              <div
                style={{
                  background: 'rgba(30, 41, 59, 0.4)',
                  border: '1px dashed #334155',
                  borderRadius: '6px',
                  padding: '24px',
                  textAlign: 'center',
                  color: '#94a3b8',
                  fontSize: '12px',
                }}
              >
                <CheckCircle size={20} style={{ color: '#4ade80', margin: '0 auto 8px auto', display: 'block' }} />
                No periodic stride alignment anomalies detected (에러가 특정 주기로 반복되지 않음).
              </div>
            )}

            {stats.blockPatterns.length > 0 && (
              <div style={{ display: 'flex', flexDirection: 'column', gap: '6px', marginTop: '4px' }}>
                <strong style={{ fontSize: '12px', color: '#e2e8f0' }}>Structural Anomalies:</strong>
                {stats.blockPatterns.map((msg, idx) => (
                  <div
                    key={idx}
                    style={{
                      fontSize: '11px',
                      color: '#f87171',
                      background: 'rgba(239, 68, 68, 0.1)',
                      border: '1px solid rgba(239, 68, 68, 0.25)',
                      borderRadius: '4px',
                      padding: '6px 10px',
                    }}
                  >
                    • {msg}
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      </div>

      {/* Channel-wise Error Profile (If 3D / 4D tensor) */}
      {stats.channelProfile && stats.channelProfile.length > 1 && (
        <div className="tc-card">
          <h3 className="tc-card__title">
            <Grid size={16} style={{ color: '#f472b6' }} />
            Channel-wise Error Rate Profile (채널별 오차 집중도 분석)
          </h3>
          <p style={{ margin: '0', fontSize: '11px', color: '#94a3b8' }}>
            특정 채널에만 결함(Outlier)이 집중되어 있는지, 아니면 모든 채널에 골고루 분포하는지 확인합니다.
          </p>

          <div
            style={{
              display: 'grid',
              gridTemplateColumns: 'repeat(auto-fill, minmax(120px, 1fr))',
              gap: '8px',
              marginTop: '10px',
              maxHeight: '260px',
              overflowY: 'auto',
              paddingRight: '4px',
            }}
          >
            {stats.channelProfile.map((ch) => {
              const isSevere = ch.mismatchRate > 40;
              const isClean = ch.mismatchRate === 0;
              return (
                <div
                  key={ch.dimIndex}
                  style={{
                    background: isSevere
                      ? 'rgba(239, 68, 68, 0.15)'
                      : isClean
                      ? 'rgba(16, 185, 129, 0.08)'
                      : 'rgba(30, 41, 59, 0.5)',
                    border: `1px solid ${isSevere ? 'rgba(239, 68, 68, 0.4)' : isClean ? 'rgba(16, 185, 129, 0.25)' : '#334155'}`,
                    borderRadius: '6px',
                    padding: '8px',
                    display: 'flex',
                    flexDirection: 'column',
                    gap: '4px',
                  }}
                >
                  <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: '11px', fontWeight: 600 }}>
                    <span style={{ color: '#e2e8f0' }}>Ch #{ch.dimIndex}</span>
                    <span style={{ color: isClean ? '#4ade80' : isSevere ? '#f87171' : '#facc15' }}>
                      {ch.mismatchRate.toFixed(1)}%
                    </span>
                  </div>

                  <div className="tc-hist-bar-bg" style={{ height: '6px' }}>
                    <div
                      className={`tc-hist-bar-fill ${isSevere ? 'tc-hist-bar-fill--error' : isClean ? '' : 'tc-hist-bar-fill--quant'}`}
                      style={{ width: `${(ch.mismatchRate / maxChannelRate) * 100}%` }}
                    />
                  </div>

                  <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: '9px', color: '#94a3b8' }}>
                    <span>Diffs: {ch.mismatchCount}</span>
                    <span>MAE: {ch.meanDiff.toFixed(2)}</span>
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      )}
    </div>
  );
}
