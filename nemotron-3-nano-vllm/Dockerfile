# Nemotron-3-Nano on vLLM — Docker Space
#
# One container, two processes:
#   1. vLLM serves nvidia/NVIDIA-Nemotron-3-Nano-30B-A3B-FP8 on 127.0.0.1:8000
#      with NVIDIA's own `nano_v3` reasoning parser, so the thinking trace arrives
#      in `delta.reasoning_content` instead of being glued onto `content`.
#   2. Gradio (app.py) proxies to it on 0.0.0.0:7860, where the Space routes traffic.
#
# Needs an FP8-capable GPU with >= 32 GB VRAM (L40S 48 GB, A100 80 GB, H100).
# Attach the hardware in the Space settings *before* the first boot.

FROM vllm/vllm-openai:latest

USER root
ENV DEBIAN_FRONTEND=noninteractive \
    PIP_NO_CACHE_DIR=1 \
    PYTHONUNBUFFERED=1

# Front-end deps go into an isolated --target dir, so Gradio's pins (fastapi,
# pydantic, huggingface_hub …) can never be resolved against vLLM's own pins.
# start.sh puts /opt/ui on PYTHONPATH for the Gradio process only.
RUN python3 -m pip install --no-cache-dir --target /opt/ui \
      "gradio==6.34.0" \
      "openai>=1.60.0" \
      "spaces>=0.2.0"

# NVIDIA ships the reasoning-parser plugin inside the model repo. Fetch it at
# build time so a runtime hiccup can't leave the server without a parser.
RUN mkdir -p /opt/parsers && python3 -c "\
from huggingface_hub import hf_hub_download; \
p = hf_hub_download('nvidia/NVIDIA-Nemotron-3-Nano-30B-A3B-FP8', 'nano_v3_reasoning_parser.py', local_dir='/opt/parsers'); \
print('reasoning parser ->', p)"

WORKDIR /app
COPY app.py /app/app.py
COPY start.sh /start.sh
RUN chmod +x /start.sh

# The Gradio front end talks to vLLM over loopback inside the container.
ENV SPACE_BACKEND=remote \
    OPENAI_BASE_URL=http://127.0.0.1:8000/v1 \
    OPENAI_API_KEY=EMPTY \
    OPENAI_MODEL=nemotron \
    MODEL_ID=nvidia/NVIDIA-Nemotron-3-Nano-30B-A3B-FP8 \
    UI_PYTHONPATH=/opt/ui \
    VLLM_PORT=8000 \
    MAX_MODEL_LEN=32768 \
    MAX_NUM_SEQS=8 \
    GPU_MEM_UTIL=0.92 \
    GRADIO_SERVER_NAME=0.0.0.0 \
    GRADIO_SERVER_PORT=7860

EXPOSE 7860

# Override the base image's `vllm serve` entrypoint: start.sh supervises both processes.
ENTRYPOINT ["/start.sh"]
