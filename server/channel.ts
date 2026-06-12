import type { WebSocket } from "ws";
import type { ChannelDef } from "./config.ts";
import { Hub } from "./hub.ts";
import { RealtimeTranscriber } from "./realtime.ts";
import { Translator } from "./translate.ts";

/**
 * One live pipeline: panel audio socket → OpenAI transcription → translation
 * → caption broadcast. Created when the panel starts streaming a channel,
 * torn down when its audio socket closes.
 */
export class ChannelPipeline {
  private transcriber: RealtimeTranscriber;
  private translator: Translator;
  private partialBuffer = "";
  private captionSeq = 0;
  /** Serializes translate→broadcast so captions keep speech order even when
   * a later phrase's translation returns faster. */
  private finalQueue: Promise<void> = Promise.resolve();

  constructor(
    private def: ChannelDef,
    private hub: Hub,
    audioSocket: WebSocket,
  ) {
    this.translator = new Translator(def.sourceLang, def.targetLang);
    this.transcriber = new RealtimeTranscriber(def.sourceLang, def.micType, {
      onState: (state, message) =>
        this.hub.broadcast({ type: "status", channel: def.id, state, message }),
      onPartial: (delta) => {
        this.partialBuffer += delta;
        this.hub.broadcast({
          type: "status",
          channel: def.id,
          state: "transcribing",
          partial: this.partialBuffer,
        });
      },
      onFinal: (text) => {
        this.partialBuffer = "";
        // handleFinal never rejects (it reports errors as status events).
        this.finalQueue = this.finalQueue.then(() => this.handleFinal(text));
      },
    });
    this.transcriber.connect();

    audioSocket.on("message", (data, isBinary) => {
      if (isBinary && Buffer.isBuffer(data)) this.transcriber.sendAudio(data);
    });
    audioSocket.on("close", () => this.close());
  }

  private async handleFinal(original: string) {
    try {
      const translated = await this.translator.translate(original);
      this.hub.broadcast({
        type: "caption",
        channel: this.def.id,
        block: this.def.block,
        original,
        translated,
        sourceLang: this.def.sourceLang,
        targetLang: this.def.targetLang,
        id: `${this.def.id}-${++this.captionSeq}`,
      });
      this.hub.broadcast({ type: "status", channel: this.def.id, state: "listening" });
    } catch (err) {
      this.hub.broadcast({
        type: "status",
        channel: this.def.id,
        state: "error",
        message: err instanceof Error ? err.message : String(err),
      });
    }
  }

  close() {
    this.transcriber.close();
    this.hub.broadcast({ type: "status", channel: this.def.id, state: "idle" });
  }
}
