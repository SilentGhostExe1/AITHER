-- AITHER admin: transactional synchronization of plan state.
-- The API verifies OWNER/ADMIN against Supabase Auth before calling this RPC.
create or replace function public.admin_set_user_plan(
    p_user_id uuid,
    p_plan text
)
returns void
language plpgsql
security definer
set search_path = public
as $$
begin
    if p_plan not in ('FREE', 'PRO', 'ULTRA') then
        raise exception 'INVALID_PLAN';
    end if;

    insert into public.user_plans (user_id, plan, pending_plan, pending_at, updated_at)
    values (p_user_id, p_plan, null, null, now())
    on conflict (user_id)
    do update set
        plan = excluded.plan,
        pending_plan = null,
        pending_at = null,
        updated_at = now();

    update public.profiles
       set plan = p_plan,
           updated_at = now()
     where id = p_user_id;

    if not found then
        raise exception 'PROFILE_NOT_FOUND';
    end if;
end;
$$;

revoke all on function public.admin_set_user_plan(uuid, text) from public;
revoke all on function public.admin_set_user_plan(uuid, text) from anon;
revoke all on function public.admin_set_user_plan(uuid, text) from authenticated;
grant execute on function public.admin_set_user_plan(uuid, text) to service_role;
