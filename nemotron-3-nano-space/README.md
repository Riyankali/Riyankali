---
title: Nemotron-3-Nano-30B-A3B
emoji: 🟩
colorFrom: green
colorTo: gray
sdk: gradio
sdk_version: 6.34.0
app_file: app.py
python_version: "3.12"
startup_duration_timeout: 1h
short_description: Chat with Nemotron-3-Nano-30B-A3B, reasoning traces
---

# Nemotron-3-Nano-30B-A3B

A chat demo for [`nvidia/NVIDIA-Nemotron-3-Nano-30B-A3B-FP8`](https://huggingface.co/nvidia/NVIDIA-Nemotron-3-Nano-30B-A3B-FP8)
— NVIDIA's 30B-parameter **hybrid Mamba-2 / Transformer Mixture-of-Experts** model
(3.5B active parameters, 128+1 experts, 6 experts per token, 1M-token context).

The model answers in two phases: an optional **reasoning trace** wrapped in
`<think>…</think>`, then the final answer. This Space shows you both — the trace
streams into its own panel, so you can compare *reasoning on* vs *reasoning off*
on the same prompt.

## What the demo does

- **Streaming chat** with multi-turn history (last 8 turns are sent).
- **Reasoning toggle** — drives the chat template's `enable_thinking` flag.
  On: `temperature=1.0, top_p=1.0` (NVIDIA's recommendation). Off: greedy decoding,
  answers only, faster and cheaper for easy prompts.
- **Reasoning trace panel** — the `<think>` stream, parsed out of the token stream.
- **Sampling controls** — temperature, top_p, max new tokens, system prompt.
- **History hygiene** — `truncate_history_thinking=True` is passed to
  `apply_chat_template`, so old traces don't bloat the context window at every turn.
- **MCP ready** — launched with `mcp_server=True`, so the Space doubles as an MCP tool.

## Two ways to run it

The app picks its backend from environment variables; nothing else changes.

| Mode | Trigger | Model lives |
|---|---|---|
| **local** (default here) | no `OPENAI_BASE_URL` | loaded in this Space with `transformers` |
| **remote** | `OPENAI_BASE_URL` is set | any OpenAI-compatible endpoint (vLLM, NIM, SGLang, this repo's `nemotron-3-nano-vllm` Space) |

### env / secrets

| Variable | Default | Meaning |
|---|---|---|
| `SPACE_BACKEND` | `auto` | `auto` \| `local` \| `remote` |
| `OPENAI_BASE_URL` | — | e.g. `http://localhost:8000/v1`; setting it flips to remote |
| `OPENAI_API_KEY` | `EMPTY` | key for that endpoint (a Space *secret*) |
| `OPENAI_MODEL` | the repo id | model name to request from the endpoint |
| `MODEL_ID` | `nvidia/NVIDIA-Nemotron-3-Nano-30B-A3B-FP8` | HF repo loaded in local mode |
| `LOCAL_QUANT` | `nf4` | `nf4` \| `int8` \| `none` (native FP8, needs the full card) |
| `ZEROGPU_SIZE` | `large`, or `xlarge` when `LOCAL_QUANT=none` | ZeroGPU slice |
| `GPU_SECONDS` | `180` | cap on per-request reserved GPU time |

## Hardware notes (read this before you file a bug)

**Default: ZeroGPU (`zero-a10g`), 4-bit NF4.** A 30B FP8 checkpoint does not fit
comfortably in the 48 GB MIG slice together with its working memory, and ZeroGPU
re-streams the weights into VRAM on every cold worker, so a smaller footprint is
what makes the demo usable. Expect a slow *first* request per worker (weight
streaming) and fast follow-ups while the worker stays warm.

To run the checkpoint at native FP8 instead, set `LOCAL_QUANT=none` and
`ZEROGPU_SIZE=xlarge` (full 96 GB card, 2× quota per second, longer queue waits).

Mamba-2 layers are the other caveat: without the compiled `mamba_ssm` /
`causal_conv1d` kernels — which can't be built at Space build time, there is no GPU
then — the hybrid layers run through transformers' pure-PyTorch path. That costs
throughput, not correctness. If your own deployment has a matching GPU, use the
Docker + vLLM variant in this repo instead: vLLM ships fused Mamba kernels and the
official `nano_v3` reasoning parser.

## Extending

```python
# app.py — swap in your own system prompt / examples
EXAMPLES = [ ... ]
DEFAULT_SYSTEM = "..."
```

Requests go through `_run_chat`, which is the function ZeroGPU reserves GPU time
for; `duration` comes from `_estimate_duration` (45 s overhead + 0.12 s/token,
capped by `GPU_SECONDS`). Measure real latencies and retune that before you raise
the default `max_new_tokens`.

## License & attribution

Model: NVIDIA Nemotron Open Model License · weights © NVIDIA.
Demo code in this Space: MIT.
