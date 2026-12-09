import "server-only";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { db } from "./db";
import { SESSION_COOKIE, ORG_COOKIE, userFromToken, type SessionUser } from "./auth-core";

export { SESSION_COOKIE, ORG_COOKIE, hashPassword, verifyPassword, createSession, destroySession } from "./auth-core";
export type { SessionUser };

export async function getSessionUser(): Promise<SessionUser | null> {
  const store = await cookies();
  return userFromToken(store.get(SESSION_COOKIE)?.value);
}

export async function requireUser(): Promise<SessionUser> {
  const user = await getSessionUser();
  if (!user) redirect("/login");
  return user;
}

export type OrgContext = {
  user: SessionUser;
  organization: { id: string; name: string; slug: string; ownerId: string; planId: string | null };
  role: string;
  organizations: { id: string; name: string; slug: string; role: string }[];
};

export async function getOrgContext(): Promise<OrgContext | null> {
  const user = await getSessionUser();
  if (!user) return null;
  const memberships = await db.organizationMember.findMany({
    where: { userId: user.id },
    include: { organization: { select: { id: true, name: true, slug: true, ownerId: true, planId: true, suspended: true } } },
    orderBy: { createdAt: "asc" },
  });
  if (memberships.length === 0) return null;
  const store = await cookies();
  const wanted = store.get(ORG_COOKIE)?.value;
  const active =
    memberships.find((m) => m.organizationId === wanted) ??
    memberships.find((m) => m.role === "owner") ??
    memberships[0];
  return {
    user,
    organization: {
      id: active.organization.id,
      name: active.organization.name,
      slug: active.organization.slug,
      ownerId: active.organization.ownerId,
      planId: active.organization.planId,
    },
    role: active.role,
    organizations: memberships.map((m) => ({
      id: m.organizationId,
      name: m.organization.name,
      slug: m.organization.slug,
      role: m.role,
    })),
  };
}

export async function requireOrg(): Promise<OrgContext> {
  const ctx = await getOrgContext();
  if (!ctx) {
    const user = await getSessionUser();
    if (!user) redirect("/login");
    redirect("/onboarding");
  }
  const member = await db.organizationMember.findUnique({
    where: { organizationId_userId: { organizationId: ctx.organization.id, userId: ctx.user.id } },
    include: { organization: { select: { suspended: true } } },
  });
  if (member?.organization.suspended) redirect("/suspended");
  return ctx;
}

export async function orgRole(userId: string, organizationId: string): Promise<string | null> {
  const m = await db.organizationMember.findUnique({
    where: { organizationId_userId: { organizationId, userId } },
  });
  return m?.role ?? null;
}

export async function canAdmin(userId: string, organizationId: string): Promise<boolean> {
  const role = await orgRole(userId, organizationId);
  return role === "owner" || role === "admin";
}
