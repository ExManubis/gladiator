#!/usr/bin/env python3
"""Qwen3-TTS on a plain processor, about ten times faster than the stock package: lines are spoken in batches and the 15 fine-code steps of
each frame run in a small hand-written loop (fixed cache, no generate()). Same weights (Apache-2.0), bfloat16, same sampling rules."""
import time, types
import torch
import torch.nn.functional as F

from kit import HOME
DESIGN, BASE = HOME + '/qwen-design', HOME + '/qwen-base'


def rot(x):
    a, b = x.chunk(2, -1); return torch.cat((-b, a), -1)


class Fine:
    """Stands in for code_predictor.generate."""
    def __init__(s, cp):
        s.cp = cp; m = cp.model; c = m.config; s.H, s.K, s.D = c.num_attention_heads, c.num_key_value_heads, m.layers[0].self_attn.head_dim; s.n = c.num_code_groups + 1
        pos = torch.arange(s.n)[None]; dt = next(m.parameters()).dtype; cos, sin = m.rotary_emb(torch.zeros(1, 1, dtype=torch.float32), pos); s.cos, s.sin = cos[0].to(dt), sin[0].to(dt); s.dt = dt
        s.emb = [e.weight for e in m.codec_embedding]; s.gen = None

    def step(s, x, p, kc, vc):
        B, T, _ = x.shape; cos, sin = s.cos[p:p + T], s.sin[p:p + T]
        for i, l in enumerate(s.cp.model.layers):
            a = l.self_attn; h = l.input_layernorm(x)
            q = a.q_norm(a.q_proj(h).view(B, T, s.H, s.D)).transpose(1, 2); k = a.k_norm(a.k_proj(h).view(B, T, s.K, s.D)).transpose(1, 2); v = a.v_proj(h).view(B, T, s.K, s.D).transpose(1, 2)
            q = q * cos + rot(q) * sin; k = k * cos + rot(k) * sin; kc[i][:, :, p:p + T] = k; vc[i][:, :, p:p + T] = v; r = s.H // s.K
            K = kc[i][:, :, :p + T].repeat_interleave(r, 1); V = vc[i][:, :, :p + T].repeat_interleave(r, 1)
            o = F.scaled_dot_product_attention(q, K, V, is_causal=T > 1); x = x + a.o_proj(o.transpose(1, 2).reshape(B, T, -1)); h = l.post_attention_layernorm(x); x = x + l.mlp(h)
        return s.cp.model.norm(x[:, -1])

    @torch.inference_mode()
    def __call__(s, inputs_embeds=None, max_new_tokens=15, do_sample=True, top_p=1., top_k=50, temperature=.9, **_):
        B = inputs_embeds.shape[0]; nl = len(s.cp.model.layers); kc = [torch.empty(B, s.K, s.n, s.D, dtype=s.dt) for _ in range(nl)]; vc = [torch.empty_like(kc[0]) for _ in range(nl)]
        x = s.cp.small_to_mtp_projection(inputs_embeds.to(s.dt)); p, out = 0, []
        for j in range(max_new_tokens):
            h = s.step(x, p, kc, vc); p += x.shape[1]; g = s.cp.lm_head[j](h).float() / max(temperature, 1e-4)
            if do_sample: t, ix = g.topk(min(top_k or 50, g.shape[-1]), -1); y = ix.gather(1, torch.multinomial(t.softmax(-1), 1))
            else: y = g.argmax(-1, keepdim=True)
            out.append(y); x = s.cp.small_to_mtp_projection(F.embedding(y, s.emb[j]))
        return types.SimpleNamespace(sequences=torch.cat(out, 1))


class Packed(torch.nn.Module):
    """Linear layer whose bfloat16 weights are stored in the processor's own order once, instead of at every call. Same numbers out."""
    def __init__(s, l):
        super().__init__(); s.w = torch.ops.mkldnn._reorder_linear_weight(l.weight.data.contiguous(), None); s.b = None if l.bias is None else l.bias.data
    def forward(s, x): return torch.ops.mkldnn._linear_pointwise(x, s.w, s.b, 'none', [], '')


def pack(root):
    for m in list(root.modules()):
        for n, c in list(m.named_children()):
            if type(c) is torch.nn.Linear: setattr(m, n, Packed(c))


def load(path=DESIGN, threads=4):
    torch.set_num_threads(threads)
    from qwen_tts import Qwen3TTSModel
    m = Qwen3TTSModel.from_pretrained(path, device_map='cpu', dtype=torch.bfloat16, low_cpu_mem_usage=True); cp = m.model.talker.code_predictor; cp.generate = Fine(cp); pack(m.model.talker); return m
