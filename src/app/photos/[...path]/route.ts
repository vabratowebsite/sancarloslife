import { servePagePhoto } from "@/lib/photos/store";

export const maxDuration = 60;

/** Page photos that used to live under /wp-content/uploads/ (src/lib/photos). */
export async function GET(_req: Request, { params }: { params: Promise<{ path: string[] }> }) {
  let rel: string;
  try {
    rel = (await params).path.map(decodeURIComponent).join("/");
  } catch {
    return new Response("Not found", { status: 404 });
  }
  return servePagePhoto(rel);
}
