# OBS Live Translator

Live translated captions for streaming a video call through OBS.

- **You speak English** → large **Japanese** subtitles at the bottom of the stream, your English original in smaller text beneath.
- **They speak Japanese** → small Japanese original at the top, large **English** translation just below it.

Only finalized phrases appear on stream (≈1.5–3s behind speech), so captions never visibly mutate. Built for Zoom but works with any app whose audio you can route to a loopback device. English ⇄ Japanese today — [more language pairs welcome](CONTRIBUTING.md).

> Try it with no setup: run the server and open
> `http://localhost:4747/overlay?demo=1&bg=1` for a scripted demo exchange.

```
Mic ─────────────┐
                 ├─ control panel (Chrome) ─► local server ─► OpenAI Realtime (×2)
Call ─ loopback ─┘        PCM16 over WS             │             transcribe
                                                    ▼
                                         translate (Responses API)
                                                    │
                                                    ▼
OBS Browser source ◄── ws://localhost:4747 ◄── caption events
```

The translator pages render with Inter Tight + Noto Sans JP at heavy weight, white with a black stroke and a soft shadow halo, so captions stay legible over any video.

## Requirements

- **Node 22+**
- An **OpenAI API key** (uses the Realtime transcription + Responses APIs)
- **OBS** (any recent version)
- A **virtual loopback audio device** to capture the call's audio:
  - **macOS** — [BlackHole](https://github.com/ExistentialAudio/BlackHole) (`brew install blackhole-2ch`)
  - **Windows** — [VB-Audio Cable](https://vb-audio.com/Cable/) *(routing docs welcome)*
  - **Linux** — a PulseAudio/PipeWire null sink *(routing docs welcome)*

The setup below is written for macOS + BlackHole; the only platform-specific part is routing call audio into a loopback input.

## Setup

```bash
git clone https://github.com/mikeheggie/obs-live-translator
cd obs-live-translator
npm install
cp .env.example .env        # add your OPENAI_API_KEY
```

**Route the call audio (macOS + BlackHole):**

1. `brew install blackhole-2ch`
2. In **Audio MIDI Setup**, create a **Multi-Output Device** containing your
   headphones **and** BlackHole 2ch (so you can still hear the call while it's captured).
3. In **Zoom** (or your call app) → Audio → Speaker: select that Multi-Output Device.

**Add the OBS overlay:**

4. In OBS, add a **Browser** source → URL `http://localhost:4747/overlay`,
   width/height = your canvas (e.g. 1920×1080). The page is transparent; layer it above your camera.

## Usage

```bash
npm start
```

Open `http://localhost:4747` in Chrome:

1. Allow microphone access when prompted (device labels appear only after you allow).
2. Check the two pickers — *Your mic* = your microphone, *Call audio* = **BlackHole 2ch** (auto-selected when present).
3. Hit **Start session**. Pills go `connecting → listening`; the meters move with audio.
4. Talk. Finalized captions appear in OBS and in the panel's live feed.

### Overlay URL options

| Param    | Effect                                            |
| -------- | ------------------------------------------------- |
| `demo=1` | Loop a scripted EN/JA exchange, no server traffic |
| `bg=1`   | Dark backdrop for previewing outside OBS          |
| `scale=` | Font-scale multiplier (default `1`, e.g. `0.8`)   |

### Configuration

Set in `.env` (see [.env.example](.env.example)):

| Var                | Default            | Notes                                         |
| ------------------ | ------------------ | --------------------------------------------- |
| `OPENAI_API_KEY`   | —                  | Required. Server-side only; never sent to the browser. |
| `PORT`             | `4747`             | Server port.                                  |
| `TRANSCRIBE_MODEL` | `gpt-4o-transcribe`| `gpt-4o-mini-transcribe` is ~half the cost.   |
| `TRANSLATE_MODEL`  | `gpt-5.4-mini`     | Fast text model for per-phrase translation.   |

**Cost:** roughly **$0.36/hr** per *actively speaking* channel with `gpt-4o-transcribe`, plus pennies for translation. `gpt-4o-mini-transcribe` halves it.

## Notes & gotchas

- **Wear headphones.** If the call plays through speakers, your mic channel will pick up the other language and try to transcribe it.
- The control panel is tested in **Chrome** (AudioWorklet + device selection).
- The server binds to `127.0.0.1` only — nothing is reachable from the network, and your API key never leaves the server process.
- The OBS overlay reads captions from `localhost:4747`, so the server must be running and a panel session **Started**. If OBS shows nothing, that's why — the overlay silently retries until the server is up.

## Contributing

Issues and PRs welcome — the most useful contributions are **new language pairs** and **audio-routing docs for Windows/Linux**. See [CONTRIBUTING.md](CONTRIBUTING.md).

## License

[MIT](LICENSE) © Mike Heggie
