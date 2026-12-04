import { useState } from 'react';
import { Check, X } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Dialog } from '@/components/ui/dialog';
import { Field, Textarea } from '@/components/ui/form';

interface ReviewButtonsProps {
  subject: string;
  pending: boolean;
  onDecide: (approve: boolean, note?: string) => void;
}

/** Approve in one click; rejecting always asks for a reason (the database requires one). */
export function ReviewButtons({ subject, pending, onDecide }: ReviewButtonsProps) {
  const [open, setOpen] = useState(false);
  const [note, setNote] = useState('');

  return (
    <div className="flex justify-end gap-2">
      <Button size="sm" variant="success" disabled={pending} onClick={() => onDecide(true)} aria-label={`Approve ${subject}`}>
        <Check /> Approve
      </Button>
      <Button size="sm" variant="danger" disabled={pending} onClick={() => setOpen(true)} aria-label={`Reject ${subject}`}>
        <X /> Reject
      </Button>
      <Dialog open={open} onOpenChange={setOpen} title="Reject" description={subject}>
        <form
          className="space-y-4"
          onSubmit={(e) => {
            e.preventDefault();
            onDecide(false, note.trim());
            setOpen(false);
            setNote('');
          }}
        >
          <Field label="Reason" hint="The employee sees this in their inbox.">
            {(p) => <Textarea {...p} required minLength={3} maxLength={500} value={note} onChange={(e) => setNote(e.target.value)} />}
          </Field>
          <Button type="submit" variant="danger" className="w-full" disabled={note.trim().length < 3}>Reject</Button>
        </form>
      </Dialog>
    </div>
  );
}
