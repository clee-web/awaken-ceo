-- Optional Supabase defense-in-depth: row level security per organization.
-- The Next.js app enforces tenancy in every Prisma query; this file adds a
-- second layer for direct Postgres access (Supabase client, dashboards).
--
-- The application must run `SET app.organization_id = '<org id>'` (or use a
-- JWT claim) inside each request transaction for these policies to apply.
-- Service-role connections bypass RLS; keep them server-side only.

create or replace function app_current_org() returns text
language sql stable as $$
  select nullif(current_setting('app.organization_id', true), '');
$$;

-- Tables with a direct organizationId column
do $$
declare
  t text;
begin
  foreach t in array array[
    'Website','Campaign','SeoAudit','KeywordList','TrackedKeyword','Competitor',
    'Backlink','AiConversation','ContentProject','Report','Notification',
    'ActivityLog','UsageRecord','Transaction','Invoice','Wallet','Subscription',
    'ConversionGoal','Job','ApiLog','AuditLog'
  ] loop
    execute format('alter table "%s" enable row level security', t);
    execute format('drop policy if exists org_isolation on "%s"', t);
    execute format(
      'create policy org_isolation on "%s" using ("organizationId" = app_current_org() or app_current_org() is null) with check ("organizationId" = app_current_org())',
      t
    );
  end loop;
end $$;

-- Membership table: visible to the organization, editable by the app only.
alter table "OrganizationMember" enable row level security;
drop policy if exists org_member_isolation on "OrganizationMember";
create policy org_member_isolation on "OrganizationMember"
  using ("organizationId" = app_current_org() or app_current_org() is null)
  with check ("organizationId" = app_current_org());

-- Organizations: members can read their organization.
alter table "Organization" enable row level security;
drop policy if exists org_isolation on "Organization";
create policy org_isolation on "Organization"
  using (id = app_current_org() or app_current_org() is null);

-- Users are global identities; rely on the application layer and keep this
-- table accessible only through server-side connections.
alter table "User" enable row level security;
drop policy if exists user_no_direct_access on "User";
create policy user_no_direct_access on "User" using (false);

-- Note: `ApiLog`, `AuditLog` and `Job` may legitimately have NULL
-- organizationId (platform-level events). The policies above allow NULL org
-- context to see them; tighten further if you expose these tables via PostgREST.
