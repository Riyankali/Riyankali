# Nemotron-3-Nano front end for the Docker + vLLM Space.
#
# This file is nemotron-3-nano-space/app.py verbatim, prefixed with this comment
# block. Keep them in sync:
#     cp nemotron-3-nano-space/app.py nemotron-3-nano-vllm/app.py
# In this Space SPACE_BACKEND=remote and OPENAI_BASE_URL points at the vLLM server
# started by start.sh, so the transformers / ZeroGPU code path never executes.

"""Nemotron-3-Nano-30B-A3B chat demo — Hugging Face Gradio Space.

Default deployment (free ZeroGPU): loads
    nvidia/NVIDIA-Nemotron-3-Nano-30B-A3B-FP8
locally with transformers, 4-bit quantized for ZeroGPU, and streams the model's
reasoning trace into its own panel.

Optional deployment (any OpenAI-compatible endpoint): if `OPENAI_BASE_URL` is set
(a vLLM server, NVIDIA NIM, SGLang, nemotron-3-nano-vllm Space, ...) the app skips
the local model entirely and proxies to that endpoint instead. This is how the
Docker/vLLM Space variant (`nemotron-3-nano-vllm/`) reuses this same UI.

Env vars
--------
SPACE_BACKEND      auto (default) | local | remote
OPENAI_BASE_URL    OpenAI-compatible base url, e.g. http://localhost:8000/v1
OPENAI_API_KEY     key for that endpoint ("EMPTY" is fine for local vLLM)
OPENAI_MODEL       model name to request (default: MODEL_ID below)
MODEL_ID           HF repo to load locally
LOCAL_QUANT        nf4 (default) | int8 | none   ("none" = native FP8, needs ~34 GB)
ZEROGPU_SIZE       large (default) | xlarge      (xlarge = full 96 GB card, 2x quota)
GPU_SECONDS        cap for a single generation's reserved GPU time (default 180)
"""

from __future__ import annotations

import os

# Must be set before torch initialises the caching allocator.
os.environ.setdefault("PYTORCH_CUDA_ALLOC_CONF", "expandable_segments:True")
os.environ.setdefault("TOKENIZERS_PARALLELISM", "false")

import spaces  # noqa: F401  # must be imported before torch / transformers

import threading
import time
from typing import Iterator, List, Optional, Tuple

import gradio as gr

MODEL_ID = os.getenv("MODEL_ID", "nvidia/NVIDIA-Nemotron-3-Nano-30B-A3B-FP8")
THINK_OPEN = "<think>"
THINK_CLOSE = "</think>"
TURN_END = "<|im_end|>"
MAX_HISTORY_TURNS = 8

DEFAULT_SYSTEM = (
    "You are a helpful, precise assistant. You reason carefully before answering "
    "and keep final answers concise and well formatted (Markdown is supported)."
)


# --------------------------------------------------------------------------- #
# Backend selection
# --------------------------------------------------------------------------- #
def _detect_backend() -> Tuple[str, str, str, str]:
    """Return (backend, base_url, api_key, remote_model)."""
    forced = os.getenv("SPACE_BACKEND", "auto").strip().lower()
    base = (os.getenv("OPENAI_BASE_URL") or os.getenv("OPENAI_API_BASE") or "").strip()
    key = (os.getenv("OPENAI_API_KEY") or "").strip()
    remote_model = os.getenv("OPENAI_MODEL", MODEL_ID).strip()

    if not base and os.getenv("NVIDIA_API_KEY"):
        base = "https://integrate.api.nvidia.com/v1"
        key = key or os.environ["NVIDIA_API_KEY"]

    if forced == "local":
        return "local", "", "", remote_model
    if forced == "remote":
        if not base:
            raise RuntimeError(
                "SPACE_BACKEND=remote requires OPENAI_BASE_URL (and usually OPENAI_API_KEY)."
            )
        return "remote", base.rstrip("/"), key or "EMPTY", remote_model
    if base:
        return "remote", base.rstrip("/"), key or "EMPTY", remote_model
    return "local", "", "", remote_model


