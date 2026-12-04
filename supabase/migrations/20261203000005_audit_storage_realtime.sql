-- ============================================================================
-- 05 · AUDIT TRAIL, FILE STORAGE, REALTIME
-- ============================================================================

-- ----------------------------------------------------------------------------
-- Audit trail
-- One generic trigger records who changed what. For sensitive tables it is
-- called with 'redact': the log keeps WHICH columns changed, never the values,
-- so the audit table cannot become a second copy of everyone's IBAN.
-- ----------------------------------------------------------------------------
create function private.audit_row()
returns trigger
language plpgsql security definer set search_path = ''
as $$
declare
  v_old     jsonb := case when tg_op <> 'INSERT' then to_jsonb(old) end;
  v_new     jsonb := case when tg_op <> 'DELETE' then to_jsonb(new) end;
  v_redact  boolean := coalesce(tg_argv[0], '') = 'redact';
  v_changed text[];
begin
  if tg_op = 'UPDATE' then
    select array_agg(n.key order by n.key) into v_changed
    from jsonb_each(v_new) n
    where n.value is distinct from v_old -> n.key and n.key <> 'updated_at';

    if v_changed is null then
      return null;     -- nothing real changed
    end if;
  end if;

  insert into public.audit_logs (actor_id, action, table_name, record_id, changed_columns, old_values, new_values)
  values (
    auth.uid(),
    tg_op,
    tg_table_name,
    coalesce(v_new ->> 'id', v_new ->> 'user_id', v_old ->> 'id', v_old ->> 'user_id'),
    v_changed,
    case when v_redact then null else v_old end,
    case when v_redact then null else v_new end
  );
  return null;
end;
$$;

revoke all on function private.audit_row() from public;

create trigger audit after insert or update or delete on public.user_roles        for each row execute function private.audit_row();
create trigger audit after insert or update or delete on public.profiles          for each row execute function private.audit_row();
create trigger audit after insert or update or delete on public.departments       for each row execute function private.audit_row();
create trigger audit after insert or update or delete on public.system_settings   for each row execute function private.audit_row();
create trigger audit after insert or update or delete on public.absence_balances  for each row execute function private.audit_row();
create trigger audit after insert or update or delete on public.absences          for each row execute function private.audit_row();
create trigger audit after insert or update or delete on public.documents         for each row execute function private.audit_row();
-- Time entries are created all day long; corrections and deletions are what matter.
create trigger audit after update or delete           on public.work_logs         for each row execute function private.audit_row();
-- Sensitive: changed columns only.
create trigger audit after update on public.employee_personal for each row execute function private.audit_row('redact');
create trigger audit after update on public.employee_payroll  for each row execute function private.audit_row('redact');
create trigger audit after update on public.employee_bank     for each row execute function private.audit_row('redact');

-- ----------------------------------------------------------------------------
-- Payroll-redirect alarm
-- Changing an IBAN is the classic move after an account takeover. Every bank
-- change notifies the employee ("if this wasn't you…") and every admin.
-- ----------------------------------------------------------------------------
create function private.alert_bank_change()
returns trigger
language plpgsql security definer set search_path = ''
as $$
declare
  v_name text := (select full_name from public.profiles where id = new.user_id);
  v_admin uuid;
begin
  if (new.iban, new.bic, new.account_holder) is not distinct from (old.iban, old.bic, old.account_holder) then
    return null;
  end if;

  perform private.notify(new.user_id, 'system', 'Your bank details were changed',
    'If you did not make this change, contact HR immediately.', '/profile/bank');

  for v_admin in
    select r.user_id from public.user_roles r join public.profiles p on p.id = r.user_id
    where r.role = 'admin' and p.is_active and r.user_id <> new.user_id
  loop
    perform private.notify(v_admin, 'system', 'Bank details changed',
      v_name || ' updated their bank details. Verify before the next payroll run.', '/admin/audit');
  end loop;
  return null;
end;
$$;

revoke all on function private.alert_bank_change() from public, anon, authenticated;

create trigger alert after update on public.employee_bank
  for each row execute function private.alert_bank_change();

-- ----------------------------------------------------------------------------
-- File storage: private bucket, 10 MB, PDF/PNG/JPEG only.
-- Files live at "<user_id>/<file>". No UPDATE policy exists, so an uploaded
-- document can never be silently overwritten.
-- ----------------------------------------------------------------------------
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('documents', 'documents', false, 10485760, array['application/pdf', 'image/png', 'image/jpeg'])
on conflict (id) do update
  set public = false,
      file_size_limit = excluded.file_size_limit,
      allowed_mime_types = excluded.allowed_mime_types;

create policy "Documents: upload into own folder, admins anywhere" on storage.objects
  for insert to authenticated
  with check (
    bucket_id = 'documents'
    and (
      (storage.foldername(name))[1] = (select private.active_uid())::text
      or (select private.is_admin())
    )
  );

create policy "Documents: read own files, admins read all" on storage.objects
  for select to authenticated
  using (
    bucket_id = 'documents'
    and ((storage.foldername(name))[1] = (select private.active_uid())::text or (select private.is_admin()))
  );

create policy "Documents: admins delete" on storage.objects
  for delete to authenticated
  using (bucket_id = 'documents' and (select private.is_admin()));

-- ----------------------------------------------------------------------------
-- Realtime: the inbox and the live "who is clocked in" board update without
-- reloading. Realtime respects the same RLS policies as the REST API.
-- ----------------------------------------------------------------------------
alter publication supabase_realtime add table public.notifications, public.work_logs;
