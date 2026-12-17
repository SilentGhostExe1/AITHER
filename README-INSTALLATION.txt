AITHER — ADMIN DASHBOARD PACKAGE

Files:
- admin.html
- api/subscription.js (extended with admin actions)
- supabase/migrations/20261217_admin_set_user_plan.sql

Install:
1. Copy admin.html to the repository root.
2. Replace api/subscription.js in the repository api/ folder.
3. Run the SQL migration once in Supabase SQL Editor (or apply it as a migration).
4. Keep these Vercel environment variables configured:
   SUPABASE_URL
   SUPABASE_ANON_KEY
   SUPABASE_SERVICE_ROLE_KEY
5. Deploy. Then open https://aither-pi.vercel.app/admin.html while signed in.

Security:
- API verifies the access token against Supabase Auth on every request.
- Role is read only from app_metadata.role.
- ADMIN can view users and change FREE/PRO/ULTRA plans, but cannot modify roles or OWNER accounts.
- OWNER can also change roles.
- The last OWNER cannot be demoted.
- Service-role key is used only server-side and is never sent to the browser.
- Subscription plans remain separate from roles.

Current schema compatibility:
- public.profiles: id, display_name, email, plan, credits_balance, created_at, updated_at
- public.user_plans: user_id, plan, pending_plan, pending_at, updated_at

Important:
The current database check found 0 OWNER accounts. The platform account hello.aithergroup@gmail.com currently has role ADMIN, and hifreighn@gmail.com has role ADMIN. Before OWNER-only role controls can be used, an authorized OWNER must be assigned to the intended account. This package does not change anyone's role automatically.
