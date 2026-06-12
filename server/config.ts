export const PORT = Number(process.env.PORT ?? 4747);
export const OPENAI_API_KEY = process.env.OPENAI_API_KEY ?? "";
export const TRANSCRIBE_MODEL = process.env.TRANSCRIBE_MODEL ?? "gpt-4o-transcribe";
export const TRANSLATE_MODEL = process.env.TRANSLATE_MODEL ?? "gpt-5.4-mini";

export type ChannelId = "outbound" | "inbound";

export type ChannelDef = {
  id: ChannelId;
  /** Human label shown on the panel. */
  label: string;
  /** BCP-47-ish ISO code the transcriber is locked to. */
  sourceLang: string;
  targetLang: string;
  /** Which overlay block this channel renders into. */
  block: "bottom" | "top";
  /** Hint for OpenAI's input noise reduction. */
  micType: "near_field" | "far_field";
};

export const CHANNELS: Record<ChannelId, ChannelDef> = {
  // Mike speaking English → Japanese subtitles at the bottom of the stream.
  outbound: {
    id: "outbound",
    label: "Your mic (EN → JA)",
    sourceLang: "en",
    targetLang: "ja",
    block: "bottom",
    micType: "near_field",
  },
  // Zoom call audio (via BlackHole) in Japanese → English at the top.
  inbound: {
    id: "inbound",
    label: "Zoom audio (JA → EN)",
    sourceLang: "ja",
    targetLang: "en",
    block: "top",
    micType: "far_field",
  },
};

export function isChannelId(v: string | null): v is ChannelId {
  return v === "outbound" || v === "inbound";
}
