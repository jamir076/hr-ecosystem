import { useMutation, useQueryClient, type QueryKey } from '@tanstack/react-query';
import { toast } from 'sonner';
import { errorMessage } from './errors';

interface ActionOptions<TResult> {
  /** Toast shown on success. */
  success?: string | ((result: TResult) => string);
  /** Query keys (prefixes) to refresh afterwards. */
  invalidate?: QueryKey[];
}

/**
 * A mutation with the house rules built in: every write shows a success or
 * error toast and refreshes the lists it affects. No silent failures.
 */
export function useAction<TInput, TResult = unknown>(
  fn: (input: TInput) => Promise<TResult>,
  { success, invalidate = [] }: ActionOptions<TResult> = {},
) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: fn,
    onSuccess: async (result) => {
      if (success) toast.success(typeof success === 'function' ? success(result) : success);
      await Promise.all(invalidate.map((queryKey) => queryClient.invalidateQueries({ queryKey })));
    },
    onError: (error) => toast.error(errorMessage(error)),
  });
}
