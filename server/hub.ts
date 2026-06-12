import type { WebSocket } from "ws";

export type CaptionEvent = {
  type: "caption";
  channel: string;
  block: "bottom" | "top";
  /** What was actually said, in the speaker's language. */
  original: string;
  /** The translation. Rendered as the large line. */
  translated: string;
  sourceLang: string;
  targetLang: string;
  id: string;
};

export type StatusEvent = {
  type: "status";
  channel: string;
  state: "idle" | "connecting" | "listening" | "transcribing" | "error";
  message?: string;
  /** In-progress transcript text (panel only — overlay ignores partials). */
  partial?: string;
};

export type HubEvent = CaptionEvent | StatusEvent;

/** Fan-out of caption/status events to every connected overlay + panel. */
export class Hub {
  private subscribers = new Set<WebSocket>();
  private lastStatus = new Map<string, StatusEvent>();

  add(ws: WebSocket) {
    this.subscribers.add(ws);
    // New subscriber immediately learns each channel's current state.
    for (const status of this.lastStatus.values()) {
      ws.send(JSON.stringify(status));
    }
    ws.on("close", () => this.subscribers.delete(ws));
  }

  broadcast(event: HubEvent) {
    if (event.type === "status") this.lastStatus.set(event.channel, event);
    const payload = JSON.stringify(event);
    for (const ws of this.subscribers) {
      if (ws.readyState === ws.OPEN) ws.send(payload);
    }
  }
}
