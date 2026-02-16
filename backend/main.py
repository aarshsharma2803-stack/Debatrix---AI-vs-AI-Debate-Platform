import asyncio, json, os, uuid, re
from datetime import datetime
from typing import Optional
import httpx, uvicorn
from fastapi import FastAPI, WebSocket, WebSocketDisconnect
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import JSONResponse, FileResponse
from pydantic import BaseModel

OLLAMA_URL = os.getenv("OLLAMA_BASE_URL", "http://127.0.0.1:11434")

MODELS = {
    "debater_a": os.getenv("MODEL_A", "llama3.1"),
    "debater_b": os.getenv("MODEL_B", "gemma2:2b"),
    "judge": os.getenv("MODEL_JUDGE", "phi3:mini"),
}
VOICES = {"debater_a": "am_michael", "debater_b": "af_bella", "judge": "am_adam"}
SPEEDS = {"debater_a": 1.1, "debater_b": 1.2, "judge": 1.0}

PROMPTS = {
    "debater_a": (
        "You are debating FOR the topic. Speak naturally like a real person.\n"
        "Write exactly 2-3 short sentences. Use one concrete example.\n"
        "Do NOT repeat yourself. Every sentence must be unique.\n"
        "No bullet points, no lists, no markdown. Plain spoken English only."
    ),
    "debater_b": (
        "You are debating AGAINST the topic. Speak like a sharp skeptic.\n"
        "Write exactly 2-3 short sentences. Find one flaw and attack it.\n"
        "Do NOT repeat yourself. Every sentence must be unique.\n"
        "No bullet points, no lists, no markdown. Plain spoken English only."
    ),
    "judge": (
        "You are an expert debate judge. Provide a detailed verdict in this format:\n"
        "Start with 'Debater A: [score]/10. Debater B: [score]/10. Winner: [A or B or Tie].'\n"
        "Then write a detailed analysis of at least 80 words explaining WHY. Discuss the strengths\n"
        "and weaknesses of each debater's arguments, the quality of their evidence, their rhetorical\n"
        "strategy, and what ultimately tipped the scales. Be specific and reference actual points made.\n"
        "Judge on argument quality and evidence only. Do NOT favor the FOR side.\n"
        "If both argued equally well, declare Tie."
    ),
}

HOT_TOPICS = [
    "AI will replace most human jobs within 20 years",
    "Social media has destroyed meaningful human connection",
    "Billionaires should not exist",
    "Climate change policy should override economic growth",
    "Universal basic income would end poverty",
    "College degrees are becoming worthless",
    "Remote work is killing innovation",
    "Cryptocurrency is the future of money",
    "We should colonize Mars before fixing Earth",
    "Smartphones have made us less intelligent",
    "The 4-day work week should be standard",
    "AI art is real art",
]

app = FastAPI(title="Ollama Debate Club", version="6.0.0")
app.add_middleware(CORSMiddleware, allow_origins=["*"], allow_credentials=True, allow_methods=["*"], allow_headers=["*"])
os.makedirs("audio_output", exist_ok=True)
active_debates = {}
clients: list[WebSocket] = []


class DebateRequest(BaseModel):
    topic: str
    model_a: Optional[str] = None
    model_b: Optional[str] = None
    model_judge: Optional[str] = None
    rounds: int = 3


# ═══════════════════════════════════════════════════════════════
# STREAMING OLLAMA WITH REAL-TIME DUPLICATE DETECTION
# ═══════════════════════════════════════════════════════════════

async def stream_ollama_safe(model: str, messages: list, max_words: int = 80) -> str:
    """
    Stream tokens from Ollama one by one. As each token arrives,
    check if the last N words are repeating. If repetition detected,
    STOP generation immediately and return what we have so far.
    
    This is the ONLY reliable way to prevent duplicates from small
    local models like Gemma 2B and Llama 3.1 8B.
    """
    collected = ""
    word_count = 0

    async with httpx.AsyncClient(timeout=180.0) as client:
        async with client.stream(
            "POST",
            f"{OLLAMA_URL}/api/chat",
            json={
                "model": model,
                "messages": messages,
                "stream": True,
                "options": {
                    "temperature": 0.5,
                    "repeat_penalty": 2.0,
                    "repeat_last_n": 128,
                    "num_predict": 160,
                    "top_k": 30,
                    "top_p": 0.85,
                },
            },
            timeout=180.0,
        ) as resp:
            async for line in resp.aiter_lines():
                if not line.strip():
                    continue
                try:
                    data = json.loads(line)
                except json.JSONDecodeError:
                    continue

                token = data.get("message", {}).get("content", "")
                if not token:
                    if data.get("done"):
                        break
                    continue

                collected += token
                word_count = len(collected.split())

                # Stop if we hit word limit
                if word_count >= max_words:
                    break

                # Check for repetition every 10+ words
                if word_count >= 10:
                    if detect_repetition(collected):
                        print(f"    [DEDUP] Repetition detected at word {word_count}, stopping generation")
                        break

                if data.get("done"):
                    break

    # Clean up the collected text
    result = clean_final(collected, max_words)
    return result


