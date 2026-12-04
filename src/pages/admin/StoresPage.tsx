import { useState, type FormEvent } from 'react';
import { Building2, Pencil, Plus } from 'lucide-react';
import { useDepartments } from '@/features/people';
import { useSaveDepartment } from '@/features/admin';
import { GlassCard } from '@/components/ui/glass-card';
import { Badge, PageHero } from '@/components/ui/display';
import { EmptyState, QueryState } from '@/components/ui/feedback';
import { Dialog } from '@/components/ui/dialog';
import { Field, Input, Select } from '@/components/ui/form';
import { Button } from '@/components/ui/button';
import type { Department } from '@/types/models';

export function StoresPage() {
  const departments = useDepartments();
  const [editing, setEditing] = useState<Partial<Department> | null>(null);

  return (
    <>
      <PageHero
        title="Department Management"
        subtitle={['Stores & Branches', "A manager's department decides which people they can see"]}
        actions={<Button onClick={() => setEditing({})}><Plus /> Add Store</Button>}
      />
      <QueryState isLoading={departments.isLoading} error={departments.error}>
        {departments.data?.length ? (
          <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
            {departments.data.map((d) => (
              <GlassCard key={d.id} hover className="flex items-start justify-between gap-3">
                <div className="flex gap-3">
                  <div className="rounded-xl bg-primary/15 p-3 text-primary"><Building2 className="h-5 w-5" aria-hidden /></div>
                  <div>
                    <p className="font-semibold">{d.name}</p>
                    <p className="text-sm text-muted-foreground">{d.address ?? 'No address'}</p>
                    {!d.is_active && <Badge className="mt-2">Closed</Badge>}
                  </div>
                </div>
                <Button size="icon" variant="ghost" aria-label={`Edit ${d.name}`} onClick={() => setEditing(d)}><Pencil /></Button>
              </GlassCard>
            ))}
          </div>
        ) : (
          <EmptyState title="No stores yet" />
        )}
      </QueryState>
      {editing && <StoreDialog store={editing} onClose={() => setEditing(null)} />}
    </>
  );
}

function StoreDialog({ store, onClose }: { store: Partial<Department>; onClose: () => void }) {
  const save = useSaveDepartment();
  const [name, setName] = useState(store.name ?? '');
  const [address, setAddress] = useState(store.address ?? '');
  const [active, setActive] = useState(store.is_active ?? true);

  const onSubmit = (e: FormEvent) => {
    e.preventDefault();
    save.mutate({ id: store.id, name, address, is_active: active }, { onSuccess: onClose });
  };

  return (
    <Dialog open onOpenChange={(o) => !o && onClose()} title={store.id ? 'Edit store' : 'Add store'}>
      <form onSubmit={onSubmit} className="space-y-4">
        <Field label="Name">{(p) => <Input {...p} required minLength={2} maxLength={80} value={name} onChange={(e) => setName(e.target.value)} />}</Field>
        <Field label="Address">{(p) => <Input {...p} maxLength={200} value={address} onChange={(e) => setAddress(e.target.value)} />}</Field>
        {store.id && (
          <Field label="Status" hint="Closing a store keeps its history; it just disappears from new entries.">
            {(p) => (
              <Select {...p} value={active ? 'open' : 'closed'} onChange={(e) => setActive(e.target.value === 'open')}>
                <option value="open">Open</option>
                <option value="closed">Closed</option>
              </Select>
            )}
          </Field>
        )}
        <Button type="submit" className="w-full" loading={save.isPending}>Save</Button>
      </form>
    </Dialog>
  );
}
