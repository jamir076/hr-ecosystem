import { useQuery } from '@tanstack/react-query';
import { supabase, unwrap } from '@/lib/supabase';
import { useAction } from '@/lib/query';
import type { DocumentRecord, DocumentType } from '@/types/models';

const KEY = ['documents'] as const;
const BUCKET = 'documents';

export const MAX_FILE_BYTES = 10 * 1024 * 1024;
export const ALLOWED_TYPES = ['application/pdf', 'image/png', 'image/jpeg'] as const;

export const DOCUMENT_LABEL: Record<DocumentType, string> = {
  contract: 'Employment contract',
  sick_note: 'Sick note',
  certificate: 'Certificate',
  identification: 'ID document',
  other: 'Other',
};

export function useDocuments(userId: string) {
  return useQuery({
    queryKey: [...KEY, userId],
    queryFn: async () =>
      unwrap<DocumentRecord[]>(
        await supabase.from('documents').select('*').eq('user_id', userId).order('created_at', { ascending: false }),
      ),
  });
}

/**
 * Same limits as the bucket and the table constraints. Checked here for a
 * fast, friendly message; enforced again by storage and Postgres.
 */
export function validateFile(file: File): string | null {
  if (!(ALLOWED_TYPES as readonly string[]).includes(file.type)) return 'Only PDF, PNG or JPEG files are allowed.';
  if (file.size > MAX_FILE_BYTES) return 'Files can be at most 10 MB.';
  if (file.size === 0) return 'This file is empty.';
  return null;
}

export function useUploadDocument() {
  return useAction(
    async ({ userId, file, type }: { userId: string; file: File; type: DocumentType }) => {
      const problem = validateFile(file);
      if (problem) throw new Error(problem);

      // Random file name: the original name is kept as metadata only, so it
      // can't be used for path tricks and never collides.
      const extension = file.type === 'application/pdf' ? 'pdf' : file.type === 'image/png' ? 'png' : 'jpg';
      const path = `${userId}/${crypto.randomUUID()}.${extension}`;

      const upload = await supabase.storage.from(BUCKET).upload(path, file, { contentType: file.type, upsert: false });
      if (upload.error) throw new Error(upload.error.message);

      return unwrap<DocumentRecord>(
        await supabase
          .from('documents')
          .insert({
            user_id: userId,
            name: file.name.slice(0, 160),
            document_type: type,
            storage_path: path,
            size_bytes: file.size,
            mime_type: file.type,
          })
          .select()
          .single(),
      );
    },
    { success: 'Document uploaded', invalidate: [KEY] },
  );
}

/** Short-lived signed link: the bucket is private, so files have no public URL. */
export async function openDocument(path: string) {
  const { data, error } = await supabase.storage.from(BUCKET).createSignedUrl(path, 60);
  if (error) throw new Error(error.message);
  window.open(data.signedUrl, '_blank', 'noopener,noreferrer');
}
