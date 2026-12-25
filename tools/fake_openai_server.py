"""Tiny fake OpenAI-compatible server for smoke-testing the Space UI without a GPU.

Emulates the streaming shape vLLM produces with NVIDIA's `nano_v3` reasoning
parser: `reasoning_content` deltas first, then `content` deltas, then `[DONE]`.
Ask for a model name containing "inline" to emulate an endpoint *without* a
reasoning parser (markers arrive inside `content` instead).

    python tools/fake_openai_server.py                     # listens on :8123
    SPACE_BACKEND=remote OPENAI_BASE_URL=http://127.0.0.1:8123/v1 \
    OPENAI_MODEL=nemotron python nemotron-3-nano-space/app.py

  POST /v1/chat/completions   (stream=true)
"""

import json
import time
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer

REASONING = (
    "The user wants a haiku about GPUs. A haiku is 5-7-5 syllables. "
    "I'll mention parallel cores and heat. Three lines."
)
ANSWER = (
    "Silicon rivers —\n"
    "a thousand cores hum in step,\n"
    "heat blooms from the fans.\n\n"
    f"_served by the fake endpoint_"
)


class Handler(BaseHTTPRequestHandler):
    protocol_version = "HTTP/1.1"

    def log_message(self, *args):
        pass

    def do_POST(self):
        length = int(self.headers.get("Content-Length", "0"))
        body = json.loads(self.rfile.read(length) or b"{}")
        thinking = body.get("chat_template_kwargs", {}).get("enable_thinking", True)
        style = body.get("model", "")
        self.send_response(200)
        self.send_header("Content-Type", "text/event-stream")
        self.send_header("Cache-Control", "no-cache")
        self.send_header("Connection", "close")
        self.end_headers()

        def send(delta):
            payload = {
                "id": "chatcmpl-fake",
                "object": "chat.completion.chunk",
                "created": int(time.time()),
                "model": body.get("model", "nemotron"),
                "choices": [{"index": 0, "delta": delta, "finish_reason": None}],
            }
            self.wfile.write(f"data: {json.dumps(payload)}\n\n".encode())
            self.wfile.flush()

        if "inline" in style:
            # endpoint that does no reasoning parsing: markers arrive inside content
            for word in ("<think>", REASONING, "</think>", "\n\n", ANSWER):
                send({"content": word})
        else:
            if thinking:
                for word in REASONING.split(" "):
                    send({"reasoning_content": word + " "})
            for word in ANSWER.split(" "):
                send({"content": word + " "})
        self.wfile.write(b"data: [DONE]\n\n")
        self.wfile.flush()
        self.close_connection = True


if __name__ == "__main__":
    ThreadingHTTPServer(("127.0.0.1", 8123), Handler).serve_forever()
