import { revalidatePath } from "next/cache";
import { parseBackup } from "@/lib/backup-format";
import { getCurrentUser } from "@/server/auth/session";
import { type RestoreMode, restoreBackup } from "@/server/data/restore";

const MAX_BYTES = 200 * 1024 * 1024;

function back(request: Request, query: string) {
  return Response.redirect(new URL(`/account?${query}`, request.url), 303);
}

// A Route Handler and not a Server Action: a backup with photos can be larger than the Server Action limit.
export async function POST(request: Request) {
  const user = await getCurrentUser();
  if (!user) return new Response("Unauthorized", { status: 401 });
  // The session cookie is SameSite=Lax. This check also stops a form from another site.
  const origin = request.headers.get("origin");
  if (origin && origin !== new URL(request.url).origin) {
    return new Response("Forbidden", { status: 403 });
  }
  const length = Number(request.headers.get("content-length") ?? 0);
  if (length > MAX_BYTES) return back(request, "error=restore");

  let file: FormDataEntryValue | null;
  let mode: RestoreMode = "new";
  try {
    const form = await request.formData();
    file = form.get("file");
    if (form.get("mode") === "merge") mode = "merge";
  } catch {
    return back(request, "error=restore");
  }
  if (!(file instanceof File) || file.size === 0 || file.size > MAX_BYTES) {
    return back(request, "error=restore");
  }
  const backup = parseBackup(await file.text());
  if (!backup) return back(request, "error=restore");
  const result = await restoreBackup(user, backup, mode);
  revalidatePath("/", "layout");
  return back(request, `restored=${result.places}&readings=${result.readings}`);
}
