import { Router, type IRouter } from "express";
import { SetOpenaiKeyBody } from "@workspace/api-zod";
import { db, userSecretsTable } from "@workspace/db";
import { eq } from "drizzle-orm";
import { requireAuth, getUserId } from "../lib/requireAuth";
import { invalidateUserOpenAi } from "../lib/llm";

const router: IRouter = Router();

router.use(requireAuth);

function status(row: { openaiApiKey: string; updatedAt: Date } | undefined) {
  const key = row?.openaiApiKey ?? "";
  return {
    hasKey: key.length > 0,
    last4: key.length >= 4 ? key.slice(-4) : "",
    updatedAt: row?.updatedAt ? row.updatedAt.toISOString() : null,
  };
}

router.get("/me/openai-key", async (req, res) => {
  const userId = getUserId(req);
  const [row] = await db
    .select()
    .from(userSecretsTable)
    .where(eq(userSecretsTable.userId, userId));
  res.json(status(row));
});

router.put("/me/openai-key", async (req, res) => {
  const userId = getUserId(req);
  const body = SetOpenaiKeyBody.parse(req.body);
  const apiKey = body.apiKey.trim();
  const [existing] = await db
    .select()
    .from(userSecretsTable)
    .where(eq(userSecretsTable.userId, userId));
  if (existing) {
    await db
      .update(userSecretsTable)
      .set({ openaiApiKey: apiKey })
      .where(eq(userSecretsTable.userId, userId));
  } else {
    await db.insert(userSecretsTable).values({ userId, openaiApiKey: apiKey });
  }
  invalidateUserOpenAi(userId);
  const [row] = await db
    .select()
    .from(userSecretsTable)
    .where(eq(userSecretsTable.userId, userId));
  res.json(status(row));
});

router.delete("/me/openai-key", async (req, res) => {
  const userId = getUserId(req);
  await db
    .update(userSecretsTable)
    .set({ openaiApiKey: "" })
    .where(eq(userSecretsTable.userId, userId));
  invalidateUserOpenAi(userId);
  res.json({ hasKey: false, last4: "", updatedAt: null });
});

export default router;