BACKEND, REMOTE_BASE, REMOTE_KEY, REMOTE_MODEL = _detect_backend()

QUANT = os.getenv("LOCAL_QUANT", "nf4").strip().lower()
DEFAULT_SIZE = "xlarge" if QUANT == "none" else "large"
ZEROGPU_SIZE = os.getenv("ZEROGPU_SIZE", DEFAULT_SIZE).strip().lower()
GPU_SECONDS = int(os.getenv("GPU_SECONDS", "180"))

_tokenizer = None
_model = None
_MODEL_DESC = MODEL_ID


def _load_local_model() -> None:
    """Load tokenizer + model at module scope so ZeroGPU can pack/stream the weights."""
    global _tokenizer, _model, _MODEL_DESC
    import torch
    from transformers import AutoModelForCausalLM, AutoTokenizer

    print(f"[nemotron] loading {MODEL_ID} from HF (this happens once per Space boot)", flush=True)
    _tokenizer = AutoTokenizer.from_pretrained(MODEL_ID, trust_remote_code=True)

    common = dict(trust_remote_code=True, attn_implementation="sdpa")

    def build(quant: str):
        if quant == "nf4":
            from transformers import BitsAndBytesConfig

            bnb = BitsAndBytesConfig(
                load_in_4bit=True,
                bnb_4bit_quant_type="nf4",
                bnb_4bit_use_double_quant=True,
                bnb_4bit_compute_dtype=torch.bfloat16,
            )
            return AutoModelForCausalLM.from_pretrained(
                MODEL_ID,
                quantization_config=bnb,
                device_map="cuda",  # bnb's loader is ZeroGPU-aware
                torch_dtype=torch.bfloat16,
                **common,
            )
        if quant == "int8":
            from transformers import BitsAndBytesConfig

            return AutoModelForCausalLM.from_pretrained(
                MODEL_ID,
                quantization_config=BitsAndBytesConfig(load_in_8bit=True),
                device_map="cuda",
                **common,
            )
        # native checkpoint dtype (float8_e4m3fn) — needs the big slice
        return AutoModelForCausalLM.from_pretrained(
            MODEL_ID, torch_dtype="auto", **common
        ).to("cuda")

    try:
        _model = build(QUANT)
    except Exception as exc:  # noqa: BLE001
        # Nemotron-H is a Mamba-2 / MoE hybrid; without the compiled mamba kernels
        # transformers raises unless it is allowed to use its pure-torch path.
        msg = str(exc).lower()
        if "mamba" not in msg and "kernel" not in msg:
            raise
        print(f"[nemotron] retrying without fused mamba kernels ({exc!r})", flush=True)
        try:
            _model = build(QUANT)
        except Exception:  # noqa: BLE001
            _model = AutoModelForCausalLM.from_pretrained(
                MODEL_ID,
                torch_dtype="auto" if QUANT == "none" else torch.bfloat16,
                use_mamba_kernels=False,
                **common,
            )
            if QUANT != "none" and _model.device.type != "cuda":
                _model = _model.to("cuda")

    _model.eval()
    _MODEL_DESC = f"{MODEL_ID} ({QUANT})"
    print(
        f"[nemotron] ready: dtype={next(_model.parameters()).dtype} "
        f"device={_model.device} params={sum(p.numel() for p in _model.parameters())/1e9:.1f}B",
        flush=True,
    )


if BACKEND == "local":
    _load_local_model()


