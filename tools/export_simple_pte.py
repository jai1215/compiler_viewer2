import torch
import torch.nn as nn
from executorch.exir import to_edge
from torch.export import export
import os

class SimpleModel(nn.Module):
    def __init__(self):
        super(SimpleModel, self).__init__()
        self.conv = nn.Conv2d(3, 16, kernel_size=3, padding=1)
        self.relu = nn.ReLU()
        self.linear = nn.Linear(16 * 32 * 32, 10)

    def forward(self, x):
        h = self.conv(x)
        h = self.relu(h)
        h = torch.flatten(h, 1)
        out = self.linear(h)
        return out

def export_model():
    model = SimpleModel()
    model.eval()
    
    # Define dummy input
    example_inputs = (torch.randn(1, 3, 32, 32),)
    
    print("Step 1: Exporting PyTorch model to ATen Dialect...")
    aten_dialect = export(model, example_inputs)
    
    print("Step 2: Converting to Edge Program...")
    edge_program = to_edge(aten_dialect)
    
    print("Step 3: Creating ExecuTorch Program...")
    executorch_program = edge_program.to_executorch()
    
    output_dir = "samples/executorch"
    os.makedirs(output_dir, exist_ok=True)
    output_path = os.path.join(output_dir, "simple_model.pte")
    
    print(f"Step 4: Writing .pte file to {output_path}...")
    with open(output_path, "wb") as f:
        f.write(executorch_program.buffer)
        
    print("Successfully exported simple_model.pte!")

if __name__ == "__main__":
    export_model()
