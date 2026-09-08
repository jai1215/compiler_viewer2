"""Static reconstruction for the StepInfo / GCE_CFC_StepInfo / SS_Info dialect.

Never executes source. Unknown expressions remain null and retain their source.
time_id is local sequence metadata, NOT a cross-thread clock.
"""
from pathlib import Path
import ast
import operator
import re
from copy import deepcopy

SCHEMA_VERSION = "1.0"
DMA_FIELDS = "ddr_addr tcm_addr wh c ddr_st0 ddr_st1 tcm_st0 tcm_st1 mode mmu_sema start rdy_bit sema_cnt gpr".split()


def integer(expr):
    """Evaluate only bounded integer literals/arithmetic; never eval C++/Python."""
    expr = re.sub(r"\b(0[xX][\da-fA-F]+|0[bB][01]+|\d+)[uUlL]+\b", r"\1", expr.strip())
    ops = {ast.Add: operator.add, ast.Sub: operator.sub, ast.Mult: operator.mul,
           ast.BitOr: operator.or_, ast.BitAnd: operator.and_, ast.BitXor: operator.xor,
           ast.LShift: operator.lshift, ast.RShift: operator.rshift}
    def visit(node):
        if isinstance(node, ast.Constant) and type(node.value) is int:
            value = node.value
        elif isinstance(node, ast.UnaryOp) and isinstance(node.op, (ast.USub, ast.UAdd, ast.Invert)):
            value = {ast.USub: operator.neg, ast.UAdd: operator.pos, ast.Invert: operator.invert}[type(node.op)](visit(node.operand))
        elif isinstance(node, ast.BinOp) and type(node.op) in ops:
            left, right = visit(node.left), visit(node.right)
            if isinstance(node.op, (ast.LShift, ast.RShift)) and not 0 <= right <= 63:
                raise ValueError()
            value = ops[type(node.op)](left, right)
        else:
            raise ValueError()
        if value.bit_length() > 128:
            raise ValueError()
        return value
    try:
        return visit(ast.parse(expr, mode="eval").body)
    except (SyntaxError, ValueError, TypeError, RecursionError):
        return None


def clean(text):
    return re.sub(r'//[^\n]*|/\*[\s\S]*?\*/|"(?:\\.|[^"\\])*"',
                  lambda m: re.sub(r"[^\n]", " ", m[0]), text)


def close_at(text, start, opening="{", closing="}"):
    depth = 0
    for pos in range(start, len(text)):
        if text[pos] == opening:
            depth += 1
        elif text[pos] == closing:
            depth -= 1
            if not depth:
                return pos
    raise ValueError("Unbalanced generated source")


def split_args(text):
    out, depth, start = [], 0, 0
    for i, char in enumerate(text):
        if char in "({[": depth += 1
        if char in ")}]": depth -= 1
        if char == "," and depth == 0:
            out.append(text[start:i].strip())
            start = i + 1
    if text[start:].strip(): out.append(text[start:].strip())
    return out


def source(text, path, pos):
    line = text.count("\n", 0, pos) + 1
    start = text.rfind("\n", 0, pos) + 1
    end = text.find("\n", pos)
    return {"file": path, "line": line, "text": text[start:end if end >= 0 else len(text)].strip()}


def functions(text):
    masked = clean(text)
    for m in re.finditer(r"\b(\w+)\s*\([^;{}]*\)\s*\{", masked):
        if m[1] in ("if", "while", "switch", "for"): continue
        begin = m.end() - 1
        yield m[1], begin + 1, close_at(masked, begin)


def calls(text, start, end):
    masked = clean(text)
    pattern = r"\b(\w+)\s*\("
    for m in re.finditer(pattern, masked[start:end]):
        pos = start + m.start()
        begin = start + m.end() - 1
        finish = close_at(masked, begin, "(", ")")
        if finish <= end:
            yield m[1], split_args(text[begin + 1:finish]), pos


