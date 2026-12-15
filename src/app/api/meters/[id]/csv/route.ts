import { toCsv } from "@/lib/csv";
import { getCurrentUser } from "@/server/auth/session";
import { meterForUser } from "@/server/data/access";
import { readingsOfMeter } from "@/server/data/queries";

export async function GET(
  _request: Request,
  ctx: RouteContext<"/api/meters/[id]/csv">,
) {
  const user = await getCurrentUser();
  if (!user) return new Response("Unauthorized", { status: 401 });
  const id = Number((await ctx.params).id);
  if (!Number.isInteger(id) || id <= 0)
    return new Response("Not found", { status: 404 });
  const meter = await meterForUser(user, id);
  const rows = await readingsOfMeter(meter.id);
  const safeName = meter.name.normalize("NFD").replace(/[^\w-]+/g, "_");
  return new Response(`﻿${toCsv(rows)}`, {
    headers: {
      "Content-Type": "text/csv; charset=utf-8",
      "Content-Disposition": `attachment; filename="${safeName || "meter"}.csv"`,
    },
  });
}
