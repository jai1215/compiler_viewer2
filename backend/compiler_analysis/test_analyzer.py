"""Semantic regression tests; run from repo root with unittest."""
from pathlib import Path
from tempfile import TemporaryDirectory
import re
import unittest

from .analyzer import analyze_layer, integer, list_layers

ROOT = Path(__file__).resolve().parents[2] / "compiler_output3"


class AnalyzerTests(unittest.TestCase):
    def fixture(self, header="", steps="", ss="", dma="", kind="StepInfo", pool=""):
        temporary = TemporaryDirectory()
        self.addCleanup(temporary.cleanup)
        root = Path(temporary.name)
        ds = root / "ds" / "layer0"
        ds.mkdir(parents=True)
        (ds / "ds_layer0.cpp").write_text('''int ds_layer0() {
            ft0_base = 0x100; of0_base = 0x200;
            ds_layer0_mmu_init();
            ''' + dma + '''
            tm_layer0_init(); while (true) { tm_layer0_step(); }
        }''', encoding="utf-8")
        (ds / "ds_layer0_format.h").write_text("int ds_layer0_mmu_init() {\n" + header + "\n}", encoding="utf-8")
        (ds / "tm_layer0.cpp").write_text(pool + "\nstatic const " + kind + " tm_steps[] = {\n" + steps + '''\n};
            void tm_layer0_init() {}
            bool tm_layer0_step() {
              if (dscg_reg->lsema_w_ce0 < step.thread_sema0) return false;
              if (dscg_reg->lsema_w_ce1 < step.thread_sema1) return false;
            }
        ''', encoding="utf-8")
        if ss:
            path = root / "ss" / "layer0"
            path.mkdir(parents=True)
            (path / "ss_layer0.cpp").write_text(ss, encoding="utf-8")
        return analyze_layer(root, 0)

    def test_integer_never_executes_and_bounds_shifts(self):
        self.assertEqual(integer("(0xabcdefUL & 31) | (1 << 5)"), 47)
        self.assertEqual(integer("-15"), -15)
        self.assertIsNone(integer("__import__('os').system('bad')"))
        self.assertIsNone(integer("1 << 9999999999"))
        self.assertIsNone(integer("hcr_reg->gpr2"))

    def test_config6_only_two_slots_and_partial_mask(self):
        a = self.fixture(header="""
            mmu_table_update(BASE_MMU_TM_rw2 + OFFSET_MMU_CONFIG6, 0b11, 0x3e1);
            mmu_table_update(BASE_MMU_TM_rw2 + OFFSET_MMU_CONFIG6, 0b01, 7);
            mmu_access_ctrl(BASE_MMU_TM_rw2 + OFFSET_MMU_CONFIG8, (1 << 14), 0);
        """)
        slots = a["initial_tables"]["TM_rw2"]
        self.assertEqual(len(slots), 32)
        self.assertEqual([slots[i]["bank"] for i in (30, 31)], [7, 31])
        self.assertIs(slots[30]["enabled"], False)
        self.assertIsNone(slots[31]["enabled"])
        self.assertIsNone(slots[0]["bank"])

    def test_dynamic_mapping_source_order_not_time_id(self):
        a = self.fixture(header="mmu_table_update(BASE_MMU_DMA_w0 + OFFSET_MMU_CONFIG0, 1, 10);", steps="""
            { 2, ACT_MMU_TABLE_UPDATE, BASE_MMU_DMA_w0 + OFFSET_MMU_CONFIG0, 1, 19, {}, 90 },
            { 2, ACT_MMU_CTRL, BASE_MMU_DMA_w0 + OFFSET_MMU_CONFIG7, 1, 0, {}, 1 },
        """)
        event = next(e for e in a["mmu_events"] if e["kind"] == "access")
        self.assertEqual(event["changes"][0]["bank"], 19)
        self.assertIs(event["changes"][0]["enabled"], False)
        self.assertEqual(a["initial_tables"]["DMA_w0"][0]["bank"], 10)

    def test_dual_semaphore_and_ctrl_pulse(self):
        a = self.fixture(kind="GCE_CFC_StepInfo", steps="{ 3, 5, ACT_DMA_MMU_CTRL, BASE_MMU_DMA_w0 + OFFSET_MMU_CONFIG7, 1, 0, {}, 1 },")
        self.assertEqual([s["value"] for s in a["steps"][0]["semaphores"]], [3, 5])
        self.assertEqual([e["changes"][0]["enabled"] for e in a["mmu_events"]], [False, True])

    def test_ss_two_targets_and_clear_sentinel(self):
        a = self.fixture(ss="""
            static const SS_Info ss_steps[] = {
              {1, 3, BASE_MMU_CE0_r0, BASE_MMU_CE1_r0, OFFSET_MMU_CONFIG8, 1, 1, 3, 0xff, 0, 7},
            };
            int ss_layer0() {}
        """)
        self.assertEqual([e["master"] for e in a["mmu_events"]], ["CE0_r0", "CE1_r0"])
        self.assertTrue(all(e["changes"][0]["va"] == 16 for e in a["mmu_events"]))
        self.assertEqual(a["steps"][0]["clears"], [{"register": "lsema[1]", "mask": 3}])

    def test_comments_are_not_commands_and_unresolved_values_warn(self):
        a = self.fixture(header="""
          // mmu_table_update(BASE_MMU_FAKE + OFFSET_MMU_CONFIG0, 1, 31);
          /* mmu_access_ctrl(BASE_MMU_FAKE + OFFSET_MMU_CONFIG7, 1, 1); */
          mmu_table_update(BASE_MMU_TM_rw2 + OFFSET_MMU_CONFIG0, dynamic_value, 5);
        """)
        self.assertFalse(a["mmu_events"])
        self.assertIn("unresolved_mmu", [w["code"] for w in a["warnings"]])

    def test_dma_inline_and_parameter_pool_and_strides(self):
        param = "0x80, 0x20, 0, 15, 4, 8, 12, 16, 1, 0x04000021, 1, 9, 1, 4"
        a = self.fixture(pool=f"static const DmaCmdParam params[] = {{ {{ {param} }} }};", steps=f"""
          {{1, ACT_DMA_CMD, DMA_ADDR_BASE_OF0, 0, 0, params[0], 1}}, // role: OF0, sema_id: 2, sema_bit: 0x1, {{'DMA_r0': 0}}, 1 x 2 x 3 x 4
          {{2, ACT_DMA_CMD, DMA_ADDR_BASE_OF0, 0, 0, {{{param}}}, 2}}, // role: OF0, sema_id: 2, sema_bit: 0x1, {{'DMA_r0': 0}}, 1 x 2 x 3 x 4
        """)
        self.assertEqual(len(a["dma_commands"]), 2)
        for c in a["dma_commands"]:
            self.assertEqual(c["shape"], [1, 2, 3, 4])
            self.assertEqual(c["base_value"], 512)
            self.assertEqual(c["ddr_offset"], 128)
            self.assertEqual(c["gpr"], 4)
            self.assertEqual(c["values"]["tcm_st1"], 16)
            self.assertIsNone(c["bytes"])
        self.assertIsNotNone(a["dma_commands"][0]["parameter_source"])
        self.assertIsNone(a["dma_commands"][1]["parameter_source"])

    @unittest.skipUnless(ROOT.is_dir(), "Optional compiler_output3 corpus")
    def test_layer0_user_example_and_dma_bit_index(self):
        a = analyze_layer(ROOT, 0)
        event = next(e for e in a["mmu_events"] if e["block"] == "tm")
        self.assertEqual(event["semaphores"][0]["value"], 3)
        self.assertEqual(event["changes"][0]["bank"], 10)
        self.assertIs(event["changes"][0]["enabled"], False)
        c = a["dma_commands"][0]
        self.assertEqual((c["bank"], c["bytes"], c["completion"]["mask"]), (0, 32768, 1))
        self.assertEqual(c["shape"], [1, 768, 20, 20])
        self.assertEqual(a["dma_commands"][9]["completion"]["mask"], 512)
        self.assertEqual(len(a["dependencies"]), 10)

    @unittest.skipUnless(ROOT.is_dir(), "Optional compiler_output3 corpus")
    def test_corpus_coverage_and_comment_agreement(self):
        layers = list_layers(ROOT)
        self.assertEqual(len(layers), 39)
        total_steps = total_ss = total_dma = 0
        for layer in layers:
            a = analyze_layer(ROOT, layer["number"])
            n = layer["number"]
            source_rows = sum(len(re.findall(r"^\s*\{[^\n]*\bACT_", p.read_text(encoding="utf-8"), re.M)) for p in (ROOT / "ds" / f"layer{n}").glob("*.cpp"))
            self.assertEqual(sum(s["thread"] == "ds" for s in a["steps"]), source_rows, f"Layer {n} missing DS rows")
            total_steps += source_rows
            total_ss += sum(s["thread"] == "ss" for s in a["steps"])
            total_dma += len(a["dma_commands"])
            self.assertFalse([w for w in a["warnings"] if w["code"] not in ("missing_entrypoint", "empty_ss_schedule", "bank_comment_mismatch", "cross_lane_mapping", "dma_address_va_conflict")], f"Layer {n}: {a['warnings']}")
            for cmd in a["dma_commands"]:
                self.assertIsNotNone(cmd["bank"])
                self.assertIn(len(cmd["shape"]), (2, 4))
                self.assertIsNotNone(cmd["bytes"])
                bank = re.search(r"\bbank:\s*(\d+)", cmd["source"]["text"])
                if bank and cmd["bank"] != int(bank[1]):
                    self.assertTrue(any(w["code"] == "bank_comment_mismatch" and w["source"] == cmd["source"] for w in a["warnings"]))
        self.assertEqual((total_steps, total_ss, total_dma), (1157, 699, 699))

    @unittest.skipUnless(ROOT.is_dir(), "Optional compiler_output3 corpus")
    def test_ring_inconsistency_is_exposed_not_silently_corrected(self):
        a = analyze_layer(ROOT, 33)
        c = next(c for c in a["dma_commands"] if c["source"]["line"] == 167)
        self.assertEqual((c["va"], c["address_va"], c["bank"]), (0, 9, 20))
        self.assertIsNone(c["tcm_physical_address"])
        self.assertEqual(c["mapping_status"], "address_va_conflict")
        self.assertIn("bank_comment_mismatch", [w["code"] for w in a["warnings"]])


if __name__ == "__main__":
    unittest.main()
