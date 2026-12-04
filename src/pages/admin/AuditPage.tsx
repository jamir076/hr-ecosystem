import { useState } from 'react';
import { format } from 'date-fns';
import { useAuditTrail } from '@/features/admin';
import { usePeople } from '@/features/people';
import { GlassCard } from '@/components/ui/glass-card';
import { Badge, PageHero, Table } from '@/components/ui/display';
import { EmptyState, QueryState } from '@/components/ui/feedback';
import { Field, Select } from '@/components/ui/form';

const TABLES = [
  'user_roles', 'profiles', 'employee_personal', 'employee_payroll', 'employee_bank',
  'absences', 'absence_balances', 'work_logs', 'documents', 'departments', 'system_settings',
];
const REDACTED = new Set(['employee_personal', 'employee_payroll', 'employee_bank']);

/** Append-only: no one can edit or delete these rows, not even admins. */
export function AuditPage() {
  const [table, setTable] = useState<string | null>(null);
  const audit = useAuditTrail(table);
  const people = usePeople();
  const nameOf = new Map((people.data ?? []).map((p) => [p.id, p.full_name]));

  return (
    <>
      <PageHero title="Audit Trail" subtitle={['Who changed what, and when', 'Sensitive values are never logged']} />
      <GlassCard>
        <Field label="Table" className="mb-4 max-w-xs">
          {(p) => (
            <Select {...p} value={table ?? ''} onChange={(e) => setTable(e.target.value || null)}>
              <option value="">All tables</option>
              {TABLES.map((t) => <option key={t} value={t}>{t}</option>)}
            </Select>
          )}
        </Field>
        <QueryState isLoading={audit.isLoading} error={audit.error}>
          {audit.data?.length ? (
            <Table head={['When', 'Who', 'Action', 'Table', 'Changed fields']}>
              {audit.data.map((e) => (
                <tr key={e.id}>
                  <td className="whitespace-nowrap tabular-nums">{format(new Date(e.created_at), 'd MMM yyyy HH:mm')}</td>
                  <td>{e.actor_id ? nameOf.get(e.actor_id) ?? 'Unknown user' : <span className="text-muted-foreground">System</span>}</td>
                  <td><Badge tone={e.action === 'DELETE' ? 'danger' : e.action === 'INSERT' ? 'success' : 'warning'}>{e.action}</Badge></td>
                  <td className="font-mono text-xs">
                    {e.table_name}
                    {REDACTED.has(e.table_name) && <Badge className="ml-2">redacted</Badge>}
                  </td>
                  <td className="text-xs text-muted-foreground">{e.changed_columns?.join(', ') ?? '—'}</td>
                </tr>
              ))}
            </Table>
          ) : (
            <EmptyState title="No entries" />
          )}
        </QueryState>
      </GlassCard>
    </>
  );
}
