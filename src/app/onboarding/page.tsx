import { redirect } from "next/navigation";
import { getOrgContext, getSessionUser } from "@/lib/auth";
import { NewWorkspaceForm } from "@/components/settings/forms";

export default async function OnboardingPage() {
  const user = await getSessionUser();
  if (!user) redirect("/login");
  const ctx = await getOrgContext();
  if (ctx) redirect("/dashboard");

  return (
    <div className="flex min-h-screen items-center justify-center px-5">
      <div className="w-full max-w-md">
        <div className="mb-6 text-center">
          <div className="mx-auto mb-3 flex size-11 items-center justify-center rounded-xl bg-purple/15 text-lg font-semibold text-purple">A</div>
          <h1 className="text-lg font-semibold text-ink">Welcome, {user.name}</h1>
          <p className="mt-1 text-[13px] text-muted">Create your workspace to start managing traffic and SEO. Your organization ID isolates all of your data.</p>
        </div>
        <div className="card p-6">
          <NewWorkspaceForm />
        </div>
      </div>
    </div>
  );
}
