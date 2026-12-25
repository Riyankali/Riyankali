#!/usr/bin/env bash
# Supervises vLLM (background, loopback only) and the Gradio UI (foreground).
set -euo pipefail

VLLM_PORT="${VLLM_PORT:-8000}"
MODEL_ID="${MODEL_ID:-nvidia/NVIDIA-Nemotron-3-Nano-30B-A3B-FP8}"
SERVED_NAME="${OPENAI_MODEL:-nemotron}"
PARSER="${REASONING_PARSER_PLUGIN:-/opt/parsers/nano_v3_reasoning_parser.py}"

echo "[boot] vLLM: model=${MODEL_ID} port=${VLLM_PORT} served_name=${SERVED_NAME}"
echo "[boot] reasoning parser: ${PARSER}"

# VLLM_USE_FLASHINFER_MOE_FP8 is what NVIDIA's cookbook sets for the FP8 checkpoint.
VLLM_USE_FLASHINFER_MOE_FP8="${VLLM_USE_FLASHINFER_MOE_FP8:-1}" \
python3 -m vllm.entrypoints.openai.api_server \
  --model "${MODEL_ID}" \
  --served-model-name "${SERVED_NAME}" \
  --trust-remote-code \
  --host 127.0.0.1 \
  --port "${VLLM_PORT}" \
  --max-model-len "${MAX_MODEL_LEN:-32768}" \
  --max-num-seqs "${MAX_NUM_SEQS:-8}" \
  --gpu-memory-utilization "${GPU_MEM_UTIL:-0.92}" \
  --kv-cache-dtype fp8 \
  --enable-auto-tool-choice \
  --tool-call-parser qwen3_coder \
  --reasoning-parser-plugin "${PARSER}" \
  --reasoning-parser nano_v3 \
  >/tmp/vllm.log 2>&1 &
VLLM_PID=$!

# Wait for the OpenAI API to answer — the first boot also downloads ~31 GB of weights.
python3 - "${VLLM_PORT}" "${VLLM_PID}" <<'PY'
import os
import sys
import time
import urllib.request

port, pid = sys.argv[1], int(sys.argv[2])
url = f"http://127.0.0.1:{port}/v1/models"
deadline = time.time() + float(os.environ.get("VLLM_READY_TIMEOUT", 3600))
while time.time() < deadline:
    try:
        with urllib.request.urlopen(url, timeout=5) as resp:
            if resp.status == 200:
                print("[boot] vLLM is ready", flush=True)
                sys.exit(0)
    except Exception:
        pass
    try:
        os.kill(pid, 0)
    except OSError:
        print("[boot] vLLM exited before becoming ready — see /tmp/vllm.log", flush=True)
        sys.exit(1)
    time.sleep(5)
print("[boot] timed out waiting for vLLM", flush=True)
sys.exit(1)
PY

# Surface vLLM output in the Space log so failures are debuggable from the UI.
tail -n +1 -f /tmp/vllm.log &

echo "[boot] starting Gradio front end on ${GRADIO_SERVER_NAME:-0.0.0.0}:${GRADIO_SERVER_PORT:-7860}"
# PYTHONPATH isolates the UI's dependency set from vLLM's inside the same image.
PYTHONPATH="${UI_PYTHONPATH:-/opt/ui}" exec python3 /app/app.py
