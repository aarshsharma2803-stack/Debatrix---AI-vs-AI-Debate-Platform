# 🎭 Debatrix Arena

**AI vs AI Debate Platform — Powered by Local LLMs**

Watch local AI models go head-to-head in real-time debates with live text streaming, TTS audio, and an AI judge delivering detailed verdicts. 100% local, 100% private.

Built for **NVIDIA GTC 2026**

---

## ✨ Features

- **Real-time AI Debates** — Two LLMs argue FOR and AGAINST any topic across 3 rounds (Opening, Rebuttals, Closing)
- **Live Streaming** — Token-by-token text streaming with real-time duplicate detection
- **AI Judge** — A third model scores both debaters and delivers a detailed 100+ word verdict
- **Text-to-Speech** — Kokoro TTS gives each debater a unique voice
- **Audience Voting** — Live vote polling via WebSocket
- **Smart Dedup** — Streaming + post-processing deduplication stops small model repetition loops
- **Beautiful UI** — Dark-themed React frontend with Framer Motion animations

## 🏗️ Architecture

```
┌──────────────┐     WebSocket      ┌──────────────┐
│   React UI   │ ◄────────────────► │  FastAPI      │
│  (Vite)      │     REST API       │  Backend      │
│  Port 5173   │ ◄────────────────► │  Port 8000    │
└──────────────┘                    └──────┬───────┘
                                          │
                                   ┌──────▼───────┐
                                   │   Ollama      │
                                   │  Port 11434   │
                                   │  ┌─────────┐  │
                                   │  │Llama 3.1│  │
                                   │  │Gemma 2  │  │
                                   │  │Phi-3    │  │
                                   │  └─────────┘  │
                                   └──────────────┘
```

## 📋 Prerequisites

- **Python 3.10+**
- **Node.js 18+**
- **Ollama** — [Download here](https://ollama.com)

## 🚀 Quick Start

### 1. Clone the repo

```bash
git clone https://github.com/YOUR_USERNAME/debatrix-arena.git
cd debatrix-arena
```

### 2. Pull the required models

```bash
ollama pull llama3.1
ollama pull gemma2:2b
ollama pull phi3:mini
```

### 3. Start the backend

```bash
cd backend
pip install fastapi uvicorn httpx pydantic kokoro soundfile numpy
python main.py
```

The API will be live at `http://localhost:8000`

### 4. Start the frontend

```bash
cd frontend
npm install
npm run dev
```

Open `http://localhost:5173` in your browser.

### 5. Debate!

Type any topic (or pick a hot topic), hit **Start Debate**, and watch the AI models battle it out.

## 📁 Project Structure

```
debatrix-arena/
├── backend/
│   └── main.py              # FastAPI server, Ollama streaming, TTS, dedup engine
├── frontend/
│   ├── src/
│   │   ├── App.jsx           # Main React UI
│   │   └── index.css         # Global styles
│   ├── index.html
│   ├── package.json
│   └── vite.config.js
├── index.html                # Landing page
├── README.md
└── LICENSE
```

## ⚙️ Configuration

Environment variables (optional):

| Variable | Default | Description |
|---|---|---|
| `OLLAMA_BASE_URL` | `http://localhost:11434` | Ollama server URL |
| `MODEL_A` | `llama3.1` | Debater A model |
| `MODEL_B` | `gemma2:2b` | Debater B model |
| `MODEL_JUDGE` | `phi3:mini` | Judge model |

## 🧠 How Deduplication Works

Small local models (2B–8B) tend to repeat themselves. Debatrix uses a **3-layer dedup system**:

1. **Streaming Detection** — Monitors tokens in real-time; stops generation the moment a 2+ word phrase repeats
2. **Post-Processing** — Runs 3 passes to remove any repeated phrases (length 2–15 words) that slipped through
3. **Frontend Safety Net** — On `turn_complete`, the server's clean `full_text` replaces any accumulated chunks

## 🛠️ Tech Stack

| Component | Technology |
|---|---|
| Backend | Python, FastAPI, WebSocket |
| Frontend | React, Vite, Framer Motion |
| LLM Engine | Ollama (Llama 3.1, Gemma 2, Phi-3) |
| TTS | Kokoro TTS |
| Styling | Custom CSS, Space Grotesk + Syne fonts |

## 📄 License

MIT License — see [LICENSE](LICENSE) for details.

---

**Built with ❤️ for NVIDIA GTC 2026**