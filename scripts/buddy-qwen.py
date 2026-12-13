"""Buddy's single, offline CUDA worker. JSON lines over inherited pipes only."""
import base64
import io
import json
import os
import queue
import sys
import threading
import time
import wave
from pathlib import Path

os.environ.update(HF_HUB_OFFLINE="1", HF_HUB_DISABLE_TELEMETRY="1",
                  GRADIO_ANALYTICS_ENABLED="False", HF_HUB_DISABLE_PROGRESS_BARS="1",
                  TOKENIZERS_PARALLELISM="false")
# Keep third-party progress output out of the protocol.
out = sys.stdout
sys.stdout = sys.stderr


def send(**msg):
    print(json.dumps(msg), file=out, flush=True)


def main():
    start = time.monotonic()
    import numpy as np
    import torch
    try:
        import lameenc
    except ImportError:
        lameenc = None  # Older installs still support whole WAV clips.

    torch.set_num_threads(2)
    if not torch.cuda.is_available():
        send(error="NO_CUDA")
        return
    if torch.cuda.mem_get_info()[0] < 5 * 1024**3:
        send(error="LOW_VRAM")
        return
    from faster_qwen3_tts import FasterQwen3TTS
    model = FasterQwen3TTS.from_pretrained(
        str(Path(sys.prefix).parent / "model"),
        device="cuda:0", dtype=torch.bfloat16, attn_implementation="sdpa",
        max_seq_len=1024, local_files_only=True,
    )

    requests = queue.SimpleQueue()
    cancelled = None

    def read_requests():
        nonlocal cancelled
        try:
            for raw in sys.stdin.buffer:
                data = json.loads(raw)
                if "cancel" in data:
                    cancelled = data["cancel"]
                else:
                    requests.put(data)
        finally:
            requests.put(None)

    def render(text, speaker, language, job, stream):
        opts = dict(
            text=text, speaker=speaker, language=language, temperature=0.75,
            max_new_tokens=min(600, max(64, len(text) * 2 + 40)),
        )
        if stream and lameenc:
            encoder = lameenc.Encoder()
            encoder.set_channels(1)
            encoder.set_bit_rate(128)
            encoder.set_out_sample_rate(44100)
            encoder.set_quality(5)
            count = 0
            voiced = False
            pending = bytearray()
            for audio, rate, _ in model.generate_custom_voice_streaming(**opts, chunk_size=8):
                if cancelled == job:
                    return dict(cancelled=True)
                samples = np.asarray(audio, dtype=np.float32).reshape(-1)
                if not samples.size:
                    continue
                if not np.isfinite(samples).all():
                    raise ValueError("Invalid audio")
                if not count:
                    encoder.set_in_sample_rate(rate)
                count += samples.size
                voiced = voiced or np.max(np.abs(samples)) >= .001
                packet = encoder.encode((np.clip(samples, -1, 1) * 32767).astype("<i2").tobytes())
                pending.extend(packet)
                if pending and job and voiced:
                    send(id=job, chunk=base64.b64encode(pending).decode("ascii"))
                    pending.clear()
            if not voiced or count < rate // 8:
                raise ValueError("Invalid audio")
            return dict(audio=base64.b64encode(encoder.flush()).decode("ascii"), seconds=count/rate)
        audio, rate = model.generate_custom_voice(**opts)
        samples = np.asarray(audio[0], dtype=np.float32).reshape(-1)
        if len(samples) < rate // 8 or not np.isfinite(samples).all() or np.max(np.abs(samples)) < .001:
            raise ValueError("Invalid audio")
        buf = io.BytesIO()
        with wave.open(buf, "wb") as wav:
            wav.setparams((1, 2, rate, 0, "NONE", "NONE"))
            wav.writeframes((np.clip(samples, -1, 1) * 32767).astype("<i2").tobytes())
        return dict(audio=base64.b64encode(buf.getvalue()).decode("ascii"))

    render("Ready.", "Aiden", "English", 0, True)
    send(ready=True, gpu=torch.cuda.get_device_name(), ms=round((time.monotonic()-start)*1000))
    threading.Thread(target=read_requests, daemon=True).start()
    while (request := requests.get()) is not None:
        try:
            job = request.get("id", 0)
            text = request["text"].strip()
            speaker = request["speaker"]
            language = request["language"]
            if not 0 < len(text) <= 480 or speaker not in ("Aiden", "Ryan") or language not in ("English", "French"):
                raise ValueError("Invalid request")
            free = torch.cuda.mem_get_info()[0] // 1024**2
            if free < 1024:
                send(error="LOW_VRAM")
                return
            if request.get("optional") and free < 2048:
                send(id=job, cancelled=True, freeMiB=free)
                continue
            start = time.monotonic()
            data = render(text, speaker, language, job, request.get("stream"))
            send(id=job, **data, ms=round((time.monotonic()-start)*1000), freeMiB=free,
                 peakMiB=torch.cuda.max_memory_reserved()//1024**2)
        except torch.cuda.OutOfMemoryError:
            send(error="LOW_VRAM")
            return
        except Exception:
            send(id=job, error="SYNTHESIS")


if __name__ == "__main__":
    main()
