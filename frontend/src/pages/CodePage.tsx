import { useState, useEffect, useMemo } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  Code2, FileCode, Search, Copy, Check,
  ChevronDown, ChevronRight, Loader2, Info, Layers, Cpu, Clock, FileJson
} from 'lucide-react';
import { api } from '../api/client';
import { useProjectStore } from '../stores/projectStore';
import { useThemeStore } from '../stores/themeStore';
import { UI_THEME_DARK, UI_THEME_LIGHT } from '../config';

interface TreeItem {
  type: 'file' | 'directory';
  name: string;
  rel_path: string;
  children?: TreeItem[];
}

interface LayerData {
  number: number;
  ds: TreeItem[];
  ss: TreeItem[];
}

export default function CodePage() {
  const navigate = useNavigate();
  const project = useProjectStore((s) => s.project);
  const theme = useThemeStore((s) => s.theme);
  const activeLayer = useProjectStore((s) => s.activeLayer);
  const setActiveLayer = useProjectStore((s) => s.setActiveLayer);
  const setActiveStage = useProjectStore((s) => s.setActiveStage);
  const UI_THEME = theme === 'dark' ? UI_THEME_DARK : UI_THEME_LIGHT;

  const [tree, setTree] = useState<{ ds: TreeItem[]; ss: TreeItem[] } | null>(null);
  const [treeLoading, setTreeLoading] = useState(false);
  const [treeError, setTreeError] = useState<string | null>(null);

  const [activeTab, setActiveTab] = useState<'main' | 'layers'>('main');
  const [selectedPath, setSelectedPath] = useState<string>('');
  const [codeContent, setCodeContent] = useState<string>('');
  const [codeLoading, setCodeLoading] = useState(false);
  const [codeError, setCodeError] = useState<string | null>(null);

  const [searchQuery, setSearchQuery] = useState('');
  const [expandedLayers, setExpandedLayers] = useState<Record<number, boolean>>({});
  const [copied, setCopied] = useState(false);

  const handleSelectFile = (relPath: string, layerNum: number) => {
    setSelectedPath(relPath);
    setActiveLayer(layerNum);
  };

  // Styles for C++ syntax tokens
  const syntaxStyles = useMemo(() => `
    .token-comment { color: #64748b; font-style: italic; }
    .token-string { color: ${theme === 'dark' ? '#fb7185' : '#b91c1c'}; }
    .token-keyword { color: ${theme === 'dark' ? '#f472b6' : '#d01373'}; font-weight: 600; }
    .token-type { color: ${theme === 'dark' ? '#4ade80' : '#059669'}; }
    .token-number { color: ${theme === 'dark' ? '#fbbf24' : '#d97706'}; }
    .token-function { color: ${theme === 'dark' ? '#38bdf8' : '#2563eb'}; }
    .token-preprocessor { color: ${theme === 'dark' ? '#a78bfa' : '#7c3aed'}; }
  `, [theme]);

  // Fetch file list when project changes
  useEffect(() => {
    if (!project?.path) return;

    const loadTree = async () => {
      setTreeLoading(true);
      setTreeError(null);
      try {
        const res = await api.getCodeTree(project.path);
        setTree(res);
      } catch (err) {
        setTreeError((err as Error).message);
      } finally {
        setTreeLoading(false);
      }
    };

    loadTree();
  }, [project?.path]);

  // Reorganize raw tree into main / layers layout
  const parsedData = useMemo(() => {
    if (!tree) return null;

    const mainFiles: { ds: TreeItem[]; ss: TreeItem[] } = { ds: [], ss: [] };
    const layersMap: Record<number, { ds: TreeItem[]; ss: TreeItem[] }> = {};

    const getOrCreateLayer = (num: number) => {
      if (!layersMap[num]) {
        layersMap[num] = { ds: [], ss: [] };
      }
      return layersMap[num];
    };

    // 1. Process DS directory
    tree.ds.forEach((item) => {
      if (item.type === 'file') {
        mainFiles.ds.push(item);
      } else if (item.type === 'directory') {
        const match = item.name.match(/layer(\d+)/i);
        if (match) {
          const num = parseInt(match[1], 10);
          const layer = getOrCreateLayer(num);
          if (item.children) {
            layer.ds.push(...item.children);
          }
        }
      }
    });

    // 2. Process SS directory
    tree.ss.forEach((item) => {
      if (item.type === 'file') {
        const match = item.name.match(/layer(\d+)/i);
        if (match) {
          const num = parseInt(match[1], 10);
          const layer = getOrCreateLayer(num);
          layer.ss.push(item);
        } else {
          mainFiles.ss.push(item);
        }
      } else if (item.type === 'directory') {
        const match = item.name.match(/layer(\d+)/i);
        if (match) {
          const num = parseInt(match[1], 10);
          const layer = getOrCreateLayer(num);
          if (item.children) {
            layer.ss.push(...item.children);
          }
        }
      }
    });

    const layers: LayerData[] = Object.keys(layersMap)
      .map((k) => parseInt(k, 10))
      .sort((a, b) => a - b)
      .map((num) => ({
        number: num,
        ds: layersMap[num].ds,
        ss: layersMap[num].ss,
      }));

    return {
      mainFiles,
      layers,
    };
  }, [tree]);

  // Auto-select first C++ file on load
  useEffect(() => {
    if (!parsedData) return;
    if (selectedPath) return; // Keep existing selection

    // Try to auto-select ds_main.cpp first, otherwise any main file
    const dsMain = parsedData.mainFiles.ds.find((f) => f.name.includes('main'));
    if (dsMain) {
      setSelectedPath(dsMain.rel_path);
      return;
    }
    const ssMain = parsedData.mainFiles.ss.find((f) => f.name.includes('main'));
    if (ssMain) {
      setSelectedPath(ssMain.rel_path);
      return;
    }
    if (parsedData.mainFiles.ds.length > 0) {
      setSelectedPath(parsedData.mainFiles.ds[0].rel_path);
      return;
    }
    if (parsedData.layers.length > 0) {
      const firstLayer = parsedData.layers[0];
      if (firstLayer.ds.length > 0) {
        setSelectedPath(firstLayer.ds[0].rel_path);
        setActiveTab('layers');
        setExpandedLayers({ [firstLayer.number]: true });
        setActiveLayer(firstLayer.number);
      }
    }
  }, [parsedData]);

  // Sync selection with activeLayer (from other views)
  useEffect(() => {
    if (!parsedData?.layers || activeLayer === undefined || activeLayer === null) return;

    const layer = parsedData.layers.find((l) => l.number === activeLayer);
    if (layer) {
      setExpandedLayers((prev) => ({ ...prev, [activeLayer]: true }));

      // Auto-select first C++ file in the layer if the current selected path is not part of this layer
      const isAlreadyInLayer = selectedPath && (
        layer.ds.some((f) => f.rel_path === selectedPath) ||
        layer.ss.some((f) => f.rel_path === selectedPath)
      );

      if (!isAlreadyInLayer) {
        if (layer.ds.length > 0) {
          setSelectedPath(layer.ds[0].rel_path);
        } else if (layer.ss.length > 0) {
          setSelectedPath(layer.ss[0].rel_path);
        }
        setActiveTab('layers');
      }
    }
  }, [activeLayer, parsedData, selectedPath]);

  // Fetch file content when selectedPath changes
  useEffect(() => {
    if (!project?.path || !selectedPath) return;

    const loadContent = async () => {
      setCodeLoading(true);
      setCodeError(null);
      try {
        const res = await api.getCodeContent(project.path, selectedPath);
        setCodeContent(res.content);
      } catch (err) {
        setCodeError((err as Error).message);
      } finally {
        setCodeLoading(false);
      }
    };

    loadContent();
  }, [project?.path, selectedPath]);

  // Copy code to clipboard
  const handleCopy = () => {
    if (!codeContent) return;
    navigator.clipboard.writeText(codeContent);
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  };

  // Custom C++ Tokenizer
  const highlightedCode = useMemo(() => {
    if (!codeContent) return '';

    let escaped = codeContent
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;');

    const placeHolders: string[] = [];

    // Store block comments
    escaped = escaped.replace(/\/\*[\s\S]*?\*\//g, (match) => {
      const ph = `___BLOCK_COMMENT_${placeHolders.length}___`;
      placeHolders.push(`<span class="token-comment">${match}</span>`);
      return ph;
    });

    // Store line comments
    escaped = escaped.replace(/\/\/.*/g, (match) => {
      const ph = `___LINE_COMMENT_${placeHolders.length}___`;
      placeHolders.push(`<span class="token-comment">${match}</span>`);
      return ph;
    });

    // Store double-quoted strings
    escaped = escaped.replace(/"(\\.|[^"\\])*"/g, (match) => {
      const ph = `___STRING_${placeHolders.length}___`;
      placeHolders.push(`<span class="token-string">${match}</span>`);
      return ph;
    });

    // Store character literals
    escaped = escaped.replace(/'(\\.|[^'\\])'/g, (match) => {
      const ph = `___CHAR_${placeHolders.length}___`;
      placeHolders.push(`<span class="token-string">${match}</span>`);
      return ph;
    });

    // Preprocessor directives
    escaped = escaped.replace(/(^\s*#\s*\w+)/gm, '[[[SPAN_PREPROCESSOR]]]$1[[[/SPAN]]]');

    // Highlighting C++ keywords
    const keywords = [
      'class', 'struct', 'union', 'enum', 'public', 'private', 'protected',
      'template', 'typename', 'virtual', 'override', 'inline', 'const', 'constexpr',
      'volatile', 'static', 'extern', 'auto', 'void', 'int', 'float', 'double',
      'char', 'bool', 'size_t', 'int32_t', 'uint32_t', 'int64_t', 'uint64_t',
      'namespace', 'using', 'if', 'else', 'for', 'while', 'do', 'switch',
      'case', 'default', 'break', 'continue', 'return', 'try', 'catch', 'throw',
      'new', 'delete', 'this', 'nullptr', 'true', 'false', 'operator', 'friend', 'typedef'
    ];
    const keywordRegex = new RegExp(`\\b(${keywords.join('|')})\\b`, 'g');
    escaped = escaped.replace(keywordRegex, '[[[SPAN_KEYWORD]]]$1[[[/SPAN]]]');

    // Standard types / helper objects
    escaped = escaped.replace(/\b(std::vector|std::string|std::shared_ptr|std::unique_ptr|std::map|std::set|std::unordered_map|std::unordered_set|std::pair|std::cout|std::endl|std::cin|std::cerr|std::move|std::make_shared|std::make_unique|std::forward)\b/g, '[[[SPAN_TYPE]]]$1[[[/SPAN]]]');
    escaped = escaped.replace(/\b(vector|string|shared_ptr|unique_ptr|map|set|unordered_map|unordered_set|pair)\b/g, '[[[SPAN_TYPE]]]$1[[[/SPAN]]]');

    // Numbers
    escaped = escaped.replace(/\b(0x[a-fA-F0-9]+|\d+(\.\d+)?f?)\b/g, '[[[SPAN_NUMBER]]]$1[[[/SPAN]]]');

    // Function invocations
    escaped = escaped.replace(/\b(\w+)(?=\s*\()/g, '[[[SPAN_FUNCTION]]]$1[[[/SPAN]]]');

    // Restore comments & strings in reverse order
    for (let i = placeHolders.length - 1; i >= 0; i--) {
      escaped = escaped.replace(`___BLOCK_COMMENT_${i}___`, placeHolders[i]);
      escaped = escaped.replace(`___LINE_COMMENT_${i}___`, placeHolders[i]);
      escaped = escaped.replace(`___STRING_${i}___`, placeHolders[i]);
      escaped = escaped.replace(`___CHAR_${i}___`, placeHolders[i]);
    }

    // Now translate SPAN placeholders into actual HTML tags
    escaped = escaped
      .replace(/\[\[\[SPAN_PREPROCESSOR\]\]\]/g, '<span class="token-preprocessor">')
      .replace(/\[\[\[SPAN_KEYWORD\]\]\]/g, '<span class="token-keyword">')
      .replace(/\[\[\[SPAN_TYPE\]\]\]/g, '<span class="token-type">')
      .replace(/\[\[\[SPAN_NUMBER\]\]\]/g, '<span class="token-number">')
      .replace(/\[\[\[SPAN_FUNCTION\]\]\]/g, '<span class="token-function">')
      .replace(/\[\[\[\/SPAN\]\]\]/g, '</span>');

    return escaped;
  }, [codeContent]);

  // Synchronized Line Numbers
  const lineNumbers = useMemo(() => {
    if (!codeContent) return '';
    const lines = codeContent.split('\n');
    return Array.from({ length: lines.length }, (_, i) => i + 1).join('\n');
  }, [codeContent]);

  // Filter Main Files based on Search
  const filteredMainFiles = useMemo(() => {
    if (!parsedData?.mainFiles) return { ds: [], ss: [] };
    if (!searchQuery.trim()) return parsedData.mainFiles;

    const query = searchQuery.toLowerCase();
    return {
      ds: parsedData.mainFiles.ds.filter((f) => f.name.toLowerCase().includes(query)),
      ss: parsedData.mainFiles.ss.filter((f) => f.name.toLowerCase().includes(query)),
    };
  }, [parsedData, searchQuery]);

  // Filter Layers based on Search
  const filteredLayers = useMemo(() => {
    if (!parsedData?.layers) return [];
    if (!searchQuery.trim()) return parsedData.layers;

    const query = searchQuery.toLowerCase();

    return parsedData.layers
      .map((layer) => {
        const numberMatches = `layer ${layer.number}`.includes(query) || `${layer.number}` === query;
        const dsFiltered = layer.ds.filter((f) => f.name.toLowerCase().includes(query));
        const ssFiltered = layer.ss.filter((f) => f.name.toLowerCase().includes(query));

        if (numberMatches || dsFiltered.length > 0 || ssFiltered.length > 0) {
          return {
            ...layer,
            ds: numberMatches ? layer.ds : dsFiltered,
            ss: numberMatches ? layer.ss : ssFiltered,
          };
        }
        return null;
      })
      .filter(Boolean) as LayerData[];
  }, [parsedData, searchQuery]);

  // Auto-expand search results
  useEffect(() => {
    if (!searchQuery.trim() || !parsedData?.layers) return;
    const toExpand: Record<number, boolean> = {};
    filteredLayers.forEach((layer) => {
      toExpand[layer.number] = true;
    });
    setExpandedLayers((prev) => ({ ...prev, ...toExpand }));
  }, [searchQuery, filteredLayers, parsedData]);

  if (!project) {
    return (
      <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', height: '100%', background: UI_THEME.background, color: UI_THEME.textMuted, padding: '24px' }}>
        <div style={{ background: UI_THEME.cardBg, border: '1px solid ' + UI_THEME.cardBorder, borderRadius: '12px', padding: '32px', maxWidth: '480px', textAlign: 'center', boxShadow: 'var(--shadow-lg)' }}>
          <div style={{ padding: '16px', background: 'rgba(56, 189, 248, 0.1)', borderRadius: '50%', color: UI_THEME.accentCyan, width: 'fit-content', margin: '0 auto 16px' }}>
            <Layers size={36} />
          </div>
          <h3 style={{ fontSize: '18px', fontWeight: '700', color: UI_THEME.textMain, marginBottom: '8px' }}>No Workspace Opened</h3>
          <p style={{ fontSize: '13px', lineHeight: '1.6', marginBottom: '24px' }}>
            Please open a project workspace first to explore the generated C++ source code.
          </p>
          <button className="btn btn--primary" onClick={() => navigate('/project')} style={{ display: 'inline-flex', alignItems: 'center', gap: '8px' }}>
            Go to Workspace Setup
          </button>
        </div>
      </div>
    );
  }

  return (
    <div style={{ display: 'flex', height: '100%', overflow: 'hidden', background: UI_THEME.background }}>
      <style>{syntaxStyles}</style>

      {/* ─────────────────────────────────────────────────────────────────
         SIDEBAR: Reorganized Code Browser (Main vs. Layers)
      ───────────────────────────────────────────────────────────────── */}
      <div style={{
        width: '290px',
        borderRight: '1px solid ' + UI_THEME.cardBorder,
        display: 'flex',
        flexDirection: 'column',
        background: UI_THEME.cardBg,
        height: '100%',
        flexShrink: 0
      }}>
        {/* Explorer Header */}
        <div style={{ padding: '16px', borderBottom: '1px solid ' + UI_THEME.cardBorder }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: '8px', marginBottom: '12px' }}>
            <Code2 size={16} style={{ color: UI_THEME.accentCyan }} />
            <h3 style={{ fontSize: '14px', fontWeight: '700', color: UI_THEME.textMain, margin: 0 }}>C++ Source Kernels</h3>
          </div>

          {/* Search bar */}
          <button className="btn" onClick={() => navigate('/project/analysis')} style={{ width: '100%', marginBottom: 12 }}>Layer 분석 · MMU / DMA 그래프 →</button>
          <div style={{ position: 'relative', marginBottom: '12px' }}>
            <Search size={14} style={{ position: 'absolute', left: '10px', top: '50%', transform: 'translateY(-50%)', color: UI_THEME.textMuted }} />
            <input
              type="text"
              placeholder={activeTab === 'main' ? 'Search main files...' : 'Search layers or files...'}
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              style={{
                width: '100%',
                padding: '6px 10px 6px 30px',
                fontSize: '12px',
                borderRadius: '6px',
                border: '1px solid ' + UI_THEME.controlBorder,
                background: UI_THEME.controlBg,
                color: UI_THEME.controlText,
                outline: 'none',
              }}
            />
          </div>

          {/* Tab Selector (Main Code / Layers) */}
          <div style={{
            display: 'flex',
            background: UI_THEME.tabOuterBg,
            padding: '3px',
            borderRadius: '6px',
            border: '1px solid ' + UI_THEME.tabOuterBorder
          }}>
            <button
              onClick={() => { setActiveTab('main'); setSearchQuery(''); }}
              style={{
                flex: 1,
                padding: '5px 8px',
                borderRadius: '4px',
                fontSize: '11px',
                fontWeight: 600,
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                gap: '6px',
                background: activeTab === 'main' ? UI_THEME.tabActiveBg : 'transparent',
                color: activeTab === 'main' ? UI_THEME.tabActiveText : UI_THEME.tabInactiveText,
                transition: 'all var(--transition)',
              }}
            >
              <Cpu size={12} />
              Main Code
            </button>
            <button
              onClick={() => { setActiveTab('layers'); setSearchQuery(''); }}
              style={{
                flex: 1,
                padding: '5px 8px',
                borderRadius: '4px',
                fontSize: '11px',
                fontWeight: 600,
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                gap: '6px',
                background: activeTab === 'layers' ? UI_THEME.tabActiveBg : 'transparent',
                color: activeTab === 'layers' ? UI_THEME.tabActiveText : UI_THEME.tabInactiveText,
                transition: 'all var(--transition)',
              }}
            >
              <Layers size={12} />
              Layer Kernels
            </button>
          </div>
        </div>

        {/* Browser Content */}
        <div style={{ flex: 1, overflowY: 'auto', padding: '8px 4px' }}>
          {treeLoading ? (
            <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', height: '150px', gap: '8px', color: UI_THEME.textMuted }}>
              <Loader2 size={18} style={{ animation: 'spin 1s linear infinite' }} />
              <span style={{ fontSize: '12px' }}>Scanning folder...</span>
            </div>
          ) : treeError ? (
            <div style={{ padding: '16px', fontSize: '12px', color: UI_THEME.accentRose }}>
              Failed to load files:<br />
              <span style={{ opacity: 0.8 }}>{treeError}</span>
            </div>
          ) : parsedData ? (
            activeTab === 'main' ? (
              // ──────────────────────────────────────────
              // TAB: Main Code Files
              // ──────────────────────────────────────────
              <div style={{ padding: '4px' }}>
                {/* DS Main Group */}
                {filteredMainFiles.ds.length > 0 && (
                  <div style={{ marginBottom: '16px' }}>
                    <div style={{ fontSize: '10px', fontWeight: '700', color: UI_THEME.textMuted, padding: '4px 10px', textTransform: 'uppercase', letterSpacing: '0.05em' }}>
                      Data Stream (DS) Main
                    </div>
                    {filteredMainFiles.ds.map((file) => {
                      const isSelected = selectedPath === file.rel_path;
                      return (
                        <div
                          key={file.rel_path}
                          onClick={() => setSelectedPath(file.rel_path)}
                          style={{
                            display: 'flex',
                            alignItems: 'center',
                            gap: '8px',
                            padding: '6px 12px',
                            cursor: 'pointer',
                            fontSize: '12.5px',
                            color: isSelected ? UI_THEME.tabActiveBg : UI_THEME.textLight,
                            background: isSelected ? 'rgba(56, 189, 248, 0.1)' : 'transparent',
                            borderRadius: '4px',
                            margin: '2px 4px',
                            fontWeight: isSelected ? 600 : 400,
                            transition: 'all var(--transition)',
                          }}
                          className="file-item"
                        >
                          <FileCode size={13} style={{ color: isSelected ? UI_THEME.tabActiveBg : UI_THEME.textMuted }} />
                          <span style={{ overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                            {file.name}
                          </span>
                        </div>
                      );
                    })}
                  </div>
                )}

                {/* SS Main Group */}
                {filteredMainFiles.ss.length > 0 && (
                  <div>
                    <div style={{ fontSize: '10px', fontWeight: '700', color: UI_THEME.textMuted, padding: '4px 10px', textTransform: 'uppercase', letterSpacing: '0.05em' }}>
                      Sub-System (SS) Main
                    </div>
                    {filteredMainFiles.ss.map((file) => {
                      const isSelected = selectedPath === file.rel_path;
                      return (
                        <div
                          key={file.rel_path}
                          onClick={() => setSelectedPath(file.rel_path)}
                          style={{
                            display: 'flex',
                            alignItems: 'center',
                            gap: '8px',
                            padding: '6px 12px',
                            cursor: 'pointer',
                            fontSize: '12.5px',
                            color: isSelected ? UI_THEME.tabActiveBg : UI_THEME.textLight,
                            background: isSelected ? 'rgba(56, 189, 248, 0.1)' : 'transparent',
                            borderRadius: '4px',
                            margin: '2px 4px',
                            fontWeight: isSelected ? 600 : 400,
                            transition: 'all var(--transition)',
                          }}
                          className="file-item"
                        >
                          <FileCode size={13} style={{ color: isSelected ? UI_THEME.tabActiveBg : UI_THEME.textMuted }} />
                          <span style={{ overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                            {file.name}
                          </span>
                        </div>
                      );
                    })}
                  </div>
                )}

                {filteredMainFiles.ds.length === 0 && filteredMainFiles.ss.length === 0 && (
                  <div style={{ padding: '24px 16px', textAlign: 'center', fontSize: '12px', color: UI_THEME.textMuted }}>
                    No main files match query.
                  </div>
                )}
              </div>
            ) : (
              // ──────────────────────────────────────────
              // TAB: Layer-centric Accordion Browser
              // ──────────────────────────────────────────
              <div>
                {filteredLayers.length > 0 ? (
                  filteredLayers.map((layer) => {
                    const isExpanded = !!expandedLayers[layer.number];
                    return (
                      <div key={layer.number} style={{
                        borderBottom: '1px solid ' + UI_THEME.cardBorder,
                        background: isExpanded ? 'rgba(255,255,255,0.01)' : 'transparent',
                      }}>
                        {/* Layer Accordion Header */}
                        <div
                          onClick={() => setExpandedLayers((prev) => ({ ...prev, [layer.number]: !prev[layer.number] }))}
                          style={{
                            display: 'flex',
                            alignItems: 'center',
                            justifyContent: 'space-between',
                            padding: '8px 12px',
                            cursor: 'pointer',
                            color: isExpanded ? UI_THEME.accentCyan : UI_THEME.textMain,
                            transition: 'all var(--transition)',
                            fontWeight: isExpanded ? 600 : 500,
                            fontSize: '13px',
                          }}
                          className="layer-header"
                        >
                          <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                            <Layers size={13} style={{ color: isExpanded ? UI_THEME.accentCyan : UI_THEME.textMuted }} />
                            <span>Layer {layer.number}</span>
                          </div>
                          {isExpanded ? <ChevronDown size={14} /> : <ChevronRight size={14} />}
                        </div>

                        {/* Layer Content (DS and SS files) */}
                        {isExpanded && (
                          <div style={{
                            padding: '2px 0 8px 12px',
                            borderLeft: '1.5px solid ' + UI_THEME.cardBorder,
                            marginLeft: '18px',
                            marginBottom: '4px'
                          }}>
                            {/* Data Stream (DS) for Layer */}
                            {layer.ds.length > 0 && (
                              <div style={{ marginBottom: '6px' }}>
                                <div style={{ fontSize: '9px', fontWeight: 800, color: UI_THEME.textMuted, padding: '2px 8px', letterSpacing: '0.05em' }}>
                                  DATA STREAM (DS)
                                </div>
                                {layer.ds.map((file) => {
                                  const isSelected = selectedPath === file.rel_path;
                                  return (
                                    <div
                                      key={file.rel_path}
                                      onClick={() => handleSelectFile(file.rel_path, layer.number)}
                                      style={{
                                        display: 'flex',
                                        alignItems: 'center',
                                        gap: '6px',
                                        padding: '4px 8px 4px 10px',
                                        fontSize: '12px',
                                        cursor: 'pointer',
                                        color: isSelected ? UI_THEME.tabActiveBg : UI_THEME.textLight,
                                        background: isSelected ? 'rgba(56, 189, 248, 0.1)' : 'transparent',
                                        borderRadius: '4px',
                                        margin: '1px 4px',
                                        fontWeight: isSelected ? 600 : 400,
                                        transition: 'all var(--transition)',
                                      }}
                                      className="file-item"
                                    >
                                      <FileCode size={12} style={{ color: isSelected ? UI_THEME.tabActiveBg : UI_THEME.textMuted }} />
                                      <span style={{ overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                                        {file.name}
                                      </span>
                                    </div>
                                  );
                                })}
                              </div>
                            )}

                            {/* Sub-System (SS) for Layer */}
                            {layer.ss.length > 0 && (
                              <div>
                                <div style={{ fontSize: '9px', fontWeight: 800, color: UI_THEME.textMuted, padding: '2px 8px', letterSpacing: '0.05em' }}>
                                  SUB-SYSTEM (SS)
                                </div>
                                {layer.ss.map((file) => {
                                  const isSelected = selectedPath === file.rel_path;
                                  return (
                                    <div
                                      key={file.rel_path}
                                      onClick={() => handleSelectFile(file.rel_path, layer.number)}
                                      style={{
                                        display: 'flex',
                                        alignItems: 'center',
                                        gap: '6px',
                                        padding: '4px 8px 4px 10px',
                                        fontSize: '12px',
                                        cursor: 'pointer',
                                        color: isSelected ? UI_THEME.tabActiveBg : UI_THEME.textLight,
                                        background: isSelected ? 'rgba(56, 189, 248, 0.1)' : 'transparent',
                                        borderRadius: '4px',
                                        margin: '1px 4px',
                                        fontWeight: isSelected ? 600 : 400,
                                        transition: 'all var(--transition)',
                                      }}
                                      className="file-item"
                                    >
                                      <FileCode size={12} style={{ color: isSelected ? UI_THEME.tabActiveBg : UI_THEME.textMuted }} />
                                      <span style={{ overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                                        {file.name}
                                      </span>
                                    </div>
                                  );
                                })}
                              </div>
                            )}
                          </div>
                        )}
                      </div>
                    );
                  })
                ) : (
                  <div style={{ padding: '24px 16px', textAlign: 'center', fontSize: '12px', color: UI_THEME.textMuted }}>
                    No layers or files match query.
                  </div>
                )}
              </div>
            )
          ) : (
            <div style={{ padding: '24px 16px', textAlign: 'center', fontSize: '12px', color: UI_THEME.textMuted }}>
              No files found in workspace.
            </div>
          )}
        </div>
      </div>

      {/* ─────────────────────────────────────────────────────────────────
         CONTENT AREA: Code Inspector (Synchronized viewer)
      ───────────────────────────────────────────────────────────────── */}
      <div style={{ flex: 1, display: 'flex', flexDirection: 'column', height: '100%', overflow: 'hidden' }}>
        {selectedPath ? (
          <>
            {/* Header Info Bar */}
            <div style={{
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'space-between',
              padding: '12px 24px',
              borderBottom: '1px solid ' + UI_THEME.cardBorder,
              background: UI_THEME.cardBg,
              flexShrink: 0
            }}>
              <div>
                <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                  <FileCode size={16} style={{ color: UI_THEME.accentCyan }} />
                  <span style={{ fontSize: '14px', fontWeight: '700', color: UI_THEME.textMain }}>
                    {selectedPath.split('/').pop()}
                  </span>
                </div>
                <div style={{ fontSize: '11px', color: UI_THEME.textMuted, marginTop: '2px', fontFamily: 'var(--font-mono)' }}>
                  {project.path.replace(/\\/g, '/')}/{selectedPath}
                </div>
              </div>

              {/* Copy / Navigation Panel */}
              <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                {/* View Stage 2 */}
                <button
                  onClick={() => {
                    setActiveStage('stage2');
                    navigate('/project/viewer');
                  }}
                  style={{
                    display: 'flex',
                    alignItems: 'center',
                    gap: '6px',
                    padding: '6px 12px',
                    borderRadius: '6px',
                    border: '1px solid ' + UI_THEME.controlBorder,
                    background: UI_THEME.controlBg,
                    color: UI_THEME.controlText,
                    fontSize: '12px',
                    cursor: 'pointer',
                    transition: 'all var(--transition)',
                  }}
                  title="View Stage 2 Gantt timeline for this layer"
                >
                  <Clock size={13} style={{ color: UI_THEME.accentAmber }} />
                  <span>Stage 2 Gantt</span>
                </button>

                {/* View Stage 3 */}
                <button
                  onClick={() => {
                    setActiveStage('stage3');
                    navigate('/project/viewer');
                  }}
                  style={{
                    display: 'flex',
                    alignItems: 'center',
                    gap: '6px',
                    padding: '6px 12px',
                    borderRadius: '6px',
                    border: '1px solid ' + UI_THEME.controlBorder,
                    background: UI_THEME.controlBg,
                    color: UI_THEME.controlText,
                    fontSize: '12px',
                    cursor: 'pointer',
                    transition: 'all var(--transition)',
                  }}
                  title="View Stage 3 execution command plans for this layer"
                >
                  <FileJson size={13} style={{ color: '#c084fc' }} />
                  <span>Stage 3 Plans</span>
                </button>

                {/* Copy Button */}
                <button
                  onClick={handleCopy}
                  disabled={codeLoading || !!codeError || !codeContent}
                  style={{
                    display: 'flex',
                    alignItems: 'center',
                    gap: '6px',
                    padding: '6px 12px',
                    borderRadius: '6px',
                    border: '1px solid ' + UI_THEME.controlBorder,
                    background: UI_THEME.controlBg,
                    color: UI_THEME.controlText,
                    fontSize: '12px',
                    cursor: 'pointer',
                    transition: 'all var(--transition)',
                  }}
                  className="btn-copy"
                >
                {copied ? <Check size={14} style={{ color: UI_THEME.accentEmerald }} /> : <Copy size={14} />}
                <span>{copied ? 'Copied!' : 'Copy Code'}</span>
              </button>
            </div>
          </div>

            {/* Code Contents Block */}
            <div style={{ flex: 1, overflow: 'hidden', position: 'relative' }}>
              {codeLoading ? (
                <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', height: '100%', gap: '12px', color: UI_THEME.textMuted }}>
                  <Loader2 size={24} style={{ animation: 'spin 1s linear infinite' }} />
                  <span>Loading source file...</span>
                </div>
              ) : codeError ? (
                <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', height: '100%', padding: '24px', color: UI_THEME.accentRose }}>
                  <Info size={28} style={{ marginBottom: '8px' }} />
                  <span style={{ fontSize: '14px', fontWeight: 600 }}>Error reading file</span>
                  <span style={{ fontSize: '12px', opacity: 0.8, marginTop: '4px' }}>{codeError}</span>
                </div>
              ) : (
                <div style={{
                  height: '100%',
                  overflow: 'auto',
                  background: theme === 'dark' ? '#070a12' : '#ffffff',
                }}>
                  <div style={{
                    display: 'flex',
                    minHeight: '100%',
                    fontFamily: 'var(--font-mono)',
                    fontSize: '13px',
                    lineHeight: '1.6',
                  }}>
                    {/* Line numbers column */}
                    <pre style={{
                      margin: 0,
                      padding: '16px 12px 16px 16px',
                      textAlign: 'right',
                      color: UI_THEME.textMuted,
                      borderRight: '1px solid ' + UI_THEME.cardBorder,
                      userSelect: 'none',
                      opacity: 0.6,
                      background: theme === 'dark' ? '#090d16' : '#f8fafc',
                      minWidth: '45px',
                    }}>
                      {lineNumbers}
                    </pre>

                    {/* Highlighted Code Column */}
                    <pre style={{
                      margin: 0,
                      padding: '16px',
                      flex: 1,
                      overflowX: 'auto',
                      color: theme === 'dark' ? '#e2e8f0' : UI_THEME.textLight,
                      fontWeight: 450,
                      letterSpacing: '0.01em',
                    }}>
                      <code dangerouslySetInnerHTML={{ __html: highlightedCode }} />
                    </pre>
                  </div>
                </div>
              )}
            </div>
          </>
        ) : (
          <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', height: '100%', color: UI_THEME.textMuted, padding: '24px' }}>
            <div style={{ padding: '16px', background: 'rgba(56, 189, 248, 0.05)', borderRadius: '50%', color: UI_THEME.accentCyan, width: 'fit-content', marginBottom: '16px' }}>
              <Code2 size={36} />
            </div>
            <h3 style={{ fontSize: '16px', fontWeight: '600', color: UI_THEME.textMain, marginBottom: '4px' }}>Code Inspector</h3>
            <div>Select a C++ source file from the sidebar to inspect its code.</div>
          </div>
        )}
      </div>
    </div>
  );
}
