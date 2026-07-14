"""
Convert extracted MobileNet TFLite to graph.json for initial testing.
Also tries to find and convert ResNet-50 if available.
"""
import sys
import os
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from tflite_to_json import convert

# MobileNet (for initial testing)
mobilenet_tflite = "samples/resnet50/extracted/mobilenet_v1_1.0_224_quant.tflite"
mobilenet_out = "samples/resnet50/graph.json"

if os.path.exists(mobilenet_tflite):
    print("=== Converting MobileNet V1 (as placeholder) ===")
    convert(mobilenet_tflite, mobilenet_out)
else:
    print(f"File not found: {mobilenet_tflite}")
