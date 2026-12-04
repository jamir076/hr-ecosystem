import { useEffect } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { supabase, unwrap } from '@/lib/supabase';
import { useAction } from '@/lib/query';
import type { Notification } from '@/types/models';

const KEY = ['notifications'] as const;

export function useNotifications(userId: string) {
  const queryClient = useQueryClient();

  // New notifications appear without a reload (RLS applies to Realtime too).
  useEffect(() => {
    // Unique name per subscriber: the header badge and the inbox page both
    // listen, and Supabase refuses to reuse a channel that is already open.
    const channel = supabase
      .channel(`inbox-${userId}-${crypto.randomUUID()}`)
      .on(
        'postgres_changes',
        { event: '*', schema: 'public', table: 'notifications', filter: `user_id=eq.${userId}` },
        () => void queryClient.invalidateQueries({ queryKey: KEY }),
      )
      .subscribe();
    return () => {
      void supabase.removeChannel(channel);
    };
  }, [userId, queryClient]);

  return useQuery({
    queryKey: [...KEY, userId],
    queryFn: async () =>
      unwrap<Notification[]>(
        await supabase.from('notifications').select('*').order('created_at', { ascending: false }).limit(100),
      ),
  });
}

export function useMarkRead() {
  return useAction(
    async (ids: string[]) =>
      unwrap(await supabase.from('notifications').update({ read_at: new Date().toISOString() }).in('id', ids)),
    { invalidate: [KEY] },
  );
}

export function useDeleteNotification() {
  return useAction(
    async (id: string) => unwrap(await supabase.from('notifications').delete().eq('id', id)),
    { invalidate: [KEY] },
  );
}
