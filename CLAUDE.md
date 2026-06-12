# live-translator — Claude workflow

Live translated captions for streaming Zoom calls through OBS. Mike speaks
English → Japanese captions render at the bottom of the stream (English small
beneath); the far side speaks Japanese → English renders at the top (Japanese
small above). Finalized phrases only — no mutating partials on stream.

## Architecture

```
public/panel.html  (Chrome)        server/main.ts (127.0.0.1:4747)
  getUserMedia ×2                    static files + WS hub
  AudioWorklet → PCM16 24kHz mono    /ws/audio?channel=… (binary in)
  ws binary frames ─────────────►    /ws/captions        (JSON out)
                                       │
                                       ▼ per channel (server/channel.ts)
                                     OpenAI Realtime transcription WS
                                     → finalized text → chat-model translate
                                     → broadcast caption event

public/overlay.html (OBS Browser source)
  listens on /ws/captions, renders the two caption blocks
```

## Channels

Defined once in [server/config.ts](server/config.ts) — `outbound` (mic, EN→JA,
bottom block) and `inbound` (BlackHole/Zoom, JA→EN, top block). The overlay and
panel treat channels generically; to change languages or add a channel, edit
that file and the panel card markup.

## Contracts

- **Audio frames**: binary WS messages of little-endian PCM16, 24kHz, mono,
  100ms chunks (2400 samples), produced by [public/pcm-worklet.js](public/pcm-worklet.js).
- **Caption event** (`/ws/captions`): `{ type: "caption", channel, block:
  "bottom"|"top", original, translated, sourceLang, targetLang, id }`.
- **Status event**: `{ type: "status", channel, state: idle|connecting|
  listening|transcribing|error, message?, partial? }`. Partials are panel-only;
  the overlay renders captions exclusively.

## Typography

[public/captions.css](public/captions.css): Inter Tight 800 (+ Noto Sans JP 800
for Japanese glyphs), 9.2vmin primary / 62% secondary, −0.02em tracking, white
with black stroke and a triple shadow, bottom margin 16% / top 8%, 5vw side
margins. Stroke and shadow are em-scaled so they hold their proportions at any
canvas size. Don't restyle ad hoc — change the CSS variables at the top of the
file.

## Operating principles

- **Stream-safe**: nothing renders on the overlay until a phrase is finalized
  and translated. Keep it that way.
- **Key stays server-side**: browser pages never see `OPENAI_API_KEY`; the
  server binds to loopback only.
- **No build step**: plain TS via tsx on the server, vanilla JS in `public/`.

## Useful commands

```bash
npm start           # run the server
npm run dev         # …with auto-restart on file changes
npx tsc --noEmit    # typecheck the server
```

Demo/positioning: `http://localhost:4747/overlay?demo=1&bg=1`.
