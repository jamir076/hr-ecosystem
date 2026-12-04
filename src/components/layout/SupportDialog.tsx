import { useQuery } from '@tanstack/react-query';
import { LifeBuoy, Mail } from 'lucide-react';
import { supabase } from '@/lib/supabase';
import { Dialog } from '@/components/ui/dialog';
import { Button } from '@/components/ui/button';

const FAQ = [
  ['My hours look lower than expected.', 'Breaks required by law (30 min after 6 h, 45 min after 9 h) are deducted automatically.'],
  ['I forgot to clock out.', 'Delete the running entry on the Time tracking page and add a manual entry with the correct times.'],
  ['Can my manager see my sick note?', 'No. Managers only see that you are absent. Documents are visible to you and HR admins only.'],
] as const;

export function SupportDialog({ open, onOpenChange }: { open: boolean; onOpenChange: (open: boolean) => void }) {
  // The support address is a public system setting, editable by admins.
  const { data: email } = useQuery({
    queryKey: ['settings', 'support_email'],
    enabled: open,
    queryFn: async () => {
      const { data } = await supabase.from('system_settings').select('value').eq('key', 'support_email').maybeSingle();
      return typeof data?.value === 'string' ? data.value : null;
    },
  });

  return (
    <Dialog open={open} onOpenChange={onOpenChange} title="Help & support" icon={<LifeBuoy className="h-5 w-5 text-primary" />}>
      <dl className="space-y-4 text-sm">
        {FAQ.map(([q, a]) => (
          <div key={q}>
            <dt className="font-medium">{q}</dt>
            <dd className="mt-1 text-muted-foreground">{a}</dd>
          </div>
        ))}
      </dl>
      {email && (
        <Button asChild className="mt-6 w-full">
          <a href={`mailto:${email}?subject=${encodeURIComponent('HR Ecosystem support')}`}>
            <Mail /> Contact support
          </a>
        </Button>
      )}
    </Dialog>
  );
}
