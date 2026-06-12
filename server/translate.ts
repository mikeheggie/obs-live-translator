import { OPENAI_API_KEY, TRANSLATE_MODEL } from "./config.ts";

const LANG_NAMES: Record<string, string> = { en: "English", ja: "Japanese" };

/**
 * Translates finalized utterances via the Responses API, keeping a short
 * rolling history per channel so pronouns and topic carry across phrases.
 */
export class Translator {
  private history: { source: string; translated: string }[] = [];

  constructor(
    private sourceLang: string,
    private targetLang: string,
  ) {}

  async translate(text: string): Promise<string> {
    const src = LANG_NAMES[this.sourceLang] ?? this.sourceLang;
    const dst = LANG_NAMES[this.targetLang] ?? this.targetLang;

    const input: { role: string; content: string }[] = [];
    for (const h of this.history) {
      input.push({ role: "user", content: h.source });
      input.push({ role: "assistant", content: h.translated });
    }
    input.push({ role: "user", content: text });

    let res: Response;
    try {
      res = await fetch("https://api.openai.com/v1/responses", {
        method: "POST",
        // Cap each request so a stalled API call can't wedge the per-channel
        // finalQueue (which serializes translations) forever.
        signal: AbortSignal.timeout(10_000),
        headers: {
          Authorization: `Bearer ${OPENAI_API_KEY}`,
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          model: TRANSLATE_MODEL,
          instructions:
            `You are a professional simultaneous interpreter on a live video call. ` +
            `Translate each ${src} message into natural, conversational ${dst}. ` +
            `These are fragments of live speech — translate faithfully, keep the register casual-professional, ` +
            `and output ONLY the ${dst} translation with no quotes, labels, or commentary.`,
          input,
        }),
      });
    } catch (err) {
      if (err instanceof Error && err.name === "TimeoutError") {
        throw new Error("translate timed out after 10s");
      }
      throw err;
    }
    if (!res.ok) {
      throw new Error(`translate failed: ${res.status} ${await res.text()}`);
    }
    const json: any = await res.json();
    const translated = extractOutputText(json);
    if (!translated) throw new Error("translate returned empty text");

    this.history.push({ source: text, translated });
    if (this.history.length > 4) this.history.shift();
    return translated;
  }
}

function extractOutputText(response: any): string {
  if (typeof response.output_text === "string") return response.output_text.trim();
  for (const item of response.output ?? []) {
    if (item.type !== "message") continue;
    for (const part of item.content ?? []) {
      if (part.type === "output_text" && typeof part.text === "string") {
        return part.text.trim();
      }
    }
  }
  return "";
}