# --------------------------------------------------------------------------- #
# Reasoning-trace accumulator (works for both backends)
# --------------------------------------------------------------------------- #
class Trace:
    """Splits a stream into (reasoning, answer).

    Handles both shapes produced in the wild:
      * vLLM / NIM with the `nano_v3` reasoning parser -> separate `reasoning_content`
      * plain token streams -> one blob with inline <think>…</think>
    """

    def __init__(self, thinking_enabled: bool):
        self.thinking_enabled = thinking_enabled
        self.reasoning = ""
        self.answer = ""
        self._pending = ""
        self._closed = not thinking_enabled

    def push(self, content: Optional[str] = None, reasoning: Optional[str] = None):
        if reasoning:
            self.reasoning += reasoning
            self._closed = True
        if not content:
            return
        if self._closed:
            self.answer += content
            return
        self._pending += content
        if THINK_CLOSE in self._pending:
            head, _, tail = self._pending.partition(THINK_CLOSE)
            self.reasoning += head.replace(THINK_OPEN, "")
            self.answer += tail
            self._pending = ""
            self._closed = True

    def result(self) -> Tuple[str, str]:
        if self._pending:
            if self._closed:
                self.answer += self._pending
            else:
                self.reasoning += self._pending.replace(THINK_OPEN, "")
            self._pending = ""
        answer = self.answer
        for stop in (TURN_END, "<|im_start|>"):
            if stop in answer:
                answer = answer.split(stop)[0]
        answer = answer.lstrip()
        if answer.startswith(THINK_CLOSE):
            answer = answer[len(THINK_CLOSE) :].lstrip()
        return self.reasoning.strip(), answer.strip()


# --------------------------------------------------------------------------- #
# Streaming back ends
# --------------------------------------------------------------------------- #
def _local_stream(
    messages: List[dict], thinking: bool, temperature: float, top_p: float, max_new_tokens: int
) -> Iterator[Tuple[str, str]]:
    """Yield (content_chunk, reasoning_chunk) from the local transformers model."""
    from transformers import TextIteratorStreamer

    prompt = _tokenizer.apply_chat_template(
        messages,
        tokenize=False,
        add_generation_prompt=True,
        enable_thinking=bool(thinking),
        truncate_history_thinking=True,  # drop old traces, keep the newest turn's
    )
    enc = _tokenizer(prompt, return_tensors="pt", add_special_tokens=False).to("cuda")

    streamer = TextIteratorStreamer(
        _tokenizer, skip_prompt=True, skip_special_tokens=False, timeout=900.0
    )
    eos_ids = [_tokenizer.eos_token_id]
    im_end = _tokenizer.convert_tokens_to_ids(TURN_END)
    if isinstance(im_end, int) and im_end >= 0 and im_end not in eos_ids:
        eos_ids.append(im_end)

    gen_kwargs = dict(
        **enc,
        max_new_tokens=int(max_new_tokens),
        streamer=streamer,
        eos_token_id=eos_ids,
        pad_token_id=_tokenizer.pad_token_id or _tokenizer.eos_token_id,
    )
    if thinking:
        gen_kwargs.update(
            do_sample=True, temperature=max(0.01, float(temperature)), top_p=float(top_p)
        )
    else:
        # NVIDIA's card recommends greedy decoding when reasoning is off
        gen_kwargs.update(do_sample=False, num_beams=1)

    errors: List[BaseException] = []

    def run():
        try:
            _model.generate(**gen_kwargs)
        except BaseException as exc:  # noqa: BLE001
            errors.append(exc)
            streamer.end()

    threading.Thread(target=run, daemon=True).start()
    for chunk in streamer:
        if chunk:
            yield chunk, None
    if errors:
        raise errors[0]


_UNSUPPORTED_HINTS = (
    "chat_template",
    "extra body",
    "extra_body",
    "unexpected",
    "unknown",
    "unrecognized",
    "unsupported",
    "invalid_request_error",
)


def _iter_remote(client, body: dict):
    """Start a streaming completion, tolerating servers that reject unknown body fields."""
    try:
        return client.chat.completions.create(**body)
    except Exception as exc:  # noqa: BLE001
        text = f"{type(exc).__name__}: {exc}".lower()
        rejected_kwargs = any(hint in text for hint in _UNSUPPORTED_HINTS)
        if "extra_body" not in body or not rejected_kwargs:
            raise
        print(
            f"[nemotron] endpoint rejected chat_template_kwargs ({exc!r}); "
            "retrying without them — the reasoning toggle will be ignored",
            flush=True,
        )
        plain = {k: v for k, v in body.items() if k != "extra_body"}
        return client.chat.completions.create(**plain)


