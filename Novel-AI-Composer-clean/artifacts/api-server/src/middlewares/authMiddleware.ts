import * as oidc from "openid-client";
import { type Request, type Response, type NextFunction } from "express";
import type { AuthUser } from "@workspace/api-zod";
import { db, usersTable } from "@workspace/db";
import {
  clearSession,
  getOidcConfig,
  getSessionId,
  getSession,
  updateSession,
  type SessionData,
} from "../lib/auth";

declare global {
  namespace Express {
    interface User extends AuthUser {}

    interface Request {
      isAuthenticated(): this is AuthedRequest;

      user?: User | undefined;
    }

    export interface AuthedRequest {
      user: User;
    }
  }
}

const devUser: AuthUser = {
  id: process.env.DEV_AUTH_USER_ID ?? "dev-user",
  email: process.env.DEV_AUTH_EMAIL ?? "dev@example.local",
  firstName: process.env.DEV_AUTH_FIRST_NAME ?? "Dev",
  lastName: process.env.DEV_AUTH_LAST_NAME ?? "User",
  profileImageUrl: null,
};

let devUserReady: Promise<void> | null = null;

function isDevAuthEnabled(): boolean {
  return process.env.DEV_AUTH === "true";
}

function ensureDevUser(): Promise<void> {
  devUserReady ??= db
    .insert(usersTable)
    .values({
      id: devUser.id,
      email: devUser.email ?? null,
      firstName: devUser.firstName ?? null,
      lastName: devUser.lastName ?? null,
      profileImageUrl: devUser.profileImageUrl ?? null,
    })
    .onConflictDoNothing()
    .then(() => undefined);

  return devUserReady;
}

async function refreshIfExpired(
  sid: string,
  session: SessionData,
): Promise<SessionData | null> {
  const now = Math.floor(Date.now() / 1000);
  if (!session.expires_at || now <= session.expires_at) return session;

  if (!session.refresh_token) return null;

  try {
    const config = await getOidcConfig();
    const tokens = await oidc.refreshTokenGrant(
      config,
      session.refresh_token,
    );
    session.access_token = tokens.access_token;
    session.refresh_token = tokens.refresh_token ?? session.refresh_token;
    session.expires_at = tokens.expiresIn()
      ? now + tokens.expiresIn()!
      : session.expires_at;
    await updateSession(sid, session);
    return session;
  } catch {
    return null;
  }
}

export async function authMiddleware(
  req: Request,
  res: Response,
  next: NextFunction,
) {
  req.isAuthenticated = function (this: Request) {
    return this.user != null;
  } as Request["isAuthenticated"];

  if (isDevAuthEnabled()) {
    await ensureDevUser();
    req.user = devUser;
    next();
    return;
  }

  const sid = getSessionId(req);
  if (!sid) {
    next();
    return;
  }

  const session = await getSession(sid);
  if (!session?.user?.id) {
    await clearSession(res, sid);
    next();
    return;
  }

  const refreshed = await refreshIfExpired(sid, session);
  if (!refreshed) {
    await clearSession(res, sid);
    next();
    return;
  }

  req.user = refreshed.user;
  next();
}
