---
title: Nemotron-3-Nano-30B-A3B (vLLM)
emoji: 🟩
colorFrom: green
colorTo: gray
sdk: docker
app_port: 7860
startup_duration_timeout: 1h
short_description: vLLM Nemotron-3-Nano with live reasoning traces
---

# Nemotron-3-Nano-30B-A3B, served by vLLM

Same chat UI as `nemotron-3-nano-space`, but the model is served by
**vLLM** inside the container instead of being loaded with `transformers` on ZeroGPU.

Why bother:

- **Fused Mamba-2 / MoE kernels.** The checkpoint is a hybrid Mamba-2 + attention
  MoE; vLLM has real kernels for it, transformers' fallback path does not.
- **NVIDIA's own `nano_v3` reasoning parser.** The `thinking` trace comes back as
  `delta.reasoning_content` rather than raw `<think>…</think>` tokens, so streaming
  is clean on the first token.
- **Tool calling works** (`--tool-call-parser qwen3_coder`), and you can hit the
  Space's endpoint with any OpenAI client — not just this UI.
- **KV cache in FP8**, `--max-model-len 32768` by default (raise `MAX_MODEL_LEN`).

## Hardware (read first)

This Space is **not** free: it needs a dedicated GPU with at least 32 GB of VRAM
for the FP8 weights, plus room for the KV cache.

| GPU | Attach via | Notes |
|---|---|---|
| L40S 48 GB | `hf spaces settings <ns>/nemotron-3-nano-vllm --hardware l40s` | cheapest that fits comfortably |
| A100 80 GB | `… --hardware a100-large` | more headroom for long context |
| H100 80 GB | `… --hardware h100` | NVIDIA's reference target |

Run `hf spaces hardware` for the current ids and hourly prices — the ids above
change occasionally, and billing is by the hour while the Space sleeps or not
(depending on your plan's sleep settings).

## How it boots

`start.sh` starts `vllm serve` on `127.0.0.1:8000`, waits for `/v1/models` to
answer (first boot also downloads ~31 GB of weights, so give it minutes), then
starts the Gradio front end on `0.0.0.0:7860` and tails the vLLM log into the
Space log. If vLLM dies during start-up, the container exits with the reason
rather than serving a broken UI.

The front end is `app.py` from `nemotron-3-nano-space`, unchanged; it runs in
`SPACE_BACKEND=remote` mode and its dependencies live in an isolated
`/opt/ui` tree (`PYTHONPATH`) so Gradio's pins can never fight vLLM's.

## Environment

| Variable | Default | Meaning |
|---|---|---|
| `MODEL_ID` | `nvidia/NVIDIA-Nemotron-3-Nano-30B-A3B-FP8` | checkpoint to serve |
| `OPENAI_MODEL` | `nemotron` | served model name (used by the UI) |
| `MAX_MODEL_LEN` | `32768` | context window; the model supports up to 1M (`VLLM_ALLOW_LONG_MAX_MODEL_LEN=1`) |
| `MAX_NUM_SEQS` | `8` | concurrent sequences |
| `GPU_MEM_UTIL` | `0.92` | vLLM `--gpu-memory-utilization` |
| `VLLM_USE_FLASHINFER_MOE_FP8` | `1` | FlashInfer FP8 MoE backend (NVIDIA's recommendation) |

## Cost control

- Restarting the Space re-downloads the weights unless you mount persistent
  storage. Mount a bucket and point `HF_HOME` at it to keep the ~31 GB cache:
  `hf spaces volumes set <ns>/nemotron-3-nano-vllm -v hf://buckets/<ns>/<bucket>:/data`
  with `HF_HOME=/data/hf`.
- Set the Space to sleep when idle, and prefer the ZeroGPU variant for casual demos.

## Troubleshooting

- **`CUDA out of memory` during start-up** → lower `MAX_MODEL_LEN` to `16384`
  or `GPU_MEM_UTIL` to `0.85`.
- **Container exits immediately** → the Space log tails `/tmp/vllm.log`; the first
  traceback is the real one.
- **`latest` tag drift** → pin the base image, e.g.
  `FROM vllm/vllm-openai:v0.12.0`, once you know a tag that works for you.
  vLLM must be `>= 0.12.0` for this checkpoint.

## License

Model: NVIDIA Nemotron Open Model License · weights © NVIDIA. Demo code: MIT.
