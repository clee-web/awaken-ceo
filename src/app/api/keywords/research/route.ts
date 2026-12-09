import { z } from "zod";
import { getOrgContext } from "@/lib/auth";
import { fail, handle, ok } from "@/lib/http";
import { keywordIdeas } from "@/lib/integrations/keywords";

const schema = z.object({
  seed: z.string().min(2).max(120),
  country: z.string().length(2).default("US"),
  language: z.string().min(2).max(5).default("en"),
  limit: z.number().int().min(1).max(100).default(50),
});

export async function POST(req: Request) {
  return handle(async () => {
    const ctx = await getOrgContext();
    if (!ctx) return fail("Unauthorized", 401);
    const body = schema.parse(await req.json());
    try {
      const ideas = await keywordIdeas(body.seed, { country: body.country, language: body.language, limit: body.limit });
      return ok({ ideas });
    } catch (err) {
      return fail(err instanceof Error ? err.message : "Keyword research failed", 503);
    }
  });
}
