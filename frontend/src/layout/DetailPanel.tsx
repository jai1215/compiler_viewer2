import { useState } from 'react';
import { useGraphStore } from '../stores/graphStore';
import OperationDetail from '../components/detail/OperationDetail';
import TensorDetail from '../components/detail/TensorDetail';
import LayerDetail from '../components/detail/LayerDetail';
import { MousePointer2 } from 'lucide-react';

type Tab = 'info' | 'json';

export default function DetailPanel() {
  const selectedOpId = useGraphStore((s) => s.selectedOpId);
  const selectedTensorId = useGraphStore((s) => s.selectedTensorId);
  const selectedLayerIdx = useGraphStore((s) => s.selectedLayerIdx);
  const getSelectedOp = useGraphStore((s) => s.getSelectedOp);
  const getSelectedTensor = useGraphStore((s) => s.getSelectedTensor);
  const getSelectedLayer = useGraphStore((s) => s.getSelectedLayer);
  const [tab, setTab] = useState<Tab>('info');

  const selectedOp = getSelectedOp();
  const selectedTensor = getSelectedTensor();
  const selectedLayer = getSelectedLayer();
  const hasSelection = selectedOp || selectedTensor || selectedLayer;
  void selectedOpId;
  void selectedTensorId;
  void selectedLayerIdx;

  return (
    <aside className="app-detail">
      <div className="detail-panel">
        <div className="detail-panel__tabs">
          <button
            className={`detail-tab${tab === 'info' ? ' detail-tab--active' : ''}`}
            onClick={() => setTab('info')}
          >
            Info
          </button>
          <button
            className={`detail-tab${tab === 'json' ? ' detail-tab--active' : ''}`}
            onClick={() => setTab('json')}
          >
            Raw JSON
          </button>
        </div>

        <div className="detail-panel__content">
          {!hasSelection ? (
            <div className="detail-panel__empty">
              <MousePointer2 size={32} style={{ opacity: 0.3 }} />
              <div>
                <div style={{ fontWeight: 600, color: 'var(--text-secondary)', marginBottom: 4 }}>
                  Nothing selected
                </div>
                <div style={{ fontSize: 12, color: 'var(--text-muted)' }}>
                  Click an operation node, tensor edge, or layer frame to view details.
                </div>
              </div>
            </div>
          ) : selectedOp ? (
            <OperationDetail op={selectedOp} tab={tab} />
          ) : selectedTensor ? (
            <TensorDetail tensor={selectedTensor} tab={tab} />
          ) : selectedLayer ? (
            <LayerDetail layer={selectedLayer} tab={tab} />
          ) : null}
        </div>
      </div>
    </aside>
  );
}