def arrays(text):
    masked = clean(text)
    for m in re.finditer(r"\b(StepInfo|GCE_CFC_StepInfo|SS_Info|DmaCmdParam)\s+(\w+)\s*\[\s*\]\s*=\s*\{", masked):
        begin = m.end() - 1
        finish = close_at(masked, begin)
        pos = begin + 1
        rows = []
        while pos < finish:
            if masked[pos] == "{":
                end = close_at(masked, pos)
                rows.append((split_args(masked[pos + 1:end]), pos))
                pos = end + 1
            else:
                pos += 1
        yield m[1], m[2], rows


def list_layers(root):
    root = Path(root)
    if not root.is_dir(): raise FileNotFoundError(str(root))
    found = {}
    for thread in ("ds", "ss"):
        for directory in (root / thread).glob("layer*"):
            m = re.fullmatch(r"layer(\d+)", directory.name)
            if m and directory.is_dir():
                n = int(m[1])
                entry = found.setdefault(n, {"number": n, "threads": [], "files": 0})
                entry["threads"].append(thread)
                entry["files"] += len(list(directory.glob("*.cpp"))) + len(list(directory.glob("*.h")))
    return sorted(found.values(), key=lambda x: x["number"])


def analyze_layer(root, layer):
    root = Path(root)
    if layer not in [x["number"] for x in list_layers(root)]:
        raise FileNotFoundError(f"Layer {layer} not found")
    result = {"schema_version": SCHEMA_VERSION, "layer": layer, "bases": [], "blocks": [],
              "mmu_events": [], "dma_commands": [], "steps": [], "sources": [], "warnings": [],
              "entrypoints": [], "sync": [], "main_calls": [], "profile": {
                  "name": "generated-ds-ss-v1", "table_slots": 32, "bank_bytes": 32768,
                  "access_arguments": "address, selection_mask, enable_value",
                  "time_semantics": "time_id is local sequence metadata; init is time_slot 0",
                  "evidence": "Generated calls and comments; cmd.h / hardware register definitions are not supplied. DMA mode 0/1 and address units follow this generator profile."}}
    events, dma, steps = result["mmu_events"], result["dma_commands"], result["steps"]
    def warn(code, message, src=None):
        result["warnings"].append({"code": code, "message": message, "source": src})
    files = []
    for thread in ("ds", "ss"):
        directory = root / thread / f"layer{layer}"
        for p in sorted(directory.glob("*")):
            if p.suffix not in (".cpp", ".h", ".hpp"): continue
            text = p.read_text(encoding="utf-8", errors="replace")
            path = p.relative_to(root).as_posix()
            files.append((thread, p, path, text))
            result["sources"].append({"file": path, "lines": text.count("\n") + 1})
    main_text = {thread: next((t for th, p, _, t in files if th == thread and p.stem == f"{thread}_layer{layer}"), "") for thread in ("ds", "ss")}
    for thread, text in main_text.items():
        if not text:
            warn("missing_entrypoint", f"{thread.upper()} layer{layer} main source is absent; this layer is incomplete in this workspace")

    def context(thread, block, src, semaphores=None, time=0, phase="schedule"):
        return {"thread": thread, "block": block, "source": src, "semaphores": semaphores or [], "time_id": time, "phase": phase}

    def mmu(kind, addr, mask_expr, value_expr, ctx, suffix=""):
        master = re.search(r"BASE_MMU_(\w+)", addr)
        config = re.search(r"OFFSET_MMU_CONFIG([0-8])\b", addr)
        mask, value = integer(mask_expr), integer(value_expr)
        if not master or not config or mask is None or value is None:
            warn("unresolved_mmu", f"Cannot decode MMU: {addr}, {mask_expr}, {value_expr}", ctx["source"])
            return
        config = int(config[1])
        if (kind == "table" and config > 6) or (kind == "access" and config < 7):
            warn("invalid_config", f"{kind} with CONFIG{config}", ctx["source"])
            return
        changes = []
        for bit in range(5 if kind == "table" else 16):
            va = config * 5 + bit if kind == "table" else (config - 7) * 16 + bit
            if mask & (1 << bit) and va < 32:
                changes.append({"va": va, "bank": ((value >> (5 * bit)) & 31) if kind == "table" else None,
                                "enabled": bool(value & (1 << bit)) if kind == "access" else None})
        if mask < 0 or mask >> (min(5, 32 - config * 5) if kind == "table" else 16):
            warn("mask_out_of_range", f"CONFIG{config} mask {hex(mask)} exceeds valid slots", ctx["source"])
        events.append({**ctx, "id": f"mmu-{len(events)}{suffix}", "kind": kind, "master": master[1], "config": config,
                       "mask": mask, "value": value, "changes": changes, "raw_arguments": [addr, mask_expr, value_expr]})

    def add_dma(args, ctx, comment, selector=None, parameter_source=None):
        if len(args) not in (13, 14):
            warn("invalid_dma", f"Expected 13/14 DMA arguments, got {len(args)}", ctx["source"])
            return
        raw = dict(zip(DMA_FIELDS, args))
        values = {k: integer(v) for k, v in raw.items()}
        gpr_match = re.search(r"gpr(\d+)", args[0])
        gpr = values.get("gpr") if selector else int(gpr_match[1]) if gpr_match else None
        base_match = re.search(r"\b(\w+_base)\b", args[0])
        base_name = {"DMA_ADDR_BASE_OF0": "of0_base", "DMA_ADDR_BASE_OF1": "of1_base", "DMA_ADDR_BASE_IF0": "ft0_base",
                     "DMA_ADDR_BASE_IF1": "ft1_base", "DMA_ADDR_BASE_WT": "wt_base"}.get(selector) if selector else base_match[1] if base_match else None
        base = next((b["value"] for b in result["bases"] if b["name"] == base_name), None)
        offset = values["ddr_addr"] if selector else integer(re.sub(r"hcr_reg\s*->\s*gpr\d+\s*\*\s*4|\b\w+_base\b", "0", args[0]))
        mode = values["mode"]
        direction = {0: "DDR → TCM", 1: "TCM → DDR"}.get(mode, "Unknown")
        role_m = re.search(r"role(?:_tag)?\s*[:=]\s*'?([\w]+)", comment)
        shape_m = re.search(r"\b\d+(?:\s+x\s+\d+){1,}\b", comment)
        master_m = re.search(r"master_short='([^']+)'", comment)
        map_m = re.search(r"['\"](DMA_\w+)['\"]\s*:\s*(\d+)", comment)
        master = f"DMA_{master_m[1]}" if master_m else map_m[1] if map_m else None
        va_m = re.search(r"va_index=(\d+)", comment)
        va = int(va_m[1]) if va_m else int(map_m[2]) if map_m else None
        sid_m = re.search(r"sema_id\s*[:=]\s*(\d+)", comment)
        bit_m = re.search(r"sema_bit\s*([:=])\s*(0x[\da-fA-F]+|\d+)", comment)
        sid = int(sid_m[1]) if sid_m else None
        sema_mask = None
        if bit_m:
            bit = integer(bit_m[2])
            sema_mask = (1 << bit) if bit_m[1] == "=" and bit is not None and 0 <= bit < 32 else bit if bit_m[1] == ":" else None
        if not master or va is None or sid is None or sema_mask is None:
            warn("dma_metadata_missing", "DMA master/VA/completion metadata incomplete; packed mmu_sema retained", ctx["source"])
        if mode not in (0, 1): warn("dma_mode_unknown", f"Unknown DMA mode: {raw['mode']}", ctx["source"])
        # Only the flat form is present in this corpus. Do not invent strided byte counts.
        flat = values["wh"] == 0 and all(values[k] == 0 for k in ("ddr_st0", "ddr_st1", "tcm_st0", "tcm_st1"))
        count = values["c"] + 1 if flat and values["c"] is not None else None
        expr = f"gpr{gpr} × 4 + {base_name or 'UNKNOWN_BASE'} + {args[0]}" if selector else args[0]
        dma.append({**ctx, "id": f"dma-{len(dma)}", "role": role_m[1] if role_m else "unknown", "direction": direction,
                    "master": master, "va": va, "bank": None, "ddr_expression": expr, "gpr": gpr, "base_name": base_name,
                    "base_value": base, "ddr_offset": offset, "tcm_address": values["tcm_addr"], "bytes": count,
                    "shape": [int(s) for s in re.split(r"\s*x\s*", shape_m[0])] if shape_m else [],
                    "completion": {"id": sid, "mask": sema_mask, "evidence": "generator comment"},
                    "values": values, "raw_arguments": raw, "parameter_source": parameter_source,
                    "mapping_evidence": "generator comment master/VA + reconstructed MMU table"})

    # Base assignments first, so commands from any file can resolve static offsets.
    for thread, p, path, text in files:
        if p.stem != f"{thread}_layer{layer}": continue
        for m in re.finditer(r"\b(\w+_base)\s*=\s*([^;]+);", clean(text)):
            result["bases"].append({"name": m[1], "expression": m[2].strip(), "value": integer(m[2]), "source": source(text, path, m.start())})
        main_functions = [(name, a, b) for name, a, b in functions(text) if name == p.stem]
        for name, a, b in main_functions:
            result["entrypoints"].append({"thread": thread, "name": name, "source": source(text, path, a)})
            for func, args, pos in calls(text, a, b):
                if func not in ("if", "while", "for", "sizeof", "switch"):
                    result["main_calls"].append({"thread": thread, "function": func, "arguments": args, "source": source(text, path, pos)})
                if func.startswith("semaphore_") or func == "mmu_access_clear":
                    result["sync"].append({"thread": thread, "function": func, "arguments": args, "source": source(text, path, pos)})

    for thread, p, path, text in files:
        block = re.sub(r"_layer\d+.*$", "", p.stem)
        is_main = p.stem == f"{thread}_layer{layer}"
        active = is_main or bool(re.search(rf"\b{re.escape(block)}_layer{layer}_(?:init|step)\s*\(", clean(main_text[thread])))
        if p.suffix == ".cpp" and not is_main:
            monitors = list(dict.fromkeys(re.findall(r"dscg_reg->(lsema_\w+)", clean(text))))
            result["blocks"].append({"name": block, "thread": thread, "used": active, "source": source(text, path, 0),
                                     "init": f"{block}_layer{layer}_init", "step": f"{block}_layer{layer}_step", "monitors": monitors,
                                     "register_calls": [{"function": f, "arguments": a, "source": source(text, path, pos)}
                                                        for _, start, end in functions(text) for f, a, pos in calls(text, start, end)
                                                        if re.match(r"(?:tm_reg_|ce_|cfc_|pve_|tcm_)", f)]})
        for name, start, end in functions(text):
            if re.search(r"_mmu_ini(?:t|nt)$", name) and re.search(rf"\b{re.escape(name)}\s*\(", clean(main_text[thread])):
                for func, args, pos in calls(text, start, end):
                    if func in ("mmu_table_update", "mmu_access_ctrl") and len(args) == 3:
                        mmu("table" if func == "mmu_table_update" else "access", *args,
                            context(thread, "init", source(text, path, pos), phase="init"))
            if is_main and name == p.stem:
                for func, args, pos in calls(text, start, end):
                    if func == "dma_cmd":
                        src = source(text, path, pos)
                        add_dma(args, context(thread, "initial_dma", src, phase="init"), src["text"])
        if not active: continue
        parsed_arrays = list(arrays(text))
        pools = {name: rows for kind, name, rows in parsed_arrays if kind == "DmaCmdParam"}
        for kind, _, rows in parsed_arrays:
            if kind == "DmaCmdParam": continue
            if not rows and kind == "SS_Info":
                warn("empty_ss_schedule", "SS steps table is empty; no semaphore-triggered MMU actions are reconstructed", source(text, path, 0))
            for index, (args, pos) in enumerate(rows):
                src = source(text, path, pos)
                expected = {"SS_Info": 11, "StepInfo": 7, "GCE_CFC_StepInfo": 8}[kind]
                if len(args) != expected:
                    warn("invalid_step", f"{kind} expects {expected} fields, got {len(args)}", src)
                    continue
                if kind == "SS_Info":
                    conditions = [{"register": f"lsema[{args[0]}]", "op": "mask_all", "value": integer(args[1])}]
                    ctx = context(thread, "ss", src, conditions, integer(args[10]))
                    steps.append({**ctx, "id": f"step-{len(steps)}", "action": "SS_MMU_ENABLE", "index": index,
                                  "clears": [{"register": f"lsema[{args[i]}]", "mask": integer(args[i + 1])} for i in (6, 8) if integer(args[i]) != 255]})
                    for addr in args[2:4]:
                        if integer(addr) != 0: mmu("access", addr + " + " + args[4], args[5], args[5], ctx)
                else:
                    n = 2 if kind == "GCE_CFC_StepInfo" else 1
                    monitors = list(dict.fromkeys(re.findall(r"dscg_reg->(lsema_\w+)", clean(text))))
                    conditions = [{"register": monitors[i] if i < len(monitors) else f"thread_sema{i}", "op": ">=", "value": integer(args[i])} for i in range(n)]
                    ctx = context(thread, block, src, conditions, integer(args[-1]))
                    action, addr, mask, value, param = args[n:n + 5]
                    steps.append({**ctx, "id": f"step-{len(steps)}", "action": action, "index": index, "clears": []})
                    if action in ("ACT_MMU_CTRL", "ACT_MMU_TABLE_UPDATE", "ACT_DMA_MMU_CTRL"):
                        mmu("table" if action == "ACT_MMU_TABLE_UPDATE" else "access", addr, mask, value, ctx)
                        if action == "ACT_DMA_MMU_CTRL": mmu("access", addr, mask, mask, ctx, "-reenable")
                    elif action == "ACT_DMA_CMD":
                        ref = re.fullmatch(r"(\w+)\[(\d+)\]", param)
                        param_src = None
                        if ref and ref[1] in pools and int(ref[2]) < len(pools[ref[1]]):
                            fields, at = pools[ref[1]][int(ref[2])]
                            param_src = source(text, path, at)
                        elif param.startswith("{"):
                            fields = split_args(param[1:-1])
                        else:
                            warn("unresolved_dma_pool", param, src)
                            continue
                        add_dma(fields, ctx, src["text"] + " " + (param_src["text"] if param_src else ""), addr, param_src)
                    elif action != "ACT_NONE": warn("unknown_action", action, src)

    # Merge time-zero initialization; retain per-master 32 entries, including unknowns.
    tables = {master: [{"va": i, "bank": None, "enabled": None} for i in range(32)]
              for master in dict.fromkeys(e["master"] for e in events)}
    def apply(event, state):
        table = state.setdefault(event["master"], [{"va": i, "bank": None, "enabled": None} for i in range(32)])
        for change in event["changes"]:
            slot = table[change["va"]]
            change["previous_bank"] = slot["bank"]
            change["previous_enabled"] = slot["enabled"]
            if event["kind"] == "table": slot["bank"] = change["bank"]
            else:
                change["bank"] = slot["bank"]
                slot["enabled"] = change["enabled"]
    init_writers = {}
    for event in events:
        if event["phase"] == "init":
            for change in event["changes"]:
                key = (event["master"], change["va"], event["kind"])
                old = init_writers.get(key)
                field = "bank" if event["kind"] == "table" else "enabled"
                if old and old[0] != event["thread"] and old[1] != change[field]:
                    warn("init_race", f"DS/SS initialization conflicts: {key}", event["source"])
                init_writers[key] = (event["thread"], change[field])
            apply(event, tables)
    result["initial_tables"] = deepcopy(tables)
    # Each lane replays only its own source order. No invented global time ordering.
    lanes = {}
    for item in events + dma:
        if item["phase"] != "init": lanes.setdefault(f"{item['thread']}:{item['block']}", []).append(item)
    def map_dma(cmd, state):
        if cmd["master"] in state and cmd["va"] is not None and 0 <= cmd["va"] < 32:
            cmd["bank"] = state[cmd["master"]][cmd["va"]]["bank"]
        cmd["tcm_bank_offset"] = cmd["tcm_address"] % 32768 if cmd["tcm_address"] is not None else None
        cmd["address_va"] = cmd["tcm_address"] // 32768 if cmd["tcm_address"] is not None else None
        cmd["mapping_status"] = "annotated_va" if cmd["address_va"] == cmd["va"] else "address_va_conflict"
        cmd["tcm_physical_address"] = cmd["bank"] * 32768 + cmd["tcm_bank_offset"] if cmd["bank"] is not None and cmd["tcm_bank_offset"] is not None else None
        if cmd["mapping_status"] == "address_va_conflict":
            cmd["tcm_physical_address"] = None
            warn("dma_address_va_conflict", f"TCM address / 32KiB gives VA {cmd['address_va']}, generator comment gives VA {cmd['va']}; physical address remains unknown, BANK is the annotated-VA candidate", cmd["source"])
    for cmd in dma:
        if cmd["phase"] == "init": map_dma(cmd, tables)
    result["lane_final_tables"] = {}
    for lane, items in lanes.items():
        state = deepcopy(tables)
        for item in sorted(items, key=lambda e: e["source"]["line"]):
            if item["id"].startswith("mmu-"): apply(item, state)
            else: map_dma(item, state)
        result["lane_final_tables"][lane] = state
    writers = {}
    for event in events:
        if event["phase"] != "init" and event["kind"] == "table":
            writers.setdefault(event["master"], set()).add(event["block"])
    for master, blocks in writers.items():
        if len(blocks) > 1:
            warn("shared_table_writers", f"{master} updated by {sorted(blocks)}; lane state is not a global execution trace")
    for item in events + dma:
        if item["phase"] == "init": continue
        other_writers = writers.get(item["master"], set()) - {item["block"]}
        if other_writers:
            warn("cross_lane_mapping", f"{item['master']} mapping may be changed by {sorted(other_writers)}; shown BANK is lane-local", item["source"])
        bank_comment = re.search(r"\bbank:\s*(\d+)", item["source"]["text"])
        banks = [c["bank"] for c in item["changes"]] if "changes" in item else [item["bank"]]
        if bank_comment and any(bank is not None and bank != int(bank_comment[1]) for bank in banks):
            warn("bank_comment_mismatch", f"Comment BANK {bank_comment[1]} differs from lane-local decoded BANK {banks}; register values take precedence within the lane model", item["source"])
    # Candidate completion dependencies: bit containment, never a claim of global time.
    dependencies = []
    for step in steps:
        if step["thread"] != "ss": continue
        c = step["semaphores"][0]
        if not c["value"]: continue
        for cmd in dma:
            sema = cmd["completion"]
            if sema["id"] is not None and sema["mask"] and c["register"] == f"lsema[{sema['id']}]" and sema["mask"] & c["value"]:
                dependencies.append({"from": cmd["id"], "to": step["id"], "kind": "completion_candidate", "mask": sema["mask"] & c["value"]})
    result["dependencies"] = dependencies
    result["counts"] = {"blocks": sum(b["used"] for b in result["blocks"]), "mmu_events": len(events), "dma_commands": len(dma), "steps": len(steps), "masters": len(tables)}
    return result
