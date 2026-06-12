import WebSocket from "ws";
import { OPENAI_API_KEY, TRANSCRIBE_MODEL } from "./config.ts";

// GA realtime interface (post-Aug-2025): session kind is set by the
// session.update below; the beta `OpenAI-Beta: realtime=v1` header and
// `transcription_session.update` event are deprecated and must not be used.
const REALTIME_URL = "wss://api.openai.com/v1/realtime?intent=transcription";

export type TranscriberEvents = {
  onPartial: (text: string) => void;
  onFinal: (text: string) => void;
  onState: (state: "connecting" | "listening" | "error", message?: string) => void;
};

/**
 * One OpenAI Realtime transcription session: PCM16 @ 24kHz mono in,
 * finalized utterance text out. Transcription-only — the model never speaks.
 * Reconnects with backoff while `closed` is false; OpenAI caps a session at
 * 60 minutes, so long calls ride through reconnects (only in-flight audio
 * during the gap is lost).
 */
export class RealtimeTranscriber {
  private ws: WebSocket | null = null;
  private closed = false;
  private retryMs = 1000;

  constructor(
    private lang: string,
    private micType: "near_field" | "far_field",
    private events: TranscriberEvents,
  ) {}

  connect() {
    if (this.closed) return;
    this.events.onState("connecting");
    const ws = new WebSocket(REALTIME_URL, {
      headers: { Authorization: `Bearer ${OPENAI_API_KEY}` },
    });
    this.ws = ws;

    ws.on("open", () => {
      this.retryMs = 1000;
      ws.send(
        JSON.stringify({
          type: "session.update",
          session: {
            type: "transcription",
            audio: {
              input: {
                format: { type: "audio/pcm", rate: 24000 },
                transcription: {
                  model: TRANSCRIBE_MODEL,
                  language: this.lang,
                },
                turn_detection: {
                  type: "server_vad",
                  threshold: 0.5,
                  prefix_padding_ms: 300,
                  silence_duration_ms: 600,
                },
                noise_reduction: { type: this.micType },
              },
            },
          },
        }),
      );
      this.events.onState("listening");
    });

    ws.on("message", (data) => {
      let event: any;
      try {
        event = JSON.parse(data.toString());
      } catch {
        return;
      }
      switch (event.type) {
        case "conversation.item.input_audio_transcription.delta":
          if (typeof event.delta === "string") this.events.onPartial(event.delta);
          break;
        case "conversation.item.input_audio_transcription.completed": {
          const text = (event.transcript ?? "").trim();
          if (text) this.events.onFinal(text);
          break;
        }
        case "error":
          this.events.onState("error", event.error?.message ?? "realtime error");
          break;
      }
    });

    ws.on("error", (err) => {
      this.events.onState("error", err.message);
    });

    ws.on("close", () => {
      this.ws = null;
      if (this.closed) return;
      setTimeout(() => this.connect(), this.retryMs);
      this.retryMs = Math.min(this.retryMs * 2, 15000);
    });
  }

  /** Forward a chunk of little-endian PCM16 @ 24kHz mono. */
  sendAudio(chunk: Buffer) {
    if (this.ws?.readyState === WebSocket.OPEN) {
      this.ws.send(
        JSON.stringify({
          type: "input_audio_buffer.append",
          audio: chunk.toString("base64"),
        }),
      );
    }
  }

  close() {
    this.closed = true;
    this.ws?.close();
    this.ws = null;
  }
}
