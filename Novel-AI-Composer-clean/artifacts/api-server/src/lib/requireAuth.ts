import type { Request, Response, NextFunction } from "express";
import { db, projectsTable } from "@workspace/db";
import { and, eq } from "drizzle-orm";

export function requireAuth(
  req: Request,
  res: Response,
  next: NextFunction,
): void {
  if (!req.isAuthenticated()) {
    res.status(401).json({ error: "Unauthorized" });
    return;
  }
  next();
}

export function getUserId(req: { user?: unknown }): string {
  const user = req.user as { id?: string } | undefined;
  if (!user?.id) {
    throw new Error("Unauthorized: missing user id");
  }
  return user.id;
}

export async function loadOwnedProject(
  userId: string,
  projectId: number,
) {
  const [row] = await db
    .select()
    .from(projectsTable)
    .where(and(eq(projectsTable.id, projectId), eq(projectsTable.ownerId, userId)));
  return row ?? null;
}
