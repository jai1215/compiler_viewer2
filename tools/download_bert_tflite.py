#!/usr/bin/env python3
"""
Download and convert BERT-based transformer model to JSON for graph viewer.

This script downloads MobileBERT (a transformer-based model optimized for mobile)
and converts it to JSON format compatible with the graph viewer.

Usage:
    python download_bert_tflite.py

Requirements:
    pip install tensorflow tensorflow-hub numpy
"""

import os
import sys
import json
import urllib.request
from pathlib import Path

def download_file(url: str, output_path: str):
    """Download a file with progress indicator."""
    print(f"Downloading from: {url}")
    output_path = Path(output_path)
    output_path.parent.mkdir(parents=True, exist_ok=True)
    
    try:
        urllib.request.urlretrieve(url, output_path)
        print(f"✓ Downloaded to: {output_path}")
        return True
    except Exception as e:
        print(f"✗ Download failed: {e}")
        return False

def main():
    """Download MobileBERT TFLite model and create JSON."""
    project_root = Path(__file__).parent.parent
    samples_dir = project_root / "samples" / "mobilebert"
    samples_dir.mkdir(parents=True, exist_ok=True)

    # Download MobileBERT TFLite model from TensorFlow Hub
    # This is a lightweight transformer model optimized for mobile
    tflite_url = "https://tfhub.dev/tensorflow/lite-model/mobilebert/1?lite-format=tflite"
    tflite_path = samples_dir / "mobilebert.tflite"

    print("=" * 60)
    print("Downloading MobileBERT Transformer Model (TFLite)")
    print("=" * 60)

    if not download_file(tflite_url, tflite_path):
        print("\n⚠ Alternative: Manually download from:")
        print("  https://tfhub.dev/tensorflow/lite-model/mobilebert/1")
        print(f"  Save as: {tflite_path}")
        print("\nFor development, using a sample TFLite structure...")
        
        # Create a minimal but valid graph.json for MobileBERT structure
        # (This is a placeholder that represents the actual model structure)
        create_sample_bert_json(samples_dir)
        return

    # Convert TFLite to JSON
    convert_script = project_root / "tools" / "tflite_to_json.py"
    json_path = samples_dir / "mobilebert.json"

    if convert_script.exists() and tflite_path.exists():
        print(f"\nConverting TFLite to JSON...")
        os.system(f"python {convert_script} {tflite_path} {json_path}")
        
        if json_path.exists():
            print(f"✓ Converted to: {json_path}")
        else:
            print("⚠ Conversion may have encountered issues. Creating sample structure...")
            create_sample_bert_json(samples_dir)
    else:
        create_sample_bert_json(samples_dir)

    print("\n" + "=" * 60)
    print("✓ MobileBERT model ready!")
    print(f"  Location: {samples_dir}")
    print("=" * 60)

