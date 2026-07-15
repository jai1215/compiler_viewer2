import torch
import torch.nn as nn
import torch.nn.functional as F
from executorch.exir import to_edge
from torch.export import export
import os

class AttentionModel(nn.Module):
    def __init__(self, embed_dim):
        super(AttentionModel, self).__init__()
        self.q_proj = nn.Linear(embed_dim, embed_dim)
        self.k_proj = nn.Linear(embed_dim, embed_dim)
        self.v_proj = nn.Linear(embed_dim, embed_dim)
        self.out_proj = nn.Linear(embed_dim, embed_dim)
        self.embed_dim = embed_dim

    def forward(self, x):
        # Input shape: [1, seq_len, embed_dim]
        # Project queries, keys, values
        q = self.q_proj(x)
        k = self.k_proj(x)
        v = self.v_proj(x)
        
        # Scaled dot-product attention
        # scaled_dot_product_attention usually decomposes or exports nicely
        attn_out = F.scaled_dot_product_attention(q, k, v)
        
        out = self.out_proj(attn_out)
        return out

def export_attention_model():
    embed_dim = 64
    seq_len = 16
    model = AttentionModel(embed_dim)
    model.eval()
    
    # Define dummy input [batch_size=1, seq_len=16, embed_dim=64]
    example_inputs = (torch.randn(1, seq_len, embed_dim),)
    
    print("Step 1: Exporting Attention model to ATen Dialect...")
    aten_dialect = export(model, example_inputs)
    
    print("Step 2: Converting to Edge Program...")
    edge_program = to_edge(aten_dialect)
    
    print("Step 3: Creating ExecuTorch Program...")
    executorch_program = edge_program.to_executorch()
    
    output_dir = "samples/executorch"
    os.makedirs(output_dir, exist_ok=True)
    output_path = os.path.join(output_dir, "attention_model.pte")
    
    print(f"Step 4: Writing .pte file to {output_path}...")
    with open(output_path, "wb") as f:
        f.write(executorch_program.buffer)
        
    print("Successfully exported attention_model.pte!")

if __name__ == "__main__":
    export_attention_model()
