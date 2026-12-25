# Nemotron-3-Nano Spaces

Two ready-to-deploy Hugging Face Spaces for
**[`nvidia/NVIDIA-Nemotron-3-Nano-30B-A3B-FP8`](https://huggingface.co/nvidia/NVIDIA-Nemotron-3-Nano-30B-A3B-FP8)**,
plus the chat UI they share.

The model is NVIDIA's 30B-parameter **hybrid Mamba-2 / Transformer Mixture-of-Experts**
(3.5B active params, 128 routed + 1 shared expert per MoE layer, 6 experts per token,
up to 1M-token context). It is a *reasoning* model: it emits a `<think>…</think>`
trace, then the answer. Both demos show the trace live and let you switch it off to
compare behaviour.

| Directory | Space SDK | Hardware | Cost | Best for |
|---|---|---|---|---|
| [`nemotron-3-nano-space/`](nemotron-3-nano-space) | Gradio | ZeroGPU (`zero-a10g`) | free (quota-based) | a demo anyone can click, no billing |
| [`nemotron-3-nano-vllm/`](nemotron-3-nano-vllm) | Docker + vLLM | dedicated GPU ≥ 32 GB (L40S / A100 / H100) | hourly | real throughput, fused Mamba kernels, tool calls, an OpenAI-compatible endpoint |

Both run the same `app.py`. It picks a backend from the environment:
`transformers` in-process (ZeroGPU variant) or any OpenAI-compatible endpoint
(`OPENAI_BASE_URL`, used by the vLLM variant and by any NIM/vLLM server you own).

## Deploy

Neither directory is a finished Space on the Hub yet — each one *is* a Space repo.
Create the Space, then push the directory into it.

```bash
# 0. once
pip install -U huggingface_hub
hf auth login                       # or: export HF_TOKEN=hf_...

# 1a. free ZeroGPU demo
hf repos create <your-ns>/nemotron-3-nano --type space --space-sdk gradio \
    --flavor zero-a10g --public --exist-ok

git clone https://huggingface.co/spaces/<your-ns>/nemotron-3-nano /tmp/space-a
cp nemotron-3-nano-space/{app.py,requirements.txt,README.md} /tmp/space-a/
cd /tmp/space-a && git add -A && git commit -m "Nemotron-3-Nano demo" && git push
```

```bash
# 1b. vLLM on a dedicated GPU (billed hourly)
hf repos create <your-ns>/nemotron-3-nano-vllm --type space --space-sdk docker \
    --public --exist-ok
hf spaces hardware                                  # find the GPU flavor id you want
hf spaces settings <your-ns>/nemotron-3-nano-vllm --hardware <flavor>

git clone https://huggingface.co/spaces/<your-ns>/nemotron-3-nano-vllm /tmp/space-b
cp nemotron-3-nano-vllm/{app.py,Dockerfile,start.sh,README.md} /tmp/space-b/
cd /tmp/space-b && git add -A && git commit -m "Nemotron-3-Nano vLLM demo" && git push
```

Or skip git entirely: `hf upload <your-ns>/nemotron-3-nano . --repo-type space`.

Then watch it come up:

```bash
hf spaces logs <your-ns>/nemotron-3-nano --follow     # add --build for build errors
hf spaces info <your-ns>/nemotron-3-nano --expand runtime
```

### Pointing the Gradio demo at an external endpoint

The Gradio Space flips to remote mode the moment a base URL is present — useful if
you already have a vLLM/NIM deployment and just want the UI:

```bash
hf spaces secrets set <your-ns>/nemotron-3-nano \
    OPENAI_BASE_URL=https://your-endpoint/v1 \
    OPENAI_API_KEY=hf_... \
    OPENAI_MODEL=<served-model-name>
```

## What the demo does

- streaming chat, multi-turn (last 8 turns), Markdown answers
- reasoning trace in its own panel, parsed from either
  `delta.reasoning_content` (vLLM + `nano_v3` parser) **or** inline `<think>` markers
- **Reasoning** toggle → chat-template `enable_thinking`; on = `temp 1.0 / top_p 1.0`
  (NVIDIA's recommendation), off = greedy decoding
- temperature / top_p / max-new-tokens / system-prompt controls, four example prompts
- Stop + Clear, live status line (backend, model, latency)
- `apply_chat_template(truncate_history_thinking=True)` so old traces don't pile up
- launched with `mcp_server=True` — the Space is also an MCP tool

## Verification status

What was checked in this repo before handing it over:

- `app.py` imports and builds the whole Gradio 6.34 UI (both Space directories).
- The remote path was smoke-tested end-to-end against a fake OpenAI-compatible
  streaming server: separated `reasoning_content`, inline `<think>` markers,
  `enable_thinking` off, multi-turn history trimming, and endpoint failures all
  behave (trace split, error surfaced in chat + status line).
- `start.sh` passes `bash -n`; the Dockerfile is static-only checked.

Re-run the UI smoke test without a GPU (uses [`tools/fake_openai_server.py`](tools/fake_openai_server.py)):

```bash
python tools/fake_openai_server.py &
SPACE_BACKEND=remote OPENAI_BASE_URL=http://127.0.0.1:8123/v1 \
  python nemotron-3-nano-space/app.py        # http://127.0.0.1:7860
```

What could **not** be checked here, and will only be proven on first boot:

- the 30B checkpoint loading with `transformers==4.57.3` / bitsandbytes on ZeroGPU
  (no GPU in the sandbox, and `huggingface.co` is not reachable from it);
- the vLLM image build and start-up (no access to a container registry).

Expect one or two iterations on the Space itself — that is where the real
environment lives. `nemotron-3-nano-space/README.md` documents the knobs to turn
(`LOCAL_QUANT`, `ZEROGPU_SIZE`, `GPU_SECONDS`) when something doesn't fit.

## Model facts

- FP8 (E4M3) post-training quantization via NVIDIA Model Optimizer; attention and
  the Mamba layers feeding attention stay BF16.
- Recommended sampling: `temperature=1.0, top_p=1.0` with reasoning on;
  `temperature=0.6, top_p=0.95` for tool calling; greedy with reasoning off.
- Languages: English, Spanish, French, German, Japanese, Italian.
- Paper: [arXiv:2512.20848](https://arxiv.org/abs/2512.20848) ·
  [model card](https://huggingface.co/nvidia/NVIDIA-Nemotron-3-Nano-30B-A3B-FP8) ·
  NVIDIA Nemotron Open Model License.
