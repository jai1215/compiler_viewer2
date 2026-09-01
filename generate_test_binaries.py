import os
import math
import struct
from pathlib import Path

OUTPUT_DIR = Path(__file__).parent / "samples" / "tensor_tests"
OUTPUT_DIR.mkdir(parents=True, exist_ok=True)

def generate_test_files():
    print(f"Generating test tensor binaries in: {OUTPUT_DIR.resolve()}")
    
    # 1. Identical Tensor (int8, [1, 16, 28, 28] = 12544 bytes)
    shape1 = [1, 16, 28, 28]
    count1 = math.prod(shape1)
    bytes1_a = bytearray(count1)
    bytes1_b = bytearray(count1)
    for i in range(count1):
        v = int(math.sin(i * 0.05) * 60 + (i % 30) - 15) & 0xFF
        bytes1_a[i] = v
        bytes1_b[i] = v
    (OUTPUT_DIR / "set1_identical_ref.bin").write_bytes(bytes1_a)
    (OUTPUT_DIR / "set1_identical_target.bin").write_bytes(bytes1_b)
    print("  [1] set1_identical_ref.bin & target.bin generated (int8, [1, 16, 28, 28])")

    # 2. Quantization Tolerance (+-1, +-2) (int8, [1, 32, 14, 14] = 6272 bytes)
    shape2 = [1, 32, 14, 14]
    count2 = math.prod(shape2)
    bytes2_a = bytearray(count2)
    bytes2_b = bytearray(count2)
    for i in range(count2):
        base = int(math.sin(i * 0.08) * 80)
        rand = math.sin(i * 997.1)
        noise = 0
        if rand > 0.6: noise = 1
        elif rand > 0.4: noise = -1
        elif rand > 0.3: noise = 2
        elif rand > 0.2: noise = -2
        
        val_a = max(-128, min(127, base))
        val_b = max(-128, min(127, base + noise))
        bytes2_a[i] = val_a & 0xFF
        bytes2_b[i] = val_b & 0xFF
    (OUTPUT_DIR / "set2_quant_ref.bin").write_bytes(bytes2_a)
    (OUTPUT_DIR / "set2_quant_target.bin").write_bytes(bytes2_b)
    print("  [2] set2_quant_ref.bin & target.bin generated (int8, [1, 32, 14, 14])")

    # 3. Channel Outlier (int8, [1, 8, 32, 32] = 8192 bytes)
    shape3 = [1, 8, 32, 32]
    count3 = math.prod(shape3)
    spatial3 = shape3[2] * shape3[3]
    bytes3_a = bytearray(count3)
    bytes3_b = bytearray(count3)
    for i in range(count3):
        c = (i // spatial3) % shape3[1]
        base = int(math.cos(i * 0.02) * 50)
        bytes3_a[i] = base & 0xFF
        if c == 3 or c == 7: # Corrupt channel 3 & 7
            corrupted = int(math.sin(i * 0.1) * 120)
            bytes3_b[i] = corrupted & 0xFF
        else:
            bytes3_b[i] = base & 0xFF
    (OUTPUT_DIR / "set3_channel_ref.bin").write_bytes(bytes3_a)
    (OUTPUT_DIR / "set3_channel_target.bin").write_bytes(bytes3_b)
    print("  [3] set3_channel_ref.bin & target.bin generated (int8, [1, 8, 32, 32])")

    # 4. Periodic Stride (int16, [1, 4, 32, 32] = 4096 elems = 8192 bytes)
    shape4 = [1, 4, 32, 32]
    count4 = math.prod(shape4)
    data4_a = []
    data4_b = []
    for i in range(count4):
        base = int(math.sin(i * 0.03) * 5000)
        data4_a.append(base)
        if i % 16 == 0:
            data4_b.append(base + 250)
        else:
            data4_b.append(base)
    bytes4_a = struct.pack(f"<{count4}h", *data4_a)
    bytes4_b = struct.pack(f"<{count4}h", *data4_b)
    (OUTPUT_DIR / "set4_stride_ref.bin").write_bytes(bytes4_a)
    (OUTPUT_DIR / "set4_stride_target.bin").write_bytes(bytes4_b)
    print("  [4] set4_stride_ref.bin & target.bin generated (int16, [1, 4, 32, 32])")

    # 5. Spatial Corner Block (float32, [1, 4, 16, 16] = 1024 elems = 4096 bytes)
    shape5 = [1, 4, 16, 16]
    count5 = math.prod(shape5)
    H, W = shape5[2], shape5[3]
    data5_a = []
    data5_b = []
    for i in range(count5):
        h = (i // W) % H
        w = i % W
        base = math.sin(i * 0.1) * 2.5
        data5_a.append(base)
        if h >= 10 and w >= 10:
            data5_b.append(base + 1.25)
        else:
            data5_b.append(base)
    bytes5_a = struct.pack(f"<{count5}f", *data5_a)
    bytes5_b = struct.pack(f"<{count5}f", *data5_b)
    (OUTPUT_DIR / "set5_spatial_ref.bin").write_bytes(bytes5_a)
    (OUTPUT_DIR / "set5_spatial_target.bin").write_bytes(bytes5_b)
    print("  [5] set5_spatial_ref.bin & target.bin generated (float32, [1, 4, 16, 16])")

    # 6. Packed int4 Tensor ([1, 16, 16, 16] = 4096 elems = 2048 bytes)
    shape6 = [1, 16, 16, 16]
    count6 = math.prod(shape6)
    byte_count6 = count6 // 2
    bytes6_a = bytearray(byte_count6)
    bytes6_b = bytearray(byte_count6)
    for b in range(byte_count6):
        low_a = (b % 7) & 0x0F
        high_a = ((b + 3) % 7) & 0x0F
        bytes6_a[b] = (high_a << 4) | low_a

        low_b = ((low_a + 1) & 0x0F) if (b % 2 == 0) else low_a
        high_b = high_a
        bytes6_b[b] = (high_b << 4) | low_b
    (OUTPUT_DIR / "set6_int4_ref.bin").write_bytes(bytes6_a)
    (OUTPUT_DIR / "set6_int4_target.bin").write_bytes(bytes6_b)
    print("  [6] set6_int4_ref.bin & target.bin generated (int4, [1, 16, 16, 16])")

    # 7. BFloat16 Precision ([1, 8, 16, 16] = 2048 elems = 4096 bytes)
    shape7 = [1, 8, 16, 16]
    count7 = math.prod(shape7)
    bytes7_a = bytearray(count7 * 2)
    bytes7_b = bytearray(count7 * 2)
    for i in range(count7):
        base_f = math.sin(i * 0.05) * 10.0
        # bfloat16 is upper 16 bits of float32
        packed_f = struct.pack(">f", base_f)
        bf_a = struct.unpack(">H", packed_f[:2])[0]
        
        if i % 7 == 0:
            packed_fb = struct.pack(">f", base_f + 0.15)
            bf_b = struct.unpack(">H", packed_fb[:2])[0]
        else:
            bf_b = bf_a
        
        struct.pack_into("<H", bytes7_a, i * 2, bf_a)
        struct.pack_into("<H", bytes7_b, i * 2, bf_b)
    (OUTPUT_DIR / "set7_bf16_ref.bin").write_bytes(bytes7_a)
    (OUTPUT_DIR / "set7_bf16_target.bin").write_bytes(bytes7_b)
    print("  [7] set7_bf16_ref.bin & target.bin generated (bfloat16, [1, 8, 16, 16])")

    print("\nAll test binary files successfully created!")

if __name__ == "__main__":
    generate_test_files()
