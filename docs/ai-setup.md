# CalorieMate — AI Setup Guide

## Architecture overview

CalorieMate uses open-weight AI models exclusively. No paid proprietary API (OpenAI, Anthropic, etc.) is required.

```
┌─────────────────────┐         ┌──────────────────────────────────────┐
│   Next.js API routes │         │           AI Abstraction Layer        │
│                     │         │                                        │
│  /api/food/analyze  │────────▶│  createAiProvider()                   │
│  /api/assistant/chat│         │       │                                │
│  /api/ai/health     │         │  ┌────▼──────────┐  ┌───────────────┐ │
└─────────────────────┘         │  │ OllamaProvider│  │HostedProvider │ │
                                │  │  (local dev)  │  │  (production) │ │
                                │  └───────────────┘  └───────────────┘ │
                                └──────────────────────────────────────┘
```

The provider is selected via `AI_PROVIDER` in `.env.local`. Business logic (food analysis, nutrition assistant) never imports a concrete provider — it only uses the `AiProvider` interface.

---

## Development setup (Ollama)

### 1. Install Ollama

```bash
# macOS
brew install ollama

# Or download from https://ollama.com
```

### 2. Start Ollama

```bash
ollama serve
```

This starts the Ollama API server at `http://localhost:11434`.

### 3. Pull the required models

**Text model (nutrition assistant):**
```bash
ollama pull qwen3
```

**Vision model (food recognition):**
```bash
ollama pull qwen2.5vl:7b
```

> **Note on model names:** Ollama's registry uses `qwen2.5vl:7b` for the Qwen2.5-VL vision model. The larger Qwen3-VL is available as `qwen3-vl:7b` once released in the Ollama registry. Check `https://ollama.com/library` for current tags.

### 4. Configure `.env.local`

```
AI_PROVIDER=ollama
OLLAMA_BASE_URL=http://localhost:11434
OLLAMA_TEXT_MODEL=qwen3
OLLAMA_VISION_MODEL=qwen2.5vl:7b
```

### 5. Verify

```bash
curl http://localhost:11434/api/tags
# Should list your pulled models

# Or use the app health endpoint
curl http://localhost:3000/api/ai/health
```

---

## Production setup (hosted inference)

Any OpenAI-API-compatible inference provider works. You do not need to use Together AI or any specific vendor.

### Recommended providers for Qwen models

| Provider | Qwen3 text | Qwen2.5-VL vision | Notes |
|---|---|---|---|
| Together AI | `Qwen/Qwen3-8B` | `Qwen/Qwen2.5-VL-7B-Instruct` | Good availability |
| Fireworks AI | `accounts/fireworks/models/qwen3-8b` | varies | Fast inference |
| OpenRouter | `qwen/qwen3-8b` | `qwen/qwen2.5-vl-7b-instruct` | Aggregated routing |
| Self-hosted vLLM | any pulled model | any pulled model | Full control |

### Configure environment variables in Vercel

```
AI_PROVIDER=hosted
AI_INFERENCE_BASE_URL=https://api.together.xyz/v1
AI_INFERENCE_API_KEY=your-together-api-key
AI_TEXT_MODEL=Qwen/Qwen3-8B
AI_VISION_MODEL=Qwen/Qwen2.5-VL-7B-Instruct
```

### Self-hosting with vLLM

```bash
# Text model
python -m vllm.entrypoints.openai.api_server \
  --model Qwen/Qwen3-8B \
  --port 8000

# Vision model (separate server or same with multi-model support)
python -m vllm.entrypoints.openai.api_server \
  --model Qwen/Qwen2.5-VL-7B-Instruct \
  --port 8001
```

Then set:
```
AI_INFERENCE_BASE_URL=http://your-server:8000/v1
AI_INFERENCE_API_KEY=your-vllm-api-key  # or any string if auth disabled
```

---

## Switching providers

Change `AI_PROVIDER` and the relevant model/URL variables. No code changes required.

| Scenario | `AI_PROVIDER` | Variables needed |
|---|---|---|
| Local dev with Ollama | `ollama` | `OLLAMA_*` |
| Hosted inference | `hosted` | `AI_INFERENCE_BASE_URL`, `AI_INFERENCE_API_KEY`, `AI_TEXT_MODEL`, `AI_VISION_MODEL` |

---

## Rate limits

Default limits (per user, per hour):

| Endpoint | Limit |
|---|---|
| `/api/food/analyze` | 20 requests |
| `/api/assistant/chat` | 60 messages |

These are configured in `lib/ai/rate-limiter.ts`. For multi-instance production deployments, back the rate limiter with Upstash Redis or similar.

---

## Model behaviour notes

**Food analysis (Qwen2.5-VL / Qwen3-VL):**
- Returns structured JSON with food items, estimated weights, confidence scores
- Prompted to be conservative with portion estimates for Indian foods
- All outputs are Zod-validated before reaching application code
- Portion estimates are cross-checked against known bounds in `portion-estimation.service.ts`

**Nutrition assistant (Qwen3):**
- Receives the user's real calorie/macro data injected into the system prompt
- Explicitly prohibited from fabricating nutrition history
- History capped at 10 exchanges to control token usage