def _remote_stream(
    messages: List[dict], thinking: bool, temperature: float, top_p: float, max_new_tokens: int
) -> Iterator[Tuple[str, str]]:
    """Yield (content_chunk, reasoning_chunk) from an OpenAI-compatible endpoint."""
    from openai import OpenAI

    client = OpenAI(base_url=REMOTE_BASE, api_key=REMOTE_KEY, timeout=900.0)
    body = dict(
        model=REMOTE_MODEL,
        messages=messages,
        max_tokens=int(max_new_tokens),
        temperature=max(0.0, float(temperature)),
        top_p=float(top_p),
        stream=True,
        extra_body={"chat_template_kwargs": {"enable_thinking": bool(thinking)}},
    )
    for chunk in _iter_remote(client, body):
        if not getattr(chunk, "choices", None):
            continue
        delta = chunk.choices[0].delta
        reasoning = getattr(delta, "reasoning_content", None) or getattr(
            delta, "reasoning", None
        )
        content = getattr(delta, "content", None)
        if reasoning or content:
            yield content, reasoning


# --------------------------------------------------------------------------- #
# Chat handler
# --------------------------------------------------------------------------- #
def _estimate_duration(*args, **kwargs) -> int:
    """Reserve GPU time for a request: fixed overhead + per-token decode.

    ZeroGPU calls this with the handler's own arguments, positionally and in the
    order of the UI's input list (…, temperature, top_p, max_new_tokens, …).
    """
    tokens = kwargs.get("max_new_tokens")
    if tokens is None and len(args) > 5:
        tokens = args[5]
    try:
        tokens = float(tokens or 1024)
    except (TypeError, ValueError):
        tokens = 1024.0
    return int(min(GPU_SECONDS, 45 + 0.12 * tokens))


def _prepare_messages(history, message: str, system_prompt: str) -> List[dict]:
    msgs: List[dict] = []
    system_prompt = (system_prompt or "").strip()
    if system_prompt:
        msgs.append({"role": "system", "content": system_prompt})
    turns = [m for m in (history or []) if m.get("role") in ("user", "assistant")]
    for m in turns[-MAX_HISTORY_TURNS * 2 :]:
        content = m.get("content") or ""
        if isinstance(content, list):  # multimodal content parts -> plain text
            content = "".join(
                part.get("text", "") if isinstance(part, dict) else str(part) for part in content
            )
        if content:
            msgs.append({"role": m["role"], "content": content})
    msgs.append({"role": "user", "content": message})
    return msgs


def _status_line(extra: str = "") -> str:
    bits = [
        f"**backend:** `{BACKEND}`",
        f"**model:** `{_MODEL_DESC if BACKEND == 'local' else REMOTE_MODEL}`",
    ]
    if BACKEND == "remote":
        bits.append(f"**endpoint:** `{REMOTE_BASE}`")
    else:
        bits.append(f"**zero-gpu slice:** `{ZEROGPU_SIZE}` · **quant:** `{QUANT}`")
    if extra:
        bits.append(extra)
    return " · ".join(bits)


def _build_ui_value(history, answer: str, reasoning: str, status: str):
    view = list(history or []) + [{"role": "assistant", "content": answer}]
    return view, reasoning, status


