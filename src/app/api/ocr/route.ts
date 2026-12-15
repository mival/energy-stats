import { getCurrentUser } from "@/server/auth/session";
import { meterForUser } from "@/server/data/access";
import { readingPointsOfMeter } from "@/server/data/queries";
import { readMeterWithClaude, serverOcrEnabled } from "@/server/ocr/claude";

const MAX_BYTES = 6 * 1024 * 1024;

export async function POST(request: Request) {
  const user = await getCurrentUser();
  if (!user) return Response.json({ error: "unauthorized" }, { status: 401 });
  if (!serverOcrEnabled())
    return Response.json({ error: "disabled" }, { status: 501 });

  const form = await request.formData();
  const image = form.get("image");
  const meterId = Number(form.get("meterId"));
  if (!(image instanceof File) || image.size === 0 || image.size > MAX_BYTES) {
    return Response.json({ error: "invalid image" }, { status: 400 });
  }
  if (!Number.isInteger(meterId) || meterId <= 0) {
    return Response.json({ error: "invalid meter" }, { status: 400 });
  }
  const meter = await meterForUser(user, meterId);
  const points = await readingPointsOfMeter(meter.id);
  const last = points.at(-1);
  try {
    const result = await readMeterWithClaude(
      Buffer.from(await image.arrayBuffer()),
      image.type,
      {
        kind: meter.kind,
        unit: meter.unit,
        decimals: meter.decimals,
        lastValue: last ? last.value : null,
      },
    );
    return Response.json(result ?? { value: null, confident: false });
  } catch (error) {
    console.error("ocr.failed", error);
    return Response.json({ error: "ocr failed" }, { status: 502 });
  }
}
