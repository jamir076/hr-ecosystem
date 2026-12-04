import { useRef, useState } from 'react';
import { format } from 'date-fns';
import { Download, FileText, Lock, Upload } from 'lucide-react';
import { toast } from 'sonner';
import { useCurrentUser } from '@/providers/AuthProvider';
import { DOCUMENT_LABEL, openDocument, useDocuments, useUploadDocument, validateFile } from '@/features/documents';
import { Badge, PageHeader, Section } from '@/components/ui/display';
import { EmptyState, QueryState } from '@/components/ui/feedback';
import { Dialog } from '@/components/ui/dialog';
import { Field, Select } from '@/components/ui/form';
import { Button } from '@/components/ui/button';
import { errorMessage } from '@/lib/errors';
import type { DocumentType } from '@/types/models';

const kb = (bytes: number) => (bytes >= 1024 * 1024 ? `${(bytes / 1024 / 1024).toFixed(1)} MB` : `${Math.round(bytes / 1024)} KB`);
const ext = (mime: string) => (mime === 'application/pdf' ? 'PDF' : mime === 'image/png' ? 'PNG' : 'JPG');

export function DocumentsPage() {
  const { userId } = useCurrentUser();
  const documents = useDocuments(userId);
  const upload = useUploadDocument();
  const input = useRef<HTMLInputElement>(null);
  const [open, setOpen] = useState(false);
  const [type, setType] = useState<DocumentType>('sick_note');

  const onFile = (file: File | undefined) => {
    if (!file) return;
    const problem = validateFile(file);
    if (problem) {
      toast.error(problem);
      return;
    }
    upload.mutate({ userId, file, type }, {
      onSuccess: () => setOpen(false),
      onSettled: () => { if (input.current) input.current.value = ''; },
    });
  };

  return (
    <>
      <PageHeader title="Documents" icon={FileText} actions={<Button onClick={() => setOpen(true)}><Upload /> Upload Document</Button>} />

      <Section title="Your Documents">
        <QueryState isLoading={documents.isLoading} error={documents.error}>
          {documents.data?.length ? (
            <ul className="space-y-3">
              {documents.data.map((d) => (
                <li key={d.id} className="row-card flex items-center gap-4">
                  <FileText className="h-6 w-6 shrink-0 text-primary" aria-hidden />
                  <div className="min-w-0 flex-1">
                    <p className="flex flex-wrap items-center gap-2 text-lg font-medium">
                      <span className="truncate">{d.name}</span> <Badge>{DOCUMENT_LABEL[d.document_type]}</Badge>
                    </p>
                    <p className="text-sm text-muted-foreground">
                      {ext(d.mime_type)} <span className="mx-2">{kb(d.size_bytes)}</span> {format(new Date(d.created_at), 'yyyy-MM-dd')}
                    </p>
                  </div>
                  <Button size="icon" variant="ghost" aria-label={`Download ${d.name}`} onClick={() => openDocument(d.storage_path).catch((e) => toast.error(errorMessage(e)))}>
                    <Download />
                  </Button>
                </li>
              ))}
            </ul>
          ) : <EmptyState title="No documents yet" />}
        </QueryState>
        <p className="mt-5 flex items-center gap-2 text-xs text-muted-foreground">
          <Lock className="h-3.5 w-3.5" aria-hidden /> Visible only to you and HR admins, not to your manager.
        </p>
      </Section>

      <Dialog open={open} onOpenChange={setOpen} title="Upload document" description="PDF, PNG or JPEG, up to 10 MB.">
        <div className="space-y-4">
          <Field label="Document type">
            {(p) => (
              <Select {...p} value={type} onChange={(e) => setType(e.target.value as DocumentType)}>
                {(Object.keys(DOCUMENT_LABEL) as DocumentType[]).map((t) => <option key={t} value={t}>{DOCUMENT_LABEL[t]}</option>)}
              </Select>
            )}
          </Field>
          <input ref={input} type="file" accept="application/pdf,image/png,image/jpeg" className="sr-only" aria-label="Choose file" onChange={(e) => onFile(e.target.files?.[0])} />
          <Button className="w-full" loading={upload.isPending} onClick={() => input.current?.click()}><Upload /> Choose file</Button>
        </div>
      </Dialog>
    </>
  );
}
