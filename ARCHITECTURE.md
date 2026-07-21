# Compiler Viewer System Architecture & Implementation Guide

This document provides a comprehensive technical overview of the **Compiler Viewer** application architecture, component organization, data flow, layout mechanics, and file structure. It is designed to be self-contained and formatted for direct input into Large Language Model (LLM) prompts or technical reference contexts.

---

## 1. System Overview & Technology Stack

**Compiler Viewer** is a specialized visualization tool for neural network compiler intermediate representations (Compiler IR), ExecuTorch, TFLite, and custom graph formats.

- **Frontend**: React 19, TypeScript, React Router v7, React Flow (`@xyflow/react`), ELK.js (`elkjs`), Zustand, Lucide React icons, Vite 8.
- **Backend**: FastAPI (Python 3.11+), Uvicorn, Pathlib, Cross-Origin Resource Sharing (CORS) middleware, Access Logging service.
- **Design System**: Dark-mode UI with customizable sidebars, high-contrast operation color coding, responsive canvas, and dynamic collapsible layout.

---

## 2. Directory Structure & Modular Separation

```
graph_viewer/
├── backend/
│   ├── main.py                  # FastAPI server entry point (Port 8801)
│   ├── api/
│   │   ├── graph.py             # Graph JSON API router (/api/graph/...)
│   │   ├── project.py           # Workspace & project manifest router (/api/project/...)
│   │   └── system.py            # System health & logs router (/api/system/...)
│   └── services/
│       ├── adapter.py           # GraphAdapter: Converts external/Compiler IR JSON to standard graph.json
│       ├── access_log_service.py# HTTP request access logging service
│       ├── graph_service.py     # Graph loading and query handler
│       └── workspace_service.py # Workspace file scanner and metadata extractor
│
├── frontend/
│   ├── patch-node.mjs           # Polyfill for Node 21.7.3 util.styleText array formatting
│   ├── package.json             # Frontend dependencies and Node script wrappers
│   └── src/
│       ├── App.tsx              # Main App layout shell, router configuration, floating toggles
│       ├── index.css            # Design system, CSS tokens, layout grid, dark mode theme
│       ├── layout/
│       │   ├── Header.tsx       # Top bar with project path, status, and sidebar toggle buttons
│       │   ├── MainMenu.tsx     # Left navigation menu with collapsible sections
│       │   └── DetailPanel.tsx  # Right property detail panel (Info & Raw JSON tabs)
│       ├── pages/
│       │   ├── ProjectPage/
│       │   │   ├── index.tsx                # Open Workspace & file selection page
│       │   │   └── ProjectSummaryPage.tsx   # Workspace summary & stats overview
│       │   ├── GraphPage/
│       │   │   ├── index.tsx                # Main Graph Canvas (React Flow + ELK layout)
│       │   │   ├── CompilerIRPage.tsx       # Compiler IR layer transform inspection
│       │   │   └── GraphSearchPage.tsx      # Graph pattern search & operation filtering
│       │   ├── TensorPage/
│       │   │   ├── index.tsx                # Tensor list & shape table view
│       │   │   └── TensorDetailPage.tsx     # Individual tensor buffer & quantization detail
│       │   ├── AccessLogPage.tsx            # Access logs viewer
│       │   ├── QuantizationPage.tsx         # Quantization parameters & calibration data
│       │   ├── PartitionPage.tsx            # NPU core partition & op assignment
│       │   ├── MemoryPage.tsx               # SRAM/DRAM buffer map & lifetime planner
│       │   ├── SchedulingPage.tsx           # Execution timeline & DAG scheduling
│       │   ├── ProfilingPage.tsx            # Per-op execution time & performance metrics
│       │   ├── CodePage.tsx                 # Generated C/Assembly kernel code view
│       │   └── SettingsPage.tsx             # Viewer preferences & backend API settings
│       ├── stores/
│       │   ├── graphStore.ts    # Zustand store for graph data, selection, filters, and rendering options
│       │   ├── projectStore.ts  # Zustand store for active workspace & loaded graph path
│       │   └── layoutStore.ts   # Zustand store for left menu and right panel collapse states
│       ├── utils/
│       │   └── graphBuilder.ts  # Builds unique React Flow nodes (`tensor:id` & `op:id`) and edges
│       ├── hooks/
│       │   └── useElkLayout.ts  # Runs ELK layered auto-layout & routes orthogonal edge bendpoints
│       └── components/
│           ├── graph/           # OperationNode, TensorNode, LayerGroupNode, ElkEdge, GraphToolbar
│           └── detail/          # OperationDetail, TensorDetail, LayerDetail components
```

---

## 3. Left Navigation Menu to Page Component File Mapping

Every item in the left sidebar menu (`MainMenu.tsx`) corresponds 1-to-1 to a distinct React page component file under `frontend/src/pages/`:

| Menu Category | Left Menu Item | Route Path | Component File Path | Description |
| :--- | :--- | :--- | :--- | :--- |
| **Project** | Open Workspace | `/project` | [ProjectPage/index.tsx](file:///c:/project/graph_viewer/frontend/src/pages/ProjectPage/index.tsx) | Workspace folder scanner and graph file loader |
| **Project** | Project Summary | `/project/summary` | [ProjectSummaryPage.tsx](file:///c:/project/graph_viewer/frontend/src/pages/ProjectPage/ProjectSummaryPage.tsx) | High-level statistics (format, ops count, tensor count, layers) |
| **Project** | Access Logs | `/logs` | [AccessLogPage.tsx](file:///c:/project/graph_viewer/frontend/src/pages/AccessLogPage.tsx) | Access log viewer |
| **Graph** | Source Graph | `/graph` | [GraphPage/index.tsx](file:///c:/project/graph_viewer/frontend/src/pages/GraphPage/index.tsx) | Interactive React Flow + ELK graph visualization canvas |
| **Graph** | Compiler IR | `/graph/ir` | [CompilerIRPage.tsx](file:///c:/project/graph_viewer/frontend/src/pages/GraphPage/CompilerIRPage.tsx) | Intermediate representation layer transformation viewer |
| **Graph** | Graph Search | `/graph/search` | [GraphSearchPage.tsx](file:///c:/project/graph_viewer/frontend/src/pages/GraphPage/GraphSearchPage.tsx) | Advanced operation search and pattern filter view |
| **Tensor** | Tensor List | `/tensor` | [TensorPage/index.tsx](file:///c:/project/graph_viewer/frontend/src/pages/TensorPage/index.tsx) | Tabular view of all model tensors, shapes, data types |
| **Tensor** | Tensor Detail | `/tensor/detail` | [TensorDetailPage.tsx](file:///c:/project/graph_viewer/frontend/src/pages/TensorPage/TensorDetailPage.tsx) | Tensor buffer index, producer/consumers, and quantization |
| **Analysis** | Quantization | `/quantization` | [QuantizationPage.tsx](file:///c:/project/graph_viewer/frontend/src/pages/QuantizationPage.tsx) | Per-layer scale factors and zero-point calibration view |
| **Analysis** | Partition | `/partition` | [PartitionPage.tsx](file:///c:/project/graph_viewer/frontend/src/pages/PartitionPage.tsx) | NPU core partition and op assignment visualization |
| **Analysis** | Memory | `/memory` | [MemoryPage.tsx](file:///c:/project/graph_viewer/frontend/src/pages/MemoryPage.tsx) | SRAM/DRAM buffer map and lifetime allocation chart |
| **Analysis** | Scheduling | `/scheduling` | [SchedulingPage.tsx](file:///c:/project/graph_viewer/frontend/src/pages/SchedulingPage.tsx) | Operation execution timeline and DAG dependencies |
| **Analysis** | Profiling | `/profiling` | [ProfilingPage.tsx](file:///c:/project/graph_viewer/frontend/src/pages/ProfilingPage.tsx) | Latency breakdown per layer, cycle counts, FLOPs |
| **Analysis** | Generated Code | `/code` | [CodePage.tsx](file:///c:/project/graph_viewer/frontend/src/pages/CodePage.tsx) | Generated C/Assembly kernel source code inspector |
| **System** | Settings | `/settings` | [SettingsPage.tsx](file:///c:/project/graph_viewer/frontend/src/pages/SettingsPage.tsx) | Preferences, layout options, and backend API config |

---

## 4. Key Implementation Subsystems

### A. Graph Data Adapter (`backend/services/adapter.py`)
- Automatically detects input graph format (`schemaVersion` vs. Compiler IR format vs. custom PyTorch/ONNX flat structures).
- Adapts `ops`, `tensors`, `layers`, `input_tensor_idx`, `output_tensor_idx` into standardized `graph.json` format (`schemaVersion: 1.0`).
- Cleans PyTorch name suffixes (`_DEFAULT_#`, `_TENSOR_#`, `_DIM_#`) while preserving unique IDs.

### B. Graph Node Building & Collision Prevention (`frontend/src/utils/graphBuilder.ts`)
- Builds React Flow node and edge objects.
- **Node ID Isolation**: To avoid collisions between operation IDs (`0`, `1`) and tensor IDs (`0`, `1`), tensor nodes are assigned unique React Flow IDs prefixed with `tensor:` (e.g. `tensor:0`), while operation nodes use `op.id` (`0`).
- Model input and output tensors are rendered as dedicated input/output tensor nodes.

### C. Automatic Layout Engine (`frontend/src/hooks/useElkLayout.ts`)
- Uses ELK.js (`layered` algorithm, `DOWN` direction, `ORTHOGONAL` edge routing).
- Estimates dynamic node dimensions based on label length, input/output shape count, and data types.
- Computes bounding boxes for layer groups (`LayerGroupNode`) to visually encompass grouped operations.

### D. UI Layout & State Management
- **`graphStore`**: Holds current graph data, active subgraph index, selected operation/tensor/layer, highlight sets, search query, op filters, and edge routing mode.
- **`layoutStore`**: Controls `isLeftMenuOpen` and `isRightPanelOpen` toggle states for collapsing sidebars with CSS grid transition.
- **`projectStore`**: Manages current workspace directory path and active JSON file selection.

---

## 5. Verification & Build Scripting

- **Backend**: Restricts `uvicorn.run(..., reload=True, reload_dirs=["backend"])` so statreload monitors only Python backend files and ignores `frontend/node_modules`.
- **Frontend**: Polyfilled via `patch-node.mjs` (`node --import ./patch-node.mjs ./node_modules/vite/bin/vite.js`) to support array formatting in `util.styleText` under Node.js v21.7.3.
- **Start Scripts**: Launch backend on Port 8801 and frontend on Port 8800 using `start.sh` (Linux/macOS) or `start.bat` (Windows).