def detect_repetition(text: str) -> bool:
    """
    Detect if text has started repeating by checking if any phrase
    of 2+ words appears twice consecutively in the recent text.
    """
    words = text.lower().split()
    n = len(words)
    if n < 8:
        return False

    # Only check the last 30 words for speed
    check = words[-30:] if n > 30 else words

    # Check for repeated phrases of length 2 to 10
    for plen in range(2, min(11, len(check) // 2 + 1)):
        for i in range(len(check) - plen * 2 + 1):
            p1 = check[i:i+plen]
            p2 = check[i+plen:i+plen*2]
            # Strip punctuation for comparison
            c1 = [re.sub(r'[^a-z0-9]', '', w) for w in p1]
            c2 = [re.sub(r'[^a-z0-9]', '', w) for w in p2]
            if c1 == c2 and all(c1):
                return True

    # Check for consecutive duplicate words (only substantial words, 3+ chars)
    for i in range(len(check) - 1):
        w1 = re.sub(r'[^a-z0-9]', '', check[i])
        w2 = re.sub(r'[^a-z0-9]', '', check[i+1])
        if w1 == w2 and len(w1) >= 3:
            return True

    return False


def clean_final(text: str, max_words: int = 80) -> str:
    """Final cleanup: remove markdown, trailing junk, enforce word limit."""
    # Remove markdown
    text = re.sub(r'\*+', '', text)
    text = re.sub(r'#+\s*', '', text)
    text = re.sub(r'^\s*[-•]\s+', '', text, flags=re.MULTILINE)
    text = re.sub(r'^\s*\d+\.\s+', '', text, flags=re.MULTILINE)
    # Remove meta-commentary
    text = re.sub(r'\(Note[^)]*\)', '', text, flags=re.IGNORECASE)
    text = re.sub(r'\([^)]*word[^)]*\)', '', text, flags=re.IGNORECASE)
    text = re.sub(r'^(Here\'s|Sure|Okay|Let me)[^.]*\.?\s*', '', text, flags=re.IGNORECASE)

    # Post-generation dedup pass (catches anything missed during streaming)
    text = post_dedup(text)

    # Truncate to word limit
    words = text.split()
    if len(words) > max_words:
        text = " ".join(words[:max_words])

    # Try to end at a sentence boundary
    if not text.rstrip().endswith(('.', '!', '?')):
        for p in '.!?':
            idx = text.rfind(p)
            if idx > len(text) * 0.4:
                text = text[:idx+1]
                break
        else:
            text = text.rstrip().rstrip(',;:') + '.'

    return text.strip()


def post_dedup(text: str) -> str:
    """Post-processing dedup for anything that slipped through streaming detection."""
    if not text or len(text.split()) < 4:
        return text

    def n(w):
        return re.sub(r'[^a-z0-9]', '', w.lower())

    # Remove consecutive duplicate words (only substantial ones, 3+ chars)
    words = text.split()
    out = [words[0]]
    for i in range(1, len(words)):
        if n(words[i]) != n(out[-1]) or len(n(words[i])) < 3:
            out.append(words[i])
    text = " ".join(out)

    # Remove repeated phrases (3 passes, lengths 2-15)
    for _ in range(3):
        for plen in range(15, 1, -1):
            words = text.split()
            result = []
            i = 0
            while i < len(words):
                if i + plen * 2 <= len(words):
                    p1 = [n(w) for w in words[i:i+plen]]
                    p2 = [n(w) for w in words[i+plen:i+plen*2]]
                    if p1 == p2 and any(p1):
                        result.extend(words[i:i+plen])
                        i += plen * 2
                        continue
                result.append(words[i])
                i += 1
            text = " ".join(result)

    # Final regex pass - catch remaining word-level dupes
    text = re.sub(r'\b(\w{3,})\s+\1\b', r'\1', text, flags=re.IGNORECASE)
    text = re.sub(r'\s{2,}', ' ', text)
    return text.strip()


# ═══════════════════════════════════════════════════════════════
# TTS
# ═══════════════════════════════════════════════════════════════

tts_pipeline = None


def get_tts():
    global tts_pipeline
    if tts_pipeline is None:
        try:
            from kokoro import KPipeline
            tts_pipeline = KPipeline(lang_code="a")
            print("  TTS: Kokoro loaded")
        except Exception as e:
            print(f"  TTS: Failed ({e})")
            tts_pipeline = "FAILED"
    return tts_pipeline


def make_audio(text: str, voice: str, speed: float) -> Optional[str]:
    p = get_tts()
    if p == "FAILED" or p is None:
        return None
    try:
        import soundfile as sf, numpy as np
        fname = f"audio_output/{uuid.uuid4().hex[:8]}.wav"
        clean = " ".join(text.split())
        if not clean.strip():
            return None
        parts = []
        for _, _, chunk in p(clean, voice=voice, speed=speed):
            parts.append(chunk)
        if parts:
            sf.write(fname, np.concatenate(parts), 24000)
            return fname
    except Exception as e:
        print(f"  TTS error: {e}")
    return None


# ═══════════════════════════════════════════════════════════════
# WEBSOCKET
# ═══════════════════════════════════════════════════════════════

async def bcast(data: dict):
    dead = []
    for ws in clients:
        try:
            await ws.send_json(data)
        except:
            dead.append(ws)
    for ws in dead:
        clients.remove(ws)


@app.websocket("/ws")
async def ws_endpoint(ws: WebSocket):
    await ws.accept()
    clients.append(ws)
    print(f"  WS: +1 ({len(clients)} total)")
    try:
        while True:
            msg = json.loads(await ws.receive_text())
            if msg.get("type") == "vote":
                did = msg.get("debate_id")
                vf = msg.get("vote_for")
                if did in active_debates:
                    v = active_debates[did].setdefault("votes", {"debater_a": 0, "debater_b": 0})
                    if vf in v:
                        v[vf] += 1
                    await bcast({"type": "vote_update", "debate_id": did, "votes": v})
    except WebSocketDisconnect:
        if ws in clients:
            clients.remove(ws)
        print(f"  WS: -1 ({len(clients)} total)")


# ═══════════════════════════════════════════════════════════════
# DEBATE ENGINE
# ═══════════════════════════════════════════════════════════════

async def deliver_speech(did, speaker, model, messages, voice, speed, rnum):
    """Generate text (with streaming dedup), create audio, send both to frontend."""
    # 1. Get clean text
    text = await stream_ollama_safe(model, messages, max_words=80)
    wc = len(text.split())
    print(f"    {speaker}: \"{text[:80]}...\" ({wc}w)")

    # 2. Generate audio
    audio_path = make_audio(text, voice, speed)
    audio_url = f"/audio/{os.path.basename(audio_path)}" if audio_path else None

    # 3. Send audio first
    if audio_url:
        await bcast({"type": "audio_ready", "debate_id": did, "speaker": speaker, "audio_url": audio_url, "round": rnum})

    # 4. Stream text in chunks
    words = text.split()
    buf = ""
    for i, w in enumerate(words):
        buf += w + " "
        if (i + 1) % 2 == 0 or i == len(words) - 1:
            await bcast({"type": "text_chunk", "debate_id": did, "speaker": speaker, "chunk": buf, "round": rnum})
            buf = ""
            await asyncio.sleep(0.28)

    # 5. Turn complete
    await bcast({"type": "turn_complete", "debate_id": did, "speaker": speaker, "full_text": text, "round": rnum})

    # 6. Wait for audio
    if audio_url:
        audio_secs = (wc / 150) * 60 / speed
        text_secs = wc * 0.14
        wait = max(0, audio_secs - text_secs)
        if wait > 0:
            await asyncio.sleep(wait)

    await asyncio.sleep(1.0)
    return text


async def run_debate(did, topic, models, num_rounds=3):
    db = active_debates[did]
    db["status"] = "running"
    db["transcript"] = []

    round_names = ["Opening Arguments", "Rebuttals", "Closing Statements"]
    ha = [{"role": "system", "content": PROMPTS["debater_a"]}]
    hb = [{"role": "system", "content": PROMPTS["debater_b"]}]
    la = lb = ""

    print(f"\n{'='*60}\n  DEBATE: {topic}\n{'='*60}")

    for rn in range(num_rounds):
        rname = round_names[min(rn, 2)]
        rnum = rn + 1
        print(f"\n  --- Round {rnum}: {rname} ---")

        # Round transition
        await bcast({"type": "round_transition", "debate_id": did, "round": rnum, "round_name": rname, "message": f"Round {rnum}: {rname}"})
        await asyncio.sleep(3.0)

        # DEBATER A
        await bcast({"type": "round_start", "debate_id": did, "round": rnum, "round_name": rname, "speaker": "debater_a", "model": models["debater_a"]})
        if rn == 0:
            pa = f'Topic: "{topic}"\nArgue FOR this. One strong point with a real example. 2-3 sentences.'
        elif rn == 1:
            pa = f'Opponent said: "{lb}"\nCounter their argument. What did they get wrong? 2-3 sentences.'
        else:
            pa = f'Opponent said: "{lb}"\nClosing statement. Why your position wins. 2-3 sentences.'
        ha.append({"role": "user", "content": pa})
        la = await deliver_speech(did, "debater_a", models["debater_a"], ha, VOICES["debater_a"], SPEEDS["debater_a"], rnum)
        ha.append({"role": "assistant", "content": la})
        db["transcript"].append({"round": rnum, "round_name": rname, "speaker": "debater_a", "text": la})

        # DEBATER B
        await bcast({"type": "round_start", "debate_id": did, "round": rnum, "round_name": rname, "speaker": "debater_b", "model": models["debater_b"]})
        if rn == 0:
            pb = f'Topic: "{topic}"\nOpponent said: "{la}"\nArgue AGAINST. Find the flaw. 2-3 sentences.'
        elif rn == 1:
            pb = f'Opponent said: "{la}"\nDismantle their argument with evidence. 2-3 sentences.'
        else:
            pb = f'Opponent said: "{la}"\nFinal rebuttal. Why their position fails. 2-3 sentences.'
        hb.append({"role": "user", "content": pb})
        lb = await deliver_speech(did, "debater_b", models["debater_b"], hb, VOICES["debater_b"], SPEEDS["debater_b"], rnum)
        hb.append({"role": "assistant", "content": lb})
        db["transcript"].append({"round": rnum, "round_name": rname, "speaker": "debater_b", "text": lb})

        await bcast({"type": "round_complete", "debate_id": did, "round": rnum})

        if rn < num_rounds - 1:
            await bcast({"type": "round_transition", "debate_id": did, "round": rnum, "round_name": rname, "message": f"Round {rnum} Complete"})
            await asyncio.sleep(3.0)

    # ═══ JUDGE ═══
    print(f"\n  --- Judge Deliberating ---")
    await bcast({"type": "round_transition", "debate_id": did, "round": 0, "round_name": "Verdict", "message": "Judge Deliberating..."})
    await asyncio.sleep(2.5)
    await bcast({"type": "judging_start", "debate_id": did, "model": models["judge"]})

    tt = f'Topic: "{topic}"\n\n'
    for e in db["transcript"]:
        side = "Debater A (FOR)" if e["speaker"] == "debater_a" else "Debater B (AGAINST)"
        tt += f'{side}: {e["text"]}\n\n'

    jm = [
        {"role": "system", "content": PROMPTS["judge"]},
        {"role": "user", "content": f"{tt}\nJudge who won. Give scores out of 10. Declare winner or tie. Provide a detailed analysis of at least 80 words explaining your reasoning."},
    ]
    verdict = await stream_ollama_safe(models["judge"], jm, max_words=150)
    print(f"  VERDICT: {verdict}")

    audio_j = make_audio(verdict, VOICES["judge"], SPEEDS["judge"])
    auj = f"/audio/{os.path.basename(audio_j)}" if audio_j else None
    if auj:
        await bcast({"type": "audio_ready", "debate_id": did, "speaker": "judge", "audio_url": auj, "round": 0})

    words = verdict.split()
    buf = ""
    for i, w in enumerate(words):
        buf += w + " "
        if (i + 1) % 3 == 0 or i == len(words) - 1:
            await bcast({"type": "judge_chunk", "debate_id": did, "chunk": buf})
            buf = ""
            await asyncio.sleep(0.3)

    db["verdict"] = verdict
    db["status"] = "complete"
    db["completed_at"] = datetime.now().isoformat()
    await bcast({"type": "debate_complete", "debate_id": did, "verdict": verdict, "audio_url": auj, "transcript": db["transcript"], "votes": db.get("votes", {"debater_a": 0, "debater_b": 0})})
    print(f"\n  DEBATE COMPLETE\n{'='*60}\n")


# ═══════════════════════════════════════════════════════════════
# REST API
# ═══════════════════════════════════════════════════════════════

@app.get("/")
async def root():
    return {"status": "online", "app": "Ollama Debate Club", "version": "6.0"}

@app.get("/health")
async def health():
    try:
        async with httpx.AsyncClient(timeout=5.0) as c:
            d = (await c.get(f"{OLLAMA_URL}/api/tags")).json()
            return {"status": "healthy", "models": [m["name"] for m in d.get("models", [])]}
    except Exception as e:
        return {"status": "unhealthy", "error": str(e)}

@app.get("/topics")
async def topics_ep():
    return {"topics": HOT_TOPICS}

@app.get("/config")
async def config():
    return {"models": MODELS, "voices": VOICES, "rounds": 3}

@app.get("/models")
async def list_models():
    try:
        async with httpx.AsyncClient(timeout=5.0) as c:
            return {"models": [m["name"] for m in (await c.get(f"{OLLAMA_URL}/api/tags")).json().get("models", [])]}
    except:
        return {"models": []}

@app.post("/debate/start")
async def start_debate(req: DebateRequest):
    did = uuid.uuid4().hex[:8]
    m = {"debater_a": req.model_a or MODELS["debater_a"], "debater_b": req.model_b or MODELS["debater_b"], "judge": req.model_judge or MODELS["judge"]}
    active_debates[did] = {"id": did, "topic": req.topic, "models": m, "rounds": req.rounds, "status": "starting", "created_at": datetime.now().isoformat(), "transcript": [], "votes": {"debater_a": 0, "debater_b": 0}}
    asyncio.create_task(run_debate(did, req.topic, m, req.rounds))
    return {"debate_id": did, "topic": req.topic, "models": m, "status": "starting"}

@app.get("/debate/{debate_id}")
async def get_debate(debate_id: str):
    if debate_id not in active_debates:
        return JSONResponse(status_code=404, content={"error": "Not found"})
    return active_debates[debate_id]

@app.get("/debates")
async def list_debates():
    return {"debates": [{"id": d["id"], "topic": d["topic"], "status": d["status"]} for d in active_debates.values()]}

@app.get("/audio/{filename}")
async def serve_audio(filename: str):
    fp = f"audio_output/{filename}"
    if os.path.exists(fp):
        return FileResponse(fp, media_type="audio/wav")
    return JSONResponse(status_code=404, content={"error": "Not found"})

@app.on_event("startup")
async def startup():
    print("\n" + "=" * 60)
    print("  OLLAMA DEBATE CLUB v6.0 — Production Ready")
    print("  Streaming dedup: stops generation when repetition detected")
    print("=" * 60)
    for k, v in MODELS.items():
        print(f"  {k}: {v} | voice={VOICES[k]} speed={SPEEDS[k]}")
    print("-" * 60)
    print("  Loading TTS...")
    get_tts()
    print("  Checking Ollama...")
    try:
        async with httpx.AsyncClient(timeout=5.0) as c:
            names = [m["name"] for m in (await c.get(f"{OLLAMA_URL}/api/tags")).json().get("models", [])]
            print(f"  Models: {names}")
    except Exception as e:
        print(f"  Ollama: {e}")
    print(f"\n  http://localhost:8000 | ws://localhost:8000/ws")
    print("=" * 60 + "\n")

if __name__ == "__main__":
    uvicorn.run("main:app", host="0.0.0.0", port=8000, reload=True)