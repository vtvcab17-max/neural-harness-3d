<div align="center">

# 🧠 Neural Harness 3D — Cosmic AI Brain × Planetary Repo Telemetry

**Real-time 3D Binary Neural Brain & Multi-AI Roundtable Council for Claude, ChatGPT, Gemini/Antigravity, Local LLMs (Ollama / LM Studio), and Spec-Kit — with ZERO API Keys & ZERO External Dependencies.**

[![Node.js](https://img.shields.io/badge/Node.js-22%2B-339933?style=for-the-badge&logo=nodedotjs&logoColor=white)](https://nodejs.org/)
[![Zero Dependencies](https://img.shields.io/badge/Dependencies-0-000000?style=for-the-badge)](./package.json)
[![Zero API Keys](https://img.shields.io/badge/API%20Keys-Not%20Required-4ade80?style=for-the-badge)](#zero-api-local-first-channels)
[![Spec-Kit](https://img.shields.io/badge/Architecture-Spec--Kit-60a5fa?style=for-the-badge)](./specs/001-neural-harness/spec.md)
[![License: MIT](https://img.shields.io/badge/License-MIT-f5c26b?style=for-the-badge)](./LICENSE)

*Watch what **Claude**, **ChatGPT**, **Gemini/Antigravity**, and **Local AI (Ollama / Qwen)** are thinking and doing in real time — rendered as glowing binary impulses (`010110...`) inside a minimalist 3D `(X, Y, Z)` neural brain surrounded by orbiting planetary repository rings.*

[Quick Start](#-quick-start-30-seconds) · [Architecture](#-architecture) · [5-Phase Roundtable](#-5-phase-multi-ai-roundtable-council) · [Zero-API Channels](#-zero-api-local-first-channels) · [Tiếng Việt](#-tóm-tắt-tiếng-việt)

</div>

---

## ✨ Why Neural Harness 3D?

Modern AI coding workflows span multiple agents (**Claude Code**, **ChatGPT / Codex CLI**, **Gemini / Antigravity**, **Ollama / LM Studio**), yet their reasoning remains hidden in terminal logs. **Neural Harness 3D** unifies every AI agent and your local Git repositories into a single live 3D observatory:

- **🌌 Unified 3D Space (`X, Y, Z`):**
  - **Central Core `(0, 0, 0)` — Multi-AI Neural Brain:**
    - `-X` (Left Hemisphere): **Claude Cortex** (Thinking, MCP & Tool Use, Code Synthesis)
    - `+X` (Right Hemisphere): **ChatGPT Cortex** (Reasoning, Function Calling, Evaluation)
    - `+Y` (Upper Crown): **Gemini / Antigravity Orchestrator** (Planning, Agent Tools, Subagents)
    - `-Y / -Z` (Cerebellum): **Local LLM Engine** (Ollama / LM Studio / Qwen / DeepSeek)
    - `+Z` (Prefrontal Core): **Spec-Kit Memory** (`constitution.md`, `spec.md`, `plan.md`, `tasks.md`)
  - **Outer Concentric Orbits — Cosmic Planetary Repo System:**
    - Every scanned local repository becomes a **solar system** with a central star (repo root), **3 tilted orbital rings** (*Core/Entry*, *UI/Spec-Kit*, *Tests/Config*), Saturn-ringed folder planets, orbiting file moons, and glowing real `import` dependency arcs.
- **⚡ Binary Electrical Impulses:** Every thought, hook, file edit, or model response is encoded into a live UTF-8 binary stream (`01001101...`) traveling along 3D Bézier pathways with minimalist glow states.
- **🤝 5-Phase Multi-AI Roundtable Council:** Give **one goal** and watch all 4 AIs independently research, cross-critique, converge on a Spec-Kit plan, assign tasks, and loop for continuous process improvement.
- **🤖 Built-in Local AI Chatbot & File Analyzer (0 API):** Auto-boots **Ollama** (`127.0.0.1:11434`) and warms up **Qwen** (or connects to **LM Studio** on `1234`) so you can chat with your repos and inspect any file offline.
- **🪶 Pure Node.js 22+ (Zero `npm install`):** Custom RFC 6455 WebSocket server, HTTP ingestion API, file watchers, and 3D Canvas renderer — zero external packages.

---

## 🏗 Architecture

```mermaid
flowchart LR
  subgraph ZeroAPI["Zero-API Local Sources"]
    CC["Claude Code Hooks & JSONL"]
    CG["Codex CLI & ChatGPT DOM"]
    AG["Antigravity Transcripts & Gemini CLI"]
    OL["Ollama / LM Studio (Local LLM)"]
    SK["Spec-Kit (.specify/ & specs/)"]
    RP["Local Git Repositories"]
  end

  subgraph Harness["Agent Harness Server (Node.js 22 · Port 8787)"]
    NM["normalizer.mjs<br/>(Binary Encoder + 3D Router)"]
    RS["repo-scanner.mjs<br/>(Planetary Orbits + Real Imports)"]
    CN["council.mjs<br/>(5-Phase Roundtable)"]
    WS["ws-server.mjs<br/>(RFC 6455 WebSocket + HTTP)"]
  end

  UI["3D Cosmic Brain & Planetary Repo UI<br/>(X, Y, Z · Live WS · Local Chat · Audio)"]

  CC & CG & AG & OL & SK --> NM --> WS
  RP --> RS --> WS
  CN --> WS
  WS <--> UI
```

---

## 🚀 Quick Start (30 Seconds)

**Prerequisites:** [Node.js 22+](https://nodejs.org/) and `git`. *(Optional: [Ollama](https://ollama.com/) with `qwen2.5-coder:7b` for local chat & file analysis.)*

### Windows (PowerShell)
```powershell
cd $HOME
git clone https://github.com/vtvcab17-max/neural-harness-3d.git
cd neural-harness-3d
node bin/install-claude-hooks.mjs
node server/index.mjs
```

### macOS / Linux
```bash
git clone https://github.com/vtvcab17-max/neural-harness-3d.git
cd neural-harness-3d
npm run setup:claude
npm start
```

Open **`http://localhost:8787`** in your browser — you should see **`LIVE WS`** in green and the unified 3D Neural Brain surrounded by your repository's planetary rings!

---

## 🔌 Zero-API Local-First Channels

No Anthropic API Key. No OpenAI API Key. Everything runs locally on loopback (`127.0.0.1`):

| Source | Zero-API Ingestion Method | File |
| :--- | :--- | :--- |
| **Claude Code** | Local Hooks (`PreToolUse`, `PostToolUse`, `Notification`, `Stop`) + `~/.claude/projects/**/*.jsonl` watcher | [`bin/harness-hook.mjs`](./bin/harness-hook.mjs), [`server/watchers.mjs`](./server/watchers.mjs) |
| **ChatGPT / Codex CLI** | `~/.codex/sessions/**/*.jsonl` watcher + passive Browser DOM Observer for `chatgpt.com` & `claude.ai` | [`bridge/web-ai-observer.user.js`](./bridge/web-ai-observer.user.js) |
| **Gemini / Antigravity** | `~/.gemini/jetski/brain/**/transcript.jsonl` watcher + `gemini` CLI in Roundtable mode | [`server/watchers.mjs`](./server/watchers.mjs), [`server/council.mjs`](./server/council.mjs) |
| **Local LLMs (Ollama / LM Studio)** | Auto-boots `ollama serve`, warms up `qwen*`, probes `127.0.0.1:11434` & `1234` | [`server/local-ai.mjs`](./server/local-ai.mjs) |
| **Spec-Kit** | Watches `.specify/` & `specs/**/*.md`, parses `tasks.md` live onto the dashboard | [`server/watchers.mjs`](./server/watchers.mjs) |
| **Any CLI / Script** | Pipe custom pulses via CLI or `POST /ingest` | [`bin/harness-emit.mjs`](./bin/harness-emit.mjs) |

---

## 🤝 5-Phase Multi-AI Roundtable Council

Open the **`Bàn tròn` (Roundtable)** tab, enter any engineering goal, and click **`▶ Họp`**:

1. **Phase 1 — Independent Research:** Claude, ChatGPT, Gemini/Antigravity, and Local AI each propose an approach based on their specialty.
2. **Phase 2 — Cross-Critique & Debate:** Members challenge edge-cases, bottlenecks, and security risks across hemispheres.
3. **Phase 3 — Consensus & Spec-Kit Minutes:** Synthesizes the optimal strategy and saves structured minutes to `specs/council/latest-roundtable.md`.
4. **Phase 4 — Task Dispatch:** Assigns concrete responsibilities to each AI agent.
5. **Phase 5 — Continuous Improvement Loop:** One-click **`↻ Next Improvement Round`** to iteratively refine the workflow.

---

## 📂 Project Structure (Spec-Kit Powered)

```text
neural-harness-3d/
├── .specify/memory/constitution.md      # Spec-Kit architectural principles
├── specs/001-neural-harness/            # /specify, /plan, /tasks
├── .claude/settings.json                # Claude Code local hooks template
├── server/
│   ├── index.mjs                        # Agent Harness daemon entrypoint
│   ├── ws-server.mjs                    # Zero-dependency RFC 6455 WebSocket + HTTP API
│   ├── normalizer.mjs                   # Unified NeuralEvent router + binary encoder
│   ├── watchers.mjs                     # Claude/Codex/Antigravity/Ollama/Spec-Kit watchers
│   ├── repo-scanner.mjs                 # 3D Planetary Repo & real import dependency scanner
│   ├── local-ai.mjs                     # Ollama/LM Studio auto-boot, chat & file analyzer
│   └── council.mjs                      # 5-Phase Multi-AI Roundtable Council engine
├── bin/
│   ├── install-claude-hooks.mjs         # Cross-platform ~/.claude/settings.json installer
│   ├── harness-hook.mjs                 # Claude Code stdin hook bridge
│   └── harness-emit.mjs                 # CLI pulse emitter
├── bridge/
│   └── web-ai-observer.user.js          # Tampermonkey passive DOM observer (claude.ai & chatgpt.com)
├── public/index.html                    # Self-contained 3D Cosmic Brain & Planetary Repo UI
└── tests/harness.test.mjs               # Automated Node.js test suite
```

---

## 🧪 Testing & CLI Examples

```bash
# Run automated tests
npm test

# Emit a custom live pulse into the 3D brain
node bin/harness-emit.mjs --source claude --type think "Analyzing WebSocket framing"
node bin/harness-emit.mjs --source chatgpt --type tool "Verifying edge-case tests"
```

---

## 🗺 Roadmap
- [ ] Optional **Three.js WebGL + UnrealBloomPass** `.glb` asset loader for custom 3D meshes (PartCrafter, Pixal3D, AssetFurnace, Unravel).
- [ ] Custom ambient cosmic soundtracks & SFX stems integration (Audio Studio 3.0).
- [ ] Multi-repo cross-service dependency tracing.

---

## 🇻🇳 Tóm tắt Tiếng Việt

**Neural Harness 3D** là hệ thống **quan sát tư duy & điều phối đa AI (Claude, ChatGPT, Gemini/Antigravity, Local AI Ollama/Qwen)** kết hợp **Spec-Kit** và **bản đồ cấu trúc Repo dạng Hệ Hành Tinh Vũ Trụ** trên không gian 3 trục `(X, Y, Z)` — **hoàn toàn miễn phí, không cần API Key, không cần cài thư viện ngoài**.

- **Não AI ở lõi trung tâm** + **3 vành đai hành tinh Repo quay bao quanh** (nối dây `import` thật, bắn xung số nhị phân `0/1` phát sáng tối giản).
- **Hội nghị Bàn tròn 4 AI (5 vòng):** Nghiên cứu → Phản biện chéo → Chốt Spec-Kit → Giao việc → Cải tiến liên tục.
- **Chatbot Local AI & Phân tích tệp cục bộ:** Tự động bật Ollama & nạp sẵn Qwen ngay trên máy tính của bạn.

---

<div align="center">
  <sub>Built with <strong>Spec-Kit</strong>, <strong>Agent Harness</strong>, and pure <strong>Node.js 22</strong>. If you find this project useful, please give it a ⭐!</sub>
</div>