def _run_chat(
    message: str,
    history,
    thinking: bool,
    temperature: float,
    top_p: float,
    max_new_tokens: int,
    system_prompt: str,
):
    """Generator body shared by both backends (the local one is GPU-decorated)."""
    message = (message or "").strip()
    if not message:
        yield list(history or []), "_Nothing to send._", _status_line("idle")
        return

    messages = _prepare_messages(history, message, system_prompt)
    trace = Trace(bool(thinking))
    stream = _local_stream if BACKEND == "local" else _remote_stream
    started = time.perf_counter()
    history = list(history or []) + [{"role": "user", "content": message}]
    tick = 0
    try:
        for content, reasoning in stream(
            messages, bool(thinking), temperature, top_p, max_new_tokens
        ):
            trace.push(content, reasoning)
            reasoning_text, answer = trace.result()
            tick += 1
            if tick % 3 == 0 or not answer:
                yield _build_ui_value(
                    history,
                    answer + (" \u258c" if answer else "\u2026"),
                    reasoning_text,
                    _status_line(f"streaming \u00b7 {time.perf_counter() - started:.0f}s"),
                )
    except Exception as exc:  # noqa: BLE001
        detail = f"{type(exc).__name__}: {exc}"
        print(f"[nemotron] generation failed: {detail}", flush=True)
        yield (
            list(history) + [{"role": "assistant", "content": f"\u26a0\ufe0f Generation failed \u2014 {detail}"}],
            trace.result()[0] or "_no reasoning produced_",
            _status_line(f"error \u00b7 `{detail}`"),
        )
        return

    reasoning_text, answer = trace.result()
    elapsed = time.perf_counter() - started
    view = list(history) + [{"role": "assistant", "content": answer or "_(empty response)_"}]
    yield (
        view,
        reasoning_text or "_The model answered without a reasoning trace._",
        _status_line(
            f"done in {elapsed:.1f}s \u00b7 {len(messages)} messages in context"
        ),
    )


if BACKEND == "local":

    @spaces.GPU(duration=_estimate_duration, size=ZEROGPU_SIZE)
    def respond(
        message: str,
        history,
        thinking: bool = True,
        temperature: float = 1.0,
        top_p: float = 1.0,
        max_new_tokens: int = 1024,
        system_prompt: str = DEFAULT_SYSTEM,
    ):
        """Chat with NVIDIA-Nemotron-3-Nano-30B-A3B-FP8 running in this Space.

        Args:
            message: the user's message.
            history: prior chat turns as {"role", "content"} dicts.
            thinking: whether to let the model produce a reasoning trace first.
            temperature: sampling temperature (1.0 recommended with reasoning on).
            top_p: nucleus sampling probability.
            max_new_tokens: hard cap on generated tokens.
            system_prompt: system instruction prepended to the conversation.
        """
        yield from _run_chat(
            message, history, thinking, temperature, top_p, max_new_tokens, system_prompt
        )

else:

    @spaces.GPU(duration=1)
    def _zero_gpu_keepalive() -> None:
        """ZeroGPU refuses to boot a Space with no decorated function; never called."""
        return None

    def respond(
        message: str,
        history,
        thinking: bool = True,
        temperature: float = 1.0,
        top_p: float = 1.0,
        max_new_tokens: int = 1024,
        system_prompt: str = DEFAULT_SYSTEM,
    ):
        """Chat with NVIDIA-Nemotron-3-Nano-30B-A3B-FP8 through an OpenAI-compatible endpoint.

        Args:
            message: the user's message.
            history: prior chat turns as {"role", "content"} dicts.
            thinking: whether to let the model produce a reasoning trace first.
            temperature: sampling temperature (1.0 recommended with reasoning on).
            top_p: nucleus sampling probability.
            max_new_tokens: hard cap on generated tokens.
            system_prompt: system instruction prepended to the conversation.
        """
        yield from _run_chat(
            message, history, thinking, temperature, top_p, max_new_tokens, system_prompt
        )


# --------------------------------------------------------------------------- #
# UI
# --------------------------------------------------------------------------- #
EXAMPLES = [
    ("🧮 Math (reasoning)", "A bat and a ball cost $1.10 in total. The bat costs $1.00 more than the ball. How much does the ball cost? Show your work."),
    ("🧑‍💻 Code", "Write a Python function that merges overlapping intervals, then explain its time and space complexity."),
    ("🧠 Logic", "Three switches outside a room control three bulbs inside. You may enter the room once. How do you determine which switch maps to which bulb?"),
    ("✍️ Writing", "Explain Mixture-of-Experts inference to a backend engineer in under 150 words, using one concrete analogy."),
]

theme = gr.themes.Soft(primary_hue="green", secondary_hue="slate", neutral_hue="slate")

