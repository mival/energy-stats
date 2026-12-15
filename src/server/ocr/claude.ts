import "server-only";
import Anthropic from "@anthropic-ai/sdk";
import {
  type OcrHint,
  ocrJsonSchema,
  ocrPrompt,
  parseOcrAnswer,
} from "@/lib/ocr-prompt";
import { env } from "../env";

const allowedTypes = [
  "image/jpeg",
  "image/png",
  "image/webp",
  "image/gif",
] as const;
type ImageType = (typeof allowedTypes)[number];

// Models that accept the server-side refusal fallback. Other models get the request without it.
const fallbackModels = new Set([
  "claude-opus-5-5",
  "claude-opus-5",
  "claude-sonnet-5-5",
  "claude-fable-5-1",
  "claude-fable-5-2",
]);

export function serverOcrEnabled() {
  return Boolean(env().ANTHROPIC_API_KEY);
}

/** Reads the meter value from a photo with a Claude vision model. */
export async function readMeterWithClaude(
  image: Buffer,
  mediaType: string,
  hint: OcrHint,
) {
  if (!(allowedTypes as readonly string[]).includes(mediaType)) return null;
  const client = new Anthropic({ apiKey: env().ANTHROPIC_API_KEY });
  const model = env().OCR_MODEL;
  const fallback = fallbackModels.has(model)
    ? {
        betas: ["server-side-fallback-2026-07-01"],
        fallbacks: "default" as const,
      }
    : {};
  const response = await client.beta.messages.create({
    model,
    max_tokens: 2000,
    ...fallback,
    output_config: {
      effort: "low",
      format: {
        type: "json_schema",
        schema: structuredClone(ocrJsonSchema) as Record<string, unknown>,
      },
    },
    messages: [
      {
        role: "user",
        content: [
          {
            type: "image",
            source: {
              type: "base64",
              media_type: mediaType as ImageType,
              data: image.toString("base64"),
            },
          },
          { type: "text", text: ocrPrompt(hint) },
        ],
      },
    ],
  });
  if (response.stop_reason === "refusal") return null;
  const text = response.content
    .filter((block) => block.type === "text")
    .map((block) => block.text)
    .join("");
  return parseOcrAnswer(text);
}
