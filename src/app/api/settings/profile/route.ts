import { z } from "zod";
import { db } from "@/lib/db";
import { requireUser } from "@/lib/auth";
import { handle, ok } from "@/lib/http";

const schema = z.object({ name: z.string().trim().min(2).max(80) });

export async function PATCH(req: Request) {
  return handle(async () => {
    const user = await requireUser();
    const body = schema.parse(await req.json());
    const updated = await db.user.update({ where: { id: user.id }, data: { name: body.name } });
    return ok({ user: { id: updated.id, name: updated.name, email: updated.email } });
  });
}
