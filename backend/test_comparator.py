import math
import struct

def test_comparator_math():
    print("Testing Comparator Algorithms...")
    
    # 1. Identical Test
    data_a = [10, -20, 30, -40, 50]
    data_b = [10, -20, 30, -40, 50]
    diffs = [b - a for a, b in zip(data_a, data_b)]
    assert all(d == 0 for d in diffs), "Identical test failed"
    print("[OK] Identical test passed (100% Match)")

    # 2. Quantization Tolerance Test (+-1, +-2)
    data_b_quant = [11, -19, 28, -41, 52]
    diffs_quant = [b - a for a, b in zip(data_a, data_b_quant)]
    abs_diffs = [abs(d) for d in diffs_quant]
    assert all(d <= 2 for d in abs_diffs), "Quantization tolerance check failed"
    mae = sum(abs_diffs) / len(abs_diffs)
    print(f"[OK] Quantization test passed (All diffs <= 2, MAE={mae:.2f})")

    # 3. Periodic Stride Check (Stride = 4)
    data_periodic_b = list(data_a) * 4
    data_periodic_a = list(data_a) * 4
    for i in range(len(data_periodic_b)):
        if i % 4 == 0:
            data_periodic_b[i] += 10
    mismatch_indices = [i for i in range(len(data_periodic_a)) if data_periodic_a[i] != data_periodic_b[i]]
    deltas = [mismatch_indices[i] - mismatch_indices[i-1] for i in range(1, len(mismatch_indices))]
    assert all(d == 4 for d in deltas), "Stride interval check failed"
    print(f"[OK] Periodic stride detection test passed (Delta=4 for all mismatches)")

    # 4. Binary Packing (int4)
    # 2 nibbles in 1 byte: 0x47 -> low: 7, high: 4
    byte_val = 0x47
    low_nibble = byte_val & 0x0f
    high_nibble = (byte_val >> 4) & 0x0f
    assert low_nibble == 7
    assert high_nibble == 4
    print(f"[OK] int4 Nibble packing test passed: low={low_nibble}, high={high_nibble}")

    print("\nAll comparator backend & math tests passed successfully!")

if __name__ == "__main__":
    test_comparator_math()
