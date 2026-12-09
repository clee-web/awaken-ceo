import { redirect } from "next/navigation";
import { getSessionUser } from "@/lib/auth";
import SignOutButton from "@/components/shell/sign-out-button";

export default async function SuspendedPage() {
  const user = await getSessionUser();
  if (!user) redirect("/login");
  return (
    <div className="flex min-h-screen items-center justify-center px-5">
      <div className="card w-full max-w-md p-6 text-center">
        <h1 className="text-lg font-semibold text-ink">Workspace suspended</h1>
        <p className="mt-2 text-[13px] leading-relaxed text-muted">
          This organization has been suspended by a platform administrator. Data is intact, but access is disabled until the suspension is lifted.
          Contact support if you believe this is a mistake.
        </p>
        <div className="mt-5">
          <SignOutButton />
        </div>
      </div>
    </div>
  );
}
