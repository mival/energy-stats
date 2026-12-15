/** A date as a value for <input type="datetime-local">, in the given time zone. */
export function toLocalInput(
  date: Date,
  timeZone = process.env.TZ || "Europe/Prague",
) {
  const text = new Intl.DateTimeFormat("sv-SE", {
    timeZone,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
  }).format(date);
  return text.replace(" ", "T");
}
