# Contributing to OBS Live Translator

Thanks for your interest in helping out! This started as a tool for streaming
English ⇄ Japanese Zoom calls through OBS, and the most useful thing the
community can add is **support for more language pairs**. Issues and PRs welcome.

## Getting set up

You'll need Node 22+, an OpenAI API key, and (on macOS) [BlackHole](https://github.com/ExistentialAudio/BlackHole)
for capturing call audio. Full routing and OBS instructions are in the [README](README.md).

```bash
git clone https://github.com/mikeheggie/obs-live-translator
cd obs-live-translator
npm install
cp .env.example .env        # add your OPENAI_API_KEY
npm start                   # http://localhost:4747
npx tsc --noEmit            # typecheck the server
```

No build step — the server runs straight from TypeScript via `tsx`, and the
`public/` pages are vanilla JS/CSS. `npm run dev` restarts on file changes.

Preview the overlay without spending API minutes:
`http://localhost:4747/overlay?demo=1&bg=1` plays a scripted exchange.

## Adding a language pair

Three places define a language pair end to end:

1. **`server/config.ts`** — the `CHANNELS` map. Each channel has `sourceLang`,
   `targetLang`, which overlay `block` it renders into, and a `micType`. Change
   the two channels' languages, or generalize this map to be configurable.
2. **`server/translate.ts`** — the `LANG_NAMES` map turns ISO codes into the
   names handed to the translation model. Add your codes (e.g. `ko`, `es`).
3. **Glyph coverage** — `public/captions.css` and the font `<link>` in
   `public/overlay.html`/`panel.html`. The default stack is Inter Tight + Noto
   Sans JP. A language outside Latin/Japanese needs its Noto font added (e.g.
   **Noto Sans KR** for Korean) so captions don't render as tofu boxes.

The transcription `language` codes are ISO-639-1 and passed straight to the
OpenAI Realtime API. Keep the "finalized phrases only" behavior on the overlay —
partial transcripts are intentionally panel-only so the stream never shows
mutating text.

If you're tackling this, open an issue first so we can agree on how configurable
to make the channel/language selection — that's the main design question.

## Pull requests

- Keep the no-build-step, dependency-light shape of the project.
- Run `npx tsc --noEmit` before pushing; keep it clean.
- Describe how you tested it. For a new language pair, a screenshot of the
  overlay (demo mode is fine) showing correct glyphs goes a long way.
- One focused change per PR.

## Reporting bugs

Open an issue with: your OS, OBS version (and whether the overlay loads in a
normal browser), Node version, the language pair, and any red errors from the
control panel's Chrome DevTools console or the server logs. A repro beats a
description.

## Scope

This is a small, focused tool. Things squarely in scope: more language pairs,
caption styling/positioning options, audio-routing docs for other platforms,
reliability fixes. Things likely out of scope: turning it into a general
video-editing suite, bundling a heavyweight UI framework, or anything that
requires the overlay to leave the "transparent page that shows finalized
captions" contract. When in doubt, ask in an issue.
