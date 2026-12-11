// GET /api/news/search?q=&topic=&from=&to=&source=gdelt|newsapi|all  — live news (GDELT, NewsAPI), authenticated
import { NextRequest } from "next/server";
import { authenticate, apiSuccess, apiError } from "@/lib/auth/middleware";
import { buildQuery } from "@/providers/news/normalize";
import { searchNews, type NewsSource } from "@/providers/news/search";

const DATE = /^\d{4}-\d{2}-\d{2}$/;

export async function GET(request: NextRequest) {
  const auth = authenticate(request);
  if (auth instanceof Response) return auth;

  const sp = request.nextUrl.searchParams;
  const source = (sp.get("source") || "all") as NewsSource;
  if (!["gdelt", "newsapi", "all"].includes(source)) return apiError("source must be gdelt, newsapi or all", 400);
  const from = sp.get("from") || undefined;
  const to = sp.get("to") || undefined;
  if ((from && !DATE.test(from)) || (to && !DATE.test(to))) return apiError("from and to must be YYYY-MM-DD", 400);

  const { query, topic } = buildQuery({ q: sp.get("q")?.slice(0, 100) ?? undefined, topic: sp.get("topic") ?? undefined });
  const r = await searchNews({ query, topic, from, to, source });
  if (r.allFailed) {
    const why = Object.entries(r.providers).map(([k, v]) => `${k}: ${v?.error}`).join("; ");
    return apiError(`Live news is unavailable. ${why}`, 502);
  }
  return apiSuccess({ ...r, query, topic });
}
