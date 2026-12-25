-- AITHER : ajout des plans PREMIUM et STUDIO.
-- Met à jour la validation dans la RPC et, si elles existent,
-- les contraintes CHECK sur les colonnes plan / pending_plan.

-- 1. Retirer les anciennes contraintes CHECK qui limitent les plans,
--    si elles existent sur user_plans ou profiles.
do $$
declare
    c record;
begin
    for c in
        select conname, conrelid::regclass as table_name
        from pg_constraint
        where contype = 'c'
          and conrelid in ('public.user_plans'::regclass, 'public.profiles'::regclass)
          and pg_get_constraintdef(oid) ilike '%plan%'
    loop
        execute format('alter table %s drop constraint %I', c.table_name, c.conname);
        raise notice 'Contrainte retirée : % sur %', c.conname, c.table_name;
    end loop;
end;
$$;

-- 2. Remettre des contraintes propres avec les 5 plans.
alter table public.user_plans
    add constraint user_plans_plan_check
    check (plan in ('FREE', 'PRO', 'ULTRA', 'PREMIUM', 'STUDIO'));

alter table public.user_plans
    add constraint user_plans_pending_plan_check
    check (pending_plan is null
        or pending_plan in ('FREE', 'PRO', 'ULTRA', 'PREMIUM', 'STUDIO'));

alter table public.profiles
    add constraint profiles_plan_check
    check (plan in ('FREE', 'PRO', 'ULTRA', 'PREMIUM', 'STUDIO'));

-- 3. Mettre à jour la RPC avec les 5 plans.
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
    if p_plan not in ('FREE', 'PRO', 'ULTRA', 'PREMIUM', 'STUDIO') then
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