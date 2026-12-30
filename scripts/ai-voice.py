"""
Ears and voice of the portal assistant. Runs on the owner's computer, started by ai-helper.mjs.
Reads one JSON job per line on stdin and writes one JSON answer per line on stdout.
Sound is handled in memory only: nothing is saved, logged or sent anywhere else.
Setup: python -m venv ~/.infinity/voice/env, then pip install supertonic faster-whisper soundfile
"""
import base64, io, json, math, os, queue, re, sys, threading

# The graphics card libraries come with PyTorch when that is installed.
_cuda = os.path.join(sys.base_prefix, "Lib", "site-packages", "torch", "lib")
if os.path.isdir(_cuda):
    os.environ["PATH"] = _cuda + os.pathsep + os.environ["PATH"]

import soundfile
from faster_whisper import WhisperModel, decode_audio
from supertonic import TTS

VOICE = os.environ.get("INFINITY_VOICE", "F1")
HINT = {
    "ar": "حكي أردني عادي في أكاديمية رياضية: شو، مين، لسا، هسا، بدك، بكرا، حجز، ملعب البادل، كرة سلة، اشتراك، فاتورة، دينار، آه، أكّده، لا، الغيه.",
    "en": "Infinity Sports academy in Amman: booking, padel court, basketball, volleyball, registration, invoice, dinars.",
}
BEAM = 3
lock = threading.Lock()


def answer(job_id, **data):
    with lock:
        sys.stdout.write(json.dumps({"id": job_id, **data}) + "\n")
        sys.stdout.flush()


def rest(ears):
    # The answering model needs nearly the whole graphics card, so listening only borrows it for a second.
    if ears.shares_card:
        ears.model.unload_model(to_cpu=True)


def load_ears():
    for model, device, kind in (("large-v3-turbo", "cuda", "int8_float16"), ("small", "cpu", "int8")):
        try:
            ears = WhisperModel(model, device=device, compute_type=kind, cpu_threads=8)
            list(ears.transcribe(__import__("numpy").zeros(16000, "float32"), language="ar")[0])
            ears.shares_card = device == "cuda"
            rest(ears)
            return ears
        except Exception as error:
            print(f"{model} on {device}: {error}", file=sys.stderr)
    raise RuntimeError("no speech recognition")


def listen(ears, job):
    if ears.shares_card:
        ears.model.load_model()
    return understand(ears, job)


def understand(ears, job):
    sound = decode_audio(io.BytesIO(base64.b64decode(job["audio"])))
    if len(sound) < 16000 * 0.3:
        return {"text": "", "language": job.get("language") or "ar"}
    # Staff mix both languages; other languages are only ever a mistake here.
    chances = dict(ears.detect_language(sound, vad_filter=True)[2] or [])
    arabic, english = chances.get("ar", 0), chances.get("en", 0)
    language = "ar" if arabic >= english else "en"
    if max(arabic, english) >= 0.9:
        return {"text": write_out(ears, sound, language)[0], "language": language}
    # A word or two is too short to tell the languages apart by sound alone, so write it out in both and keep the one that fits better.
    # The language of the conversation only decides when they fit equally well.
    best = None
    for option, chance in (("ar", arabic), ("en", english)):
        text, fit = write_out(ears, sound, option)
        score = fit + 0.15 * math.log(max(chance, 0.1)) + (0.05 if option == job.get("language") else 0)
        if text and (best is None or score > best[0]):
            best = (score, text, option)
    return {"text": best[1], "language": best[2]} if best else {"text": "", "language": job.get("language") or "ar"}


def plain(text):
    return re.findall(r"\w+", re.sub("[أإآ]", "ا", text.lower()))


def echoes_hint(text, language):
    # In a loud crowd the model sometimes writes the hint words themselves, one after the other, instead of what was said.
    words, hint = plain(text), set(plain(HINT[language]))
    return len(words) > 3 and (len(set(words)) < len(words) * 0.6 or len(re.findall("[،,]", text)) > 1 and sum(word in hint for word in words) >= len(words) * 0.8)


def write_out(ears, sound, language):
    text, fit = transcribe(ears, sound, language, HINT[language])
    return transcribe(ears, sound, language, None) if echoes_hint(text, language) else (text, fit)


def transcribe(ears, sound, language, hint):
    parts, _ = ears.transcribe(sound, language=language, beam_size=BEAM, initial_prompt=hint, vad_filter=True, without_timestamps=True, condition_on_previous_text=False)
    parts = [part for part in parts if part.no_speech_prob < 0.7]
    text = " ".join(part.text.strip() for part in parts).strip()
    if not text or (text in HINT[language] and len(text) > 25):
        return "", -9
    return text, sum(part.avg_logprob for part in parts) / len(parts)


def speak(voice, style, job):
    sound, _ = voice.synthesize(job["text"], voice_style=style, lang="ar" if job.get("language") == "ar" else "en", total_steps=6, speed=1.08)
    out = io.BytesIO()
    soundfile.write(out, sound.squeeze(), voice.sample_rate, format="MP3")
    return {"audio": base64.b64encode(out.getvalue()).decode()}


def worker(jobs, load, run, after=None):
    tools = None
    try:
        tools = load()  # ready before the first question
    except Exception as error:
        print(type(error).__name__, str(error)[:200], file=sys.stderr)
    while True:
        job = jobs.get()
        try:
            tools = tools or load()
            answer(job["id"], **run(*tools, job))
        except Exception as error:
            print(type(error).__name__, str(error)[:200], file=sys.stderr)
            answer(job["id"], error="failed")
        finally:
            # After the answer is on its way, so nobody waits for it.
            if after and tools:
                after(*tools)


def load_voice():
    # Four threads speak nearly twice as fast as one per core, which only get in each other's way.
    voice = TTS(auto_download=True, intra_op_num_threads=4, inter_op_num_threads=1)
    return voice, voice.get_voice_style(voice_name=VOICE)


queues = {"listen": queue.Queue(), "speak": queue.Queue()}
threading.Thread(target=worker, args=(queues["listen"], lambda: (load_ears(),), listen, rest), daemon=True).start()
threading.Thread(target=worker, args=(queues["speak"], load_voice, speak), daemon=True).start()
for line in sys.stdin:
    job = json.loads(line)
    queues[job["kind"]].put(job) if job.get("kind") in queues else answer(job.get("id"), error="unknown")
