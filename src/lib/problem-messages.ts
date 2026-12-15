import type { MessageKey } from "@/i18n";
import type { ValueProblem } from "./consumption";

/** The message for each problem that checkNewValue finds. */
export const problemMessage: Record<ValueProblem, MessageKey> = {
  lower_than_previous: "reading.lower",
  higher_than_next: "reading.higher",
  much_higher_than_usual: "reading.unusual",
};