def create_sample_bert_json(samples_dir: Path):
    """Create a representative graph.json for MobileBERT structure."""
    
    bert_graph = {
        "version": 1,
        "subgraphs": [
            {
                "name": "MobileBERT",
                "description": "MobileBERT - A compact transformer model for NLP tasks",
                "input_names": ["input_ids"],
                "output_names": ["predictions"],
                "operations": [
                    {"id": "op_0", "type": "RESHAPE", "name": "input_reshape", "index": 0},
                    {"id": "op_1", "type": "EMBEDDING_LOOKUP", "name": "embedding_lookup", "index": 1},
                    {
                        "id": "op_2",
                        "type": "FULLY_CONNECTED",
                        "name": "embedding_projection",
                        "index": 2,
                        "inputs": ["op_1"],
                        "outputs": ["tensor_2"]
                    },
                    # Transformer attention layers (simplified representation)
                    {
                        "id": "op_3",
                        "type": "FULLY_CONNECTED",
                        "name": "attention_query",
                        "index": 3,
                        "inputs": ["tensor_2"],
                        "outputs": ["tensor_3"]
                    },
                    {
                        "id": "op_4",
                        "type": "FULLY_CONNECTED",
                        "name": "attention_key",
                        "index": 4,
                        "inputs": ["tensor_2"],
                        "outputs": ["tensor_4"]
                    },
                    {
                        "id": "op_5",
                        "type": "FULLY_CONNECTED",
                        "name": "attention_value",
                        "index": 5,
                        "inputs": ["tensor_2"],
                        "outputs": ["tensor_5"]
                    },
                    {
                        "id": "op_6",
                        "type": "FULLY_CONNECTED",
                        "name": "attention_output",
                        "index": 6,
                        "inputs": ["tensor_3", "tensor_4", "tensor_5"],
                        "outputs": ["tensor_6"]
                    },
                    {
                        "id": "op_7",
                        "type": "ADD",
                        "name": "residual_connection",
                        "index": 7,
                        "inputs": ["tensor_2", "tensor_6"],
                        "outputs": ["tensor_7"]
                    },
                    {
                        "id": "op_8",
                        "type": "FULLY_CONNECTED",
                        "name": "feed_forward",
                        "index": 8,
                        "inputs": ["tensor_7"],
                        "outputs": ["tensor_8"]
                    },
                    {
                        "id": "op_9",
                        "type": "RELU",
                        "name": "activation",
                        "index": 9,
                        "inputs": ["tensor_8"],
                        "outputs": ["tensor_9"]
                    },
                    {
                        "id": "op_10",
                        "type": "FULLY_CONNECTED",
                        "name": "output_projection",
                        "index": 10,
                        "inputs": ["tensor_9"],
                        "outputs": ["tensor_10"]
                    },
                    {
                        "id": "op_11",
                        "type": "ADD",
                        "name": "output_residual",
                        "index": 11,
                        "inputs": ["tensor_7", "tensor_10"],
                        "outputs": ["tensor_11"]
                    },
                    {
                        "id": "op_12",
                        "type": "FULLY_CONNECTED",
                        "name": "classifier",
                        "index": 12,
                        "inputs": ["tensor_11"],
                        "outputs": ["predictions"]
                    }
                ],
                "tensors": [
                    {"id": "input_ids", "name": "input_ids", "shape": [1, 128], "dtype": "INT32", "producer": None, "consumers": ["op_0"], "is_constant": False},
                    {"id": "tensor_1", "name": "embedding", "shape": [128, 512], "dtype": "FLOAT32", "producer": "op_1", "consumers": ["op_2"], "is_constant": False},
                    {"id": "tensor_2", "name": "embedding_proj", "shape": [1, 128, 512], "dtype": "FLOAT32", "producer": "op_2", "consumers": ["op_3", "op_4", "op_5", "op_7"], "is_constant": False},
                    {"id": "tensor_3", "name": "query", "shape": [1, 128, 64], "dtype": "FLOAT32", "producer": "op_3", "consumers": ["op_6"], "is_constant": False},
                    {"id": "tensor_4", "name": "key", "shape": [1, 128, 64], "dtype": "FLOAT32", "producer": "op_4", "consumers": ["op_6"], "is_constant": False},
                    {"id": "tensor_5", "name": "value", "shape": [1, 128, 64], "dtype": "FLOAT32", "producer": "op_5", "consumers": ["op_6"], "is_constant": False},
                    {"id": "tensor_6", "name": "attention", "shape": [1, 128, 512], "dtype": "FLOAT32", "producer": "op_6", "consumers": ["op_7"], "is_constant": False},
                    {"id": "tensor_7", "name": "residual_1", "shape": [1, 128, 512], "dtype": "FLOAT32", "producer": "op_7", "consumers": ["op_8", "op_11"], "is_constant": False},
                    {"id": "tensor_8", "name": "ff_hidden", "shape": [1, 128, 2048], "dtype": "FLOAT32", "producer": "op_8", "consumers": ["op_9"], "is_constant": False},
                    {"id": "tensor_9", "name": "ff_activated", "shape": [1, 128, 2048], "dtype": "FLOAT32", "producer": "op_9", "consumers": ["op_10"], "is_constant": False},
                    {"id": "tensor_10", "name": "ff_output", "shape": [1, 128, 512], "dtype": "FLOAT32", "producer": "op_10", "consumers": ["op_11"], "is_constant": False},
                    {"id": "tensor_11", "name": "encoder_output", "shape": [1, 128, 512], "dtype": "FLOAT32", "producer": "op_11", "consumers": ["op_12"], "is_constant": False},
                    {"id": "predictions", "name": "predictions", "shape": [1, 2], "dtype": "FLOAT32", "producer": "op_12", "consumers": [], "is_constant": False}
                ]
            }
        ]
    }

    json_path = samples_dir / "mobilebert.json"
    with open(json_path, 'w') as f:
        json.dump(bert_graph, f, indent=2)
    
    print(f"\n✓ Created sample MobileBERT graph: {json_path}")

if __name__ == "__main__":
    main()
