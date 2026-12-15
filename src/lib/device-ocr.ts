// Reads a meter value on the device with the Chrome built-in AI (Prompt API, Gemini Nano).
// The API exists only in some Chrome versions and on some hardware. Every step checks for it.
// Note: Modern Web Guidance gates its Prompt API guide as a volatile feature. This code follows
// the Chrome developer documentation for the Prompt API with image input.
import {
  type OcrHint,
  ocrJsonSchema,
  ocrPrompt,
  parseOcrAnswer,
} from "./ocr-prompt";

type LanguageModelOptions = {
  expectedInputs?: { type: "text" | "image" | "audio"; languages?: string[] }[];
  expectedOutputs?: { type: "text"; languages?: string[] }[];
};

type LanguageModelSession = {
  prompt(
    input: {
      role: "user";
      content: { type: "text" | "image"; value: string | Blob }[];
    }[],
    options?: { responseConstraint?: unknown },
  ): Promise<string>;
  destroy(): void;
};

type LanguageModelStatic = {
  availability(options?: LanguageModelOptions): Promise<string>;
  create(options?: LanguageModelOptions): Promise<LanguageModelSession>;
};

const options: LanguageModelOptions = {
  expectedInputs: [{ type: "text", languages: ["en"] }, { type: "image" }],
  expectedOutputs: [{ type: "text", languages: ["en"] }],
};

function api(): LanguageModelStatic | null {
  const candidate = (globalThis as { LanguageModel?: LanguageModelStatic })
    .LanguageModel;
  return candidate ?? null;
}

/**
 * True only when the model is on the device already. The app does not start the model
 * download (some GB) without a request from the user.
 */
export async function deviceOcrAvailable(): Promise<boolean> {
  const lm = api();
  if (!lm) return false;
  try {
    return (await lm.availability(options)) === "available";
  } catch {
    return false;
  }
}

export async function readMeterOnDevice(image: Blob, hint: OcrHint) {
  const lm = api();
  if (!lm) return null;
  const session = await lm.create(options);
  try {
    const answer = await session.prompt(
      [
        {
          role: "user",
          content: [
            { type: "text", value: ocrPrompt(hint) },
            { type: "image", value: image },
          ],
        },
      ],
      { responseConstraint: ocrJsonSchema },
    );
    return parseOcrAnswer(answer);
  } finally {
    session.destroy();
  }
}