with gr.Blocks(title="Nemotron-3-Nano-30B-A3B") as demo:
    gr.Markdown(
        "# 🟩 NVIDIA Nemotron-3-Nano-30B-A3B\n"
        "A 30B-parameter **hybrid Mamba-2 + Transformer Mixture-of-Experts** (3.5B active) "
        "built for reasoning and agentic work. It writes a reasoning trace first, then answers — "
        "flip **Reasoning** off to compare the two behaviours.\n\n"
        f"[model card](https://huggingface.co/{MODEL_ID}) · "
        "[paper](https://arxiv.org/abs/2512.20848) · "
        "licensed under the NVIDIA Nemotron Open Model License"
    )

    with gr.Row():
        with gr.Column(scale=3):
            chatbot = gr.Chatbot(height=520, label="Chat")
            with gr.Row():
                msg = gr.Textbox(
                    placeholder="Ask anything…  (Enter to send, Shift+Enter for a newline)",
                    show_label=False,
                    lines=2,
                    scale=8,
                )
                with gr.Column(scale=1, min_width=110):
                    send_btn = gr.Button("Send", variant="primary")
                    stop_btn = gr.Button("Stop", variant="stop")
            with gr.Row():
                example_buttons = [
                    (label, prompt, gr.Button(label, size="sm"))
                    for label, prompt in EXAMPLES
                ]
            with gr.Accordion("💭 Reasoning trace", open=True):
                reasoning_md = gr.Markdown(
                    "_The model's intermediate reasoning appears here while it thinks._"
                )
            status_md = gr.Markdown(_status_line("ready"))

        with gr.Column(scale=1, min_width=260):
            gr.Markdown("### Generation settings")
            thinking = gr.Checkbox(
                value=True, label="Reasoning (enable_thinking)", info="Off = direct answers, greedy decoding"
            )
            temperature = gr.Slider(0.0, 1.5, value=1.0, step=0.05, label="Temperature")
            top_p = gr.Slider(0.1, 1.0, value=1.0, step=0.01, label="top_p")
            max_new_tokens = gr.Slider(
                128, 4096, value=1024, step=64, label="Max new tokens"
            )
            system_prompt = gr.Textbox(
                value=DEFAULT_SYSTEM, lines=4, label="System prompt"
            )
            clear_btn = gr.Button("Clear chat")
            gr.Markdown(
                "**Tips**\n"
                "- NVIDIA recommends `temperature=1.0`, `top_p=1.0` with reasoning on, "
                "greedy decoding with it off.\n"
                "- Reasoning traces eat tokens: raise *Max new tokens* for hard problems.\n"
                "- Only the latest 8 turns are sent, and older traces are dropped "
                "(`truncate_history_thinking=True`)."
            )

    outputs = [chatbot, reasoning_md, status_md]
    inputs = [msg, chatbot, thinking, temperature, top_p, max_new_tokens, system_prompt]

    example_events = []
    for _label, _prompt, _btn in example_buttons:
        _fill = _btn.click(lambda p=_prompt: p, outputs=msg, queue=False)
        _run = _fill.then(respond, inputs, outputs, concurrency_limit=1)
        _run.then(lambda: "", None, msg, queue=False)
        example_events.append(_run)  # only queued events can be cancelled

    send_event = send_btn.click(respond, inputs, outputs, concurrency_limit=1)
    send_event.then(lambda: "", None, msg, queue=False)
    submit_event = msg.submit(respond, inputs, outputs, concurrency_limit=1)
    submit_event.then(lambda: "", None, msg, queue=False)
    # a cancelling event must itself go through the queue
    stop_btn.click(None, None, None, cancels=[send_event, submit_event, *example_events])
    clear_btn.click(
        lambda: ([], "_Cleared._", _status_line("ready")),
        None,
        [chatbot, reasoning_md, status_md],
        queue=False,
    )

demo.queue(default_concurrency_limit=1, max_size=12)

if __name__ == "__main__":
    # Gradio 6 wants UI-level options on launch(); harmless no-op on Gradio 5.
    demo.launch(theme=theme, mcp_server=True, show_error=True)
