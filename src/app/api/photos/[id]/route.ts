import { eq } from "drizzle-orm";
import { getCurrentUser } from "@/server/auth/session";
import { meterForUser } from "@/server/data/access";
import { db } from "@/server/db/client";
import { readingPhotos, readings } from "@/server/db/schema";

export async function GET(
  _request: Request,
  ctx: RouteContext<"/api/photos/[id]">,
) {
  const user = await getCurrentUser();
  if (!user) return new Response("Unauthorized", { status: 401 });
  const id = Number((await ctx.params).id);
  if (!Number.isInteger(id) || id <= 0)
    return new Response("Not found", { status: 404 });
  const [row] = await db()
    .select({
      meterId: readings.meterId,
      contentType: readingPhotos.contentType,
      data: readingPhotos.data,
    })
    .from(readingPhotos)
    .innerJoin(readings, eq(readings.id, readingPhotos.readingId))
    .where(eq(readingPhotos.readingId, id))
    .limit(1);
  if (!row) return new Response("Not found", { status: 404 });
  await meterForUser(user, row.meterId);
  return new Response(new Uint8Array(row.data), {
    headers: {
      "Content-Type": row.contentType,
      "Cache-Control": "private, max-age=86400",
      "X-Content-Type-Options": "nosniff",
      "Content-Security-Policy": "default-src 'none'; sandbox",
    },
  });
}
