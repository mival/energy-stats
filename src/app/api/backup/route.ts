import { getCurrentUser } from "@/server/auth/session";
import { backupOfUser } from "@/server/data/backup";

// The backup contains only the places of the current user. placesOfUser checks the membership.
export async function GET(request: Request) {
  const user = await getCurrentUser();
  if (!user) return new Response("Unauthorized", { status: 401 });
  const withPhotos = new URL(request.url).searchParams.get("photos") === "on";
  const backup = await backupOfUser(user, withPhotos);
  const day = backup.exportedAt.slice(0, 10);
  return new Response(JSON.stringify(backup, null, 2), {
    headers: {
      "Content-Type": "application/json; charset=utf-8",
      "Content-Disposition": `attachment; filename="energie-backup-${day}.json"`,
      "Cache-Control": "no-store",
    },
  });
}
