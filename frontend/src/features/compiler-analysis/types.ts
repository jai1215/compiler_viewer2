export interface Source { file: string; line: number; text: string }
export interface Condition { register: string; op: string; value: number | null }
export interface Context { id: string; thread: string; block: string; source: Source; semaphores: Condition[]; time_id: number; phase: string }
export interface Slot { va: number; bank: number | null; enabled: boolean | null }
export interface Change extends Slot { previous_bank: number | null; previous_enabled: boolean | null }
export interface MmuEvent extends Context { kind: 'table' | 'access'; master: string; config: number; mask: number; value: number; changes: Change[]; raw_arguments: string[] }
export interface DmaCommand extends Context {
  role: string; direction: string; master: string | null; va: number | null; bank: number | null;
  ddr_expression: string; gpr: number | null; base_name: string | null; base_value: number | null; ddr_offset: number | null;
  tcm_address: number | null; tcm_bank_offset: number | null; tcm_physical_address: number | null; bytes: number | null; shape: number[];
  address_va: number | null; mapping_status: string;
  completion: { id: number | null; mask: number | null; evidence: string };
  values: Record<string, number | null>; raw_arguments: Record<string, string>; parameter_source: Source | null;
}
export interface Step extends Context { action: string; index: number; clears: { register: string; mask: number }[] }
export interface Analysis {
  schema_version: string; layer: number;
  bases: { name: string; expression: string; value: number | null; source: Source }[];
  blocks: { name: string; thread: string; used: boolean; init: string; step: string; monitors: string[]; source: Source; register_calls: { function: string; arguments: string[]; source: Source }[] }[];
  mmu_events: MmuEvent[]; dma_commands: DmaCommand[]; steps: Step[];
  initial_tables: Record<string, Slot[]>; lane_final_tables: Record<string, Record<string, Slot[]>>;
  warnings: { code: string; message: string; source: Source | null }[];
  entrypoints: { thread: string; name: string; source: Source }[];
  sync: { thread: string; function: string; arguments: string[]; source: Source }[];
  main_calls: { thread: string; function: string; arguments: string[]; source: Source }[];
  sources: { file: string; lines: number }[];
  dependencies: { from: string; to: string; mask: number; kind: string }[];
  counts: Record<string, number>;
  profile: { name: string; bank_bytes: number; evidence: string; access_arguments: string };
}
export interface LayerIndex { number: number; threads: string[]; files: number }
