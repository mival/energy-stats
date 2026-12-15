// The instruction for the vision model. The device (Chrome Prompt API) and the server use the same text.

export type OcrHint = {
  kind: "electricity" | "gas" | "water";
  unit: string;
  decimals: number;
  lastValue: number | null;
};

export const ocrJsonSchema = {
  type: "object",
  properties: {
    value: { type: ["number", "null"] },
    confident: { type: "boolean" },
  },
  required: ["value", "confident"],
  additionalProperties: false,
} as const;

export function ocrPrompt(hint: OcrHint) {
  const lines = [
    `The photo shows a ${hint.kind} meter. The unit is ${hint.unit}.`,
    "Read the main counter of the meter. Ignore the serial number, the year, the constants and other labels.",
    hint.decimals > 0
      ? `The counter shows ${hint.decimals} decimal places. These digits are often red or in a red frame.`
      : "Ignore the red digits or the digits after the decimal point. Give the whole number only.",
    "When a drum digit is between two numbers, use the lower number.",
    hint.lastValue !== null
      ? `The previous reading was ${hint.lastValue}. The new value is usually a little higher.`
      : "",
    'Answer with JSON: {"value": <number or null>, "confident": <true or false>}.',
    "Use null when you cannot read the counter.",
  ];
  return lines.filter(Boolean).join("\n");
}

export function parseOcrAnswer(
  text: string,
): { value: number | null; confident: boolean } | null {
  try {
    const match = text.match(/\{[\s\S]*\}/);
    if (!match) return null;
    const data = JSON.parse(match[0]);
    const value =
      typeof data.value === "number" && Number.isFinite(data.value)
        ? data.value
        : null;
    return { value, confident: data.confident === true };
  } catch {
    return null;
  }
}
