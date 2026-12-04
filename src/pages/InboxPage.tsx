import { Link } from 'react-router-dom';
import { formatDistanceToNow } from 'date-fns';
import { CalendarDays, CheckCheck, Clock, Info, MessageSquare, Trash2 } from 'lucide-react';
import { useCurrentUser } from '@/providers/AuthProvider';
import { useDeleteNotification, useMarkRead, useNotifications } from '@/features/notifications';
import { GlassCard } from '@/components/ui/glass-card';
import { PageHeader } from '@/components/ui/display';
import { EmptyState, QueryState } from '@/components/ui/feedback';
import { Button } from '@/components/ui/button';
import { cn } from '@/lib/utils';
import type { Notification } from '@/types/models';

const ICON: Record<Notification['kind'], typeof Info> = {
  absence: CalendarDays,
  time: Clock,
  shift: CalendarDays,
  system: Info,
};

export function InboxPage() {
  const { userId } = useCurrentUser();
  const notifications = useNotifications(userId);
  const markRead = useMarkRead();
  const remove = useDeleteNotification();
  const unread = (notifications.data ?? []).filter((n) => !n.read_at);

  return (
    <>
      <PageHeader
        title="Inbox"
        icon={MessageSquare}
        description="Approvals, roster changes and system messages — updated live."
        actions={
          unread.length > 0 && (
            <Button variant="outline" onClick={() => markRead.mutate(unread.map((n) => n.id))}>
              <CheckCheck /> Mark all read
            </Button>
          )
        }
      />
      <GlassCard className="p-2 sm:p-2">
        <QueryState isLoading={notifications.isLoading} error={notifications.error}>
          {notifications.data?.length ? (
            <ul className="divide-y divide-glass-border/20">
              {notifications.data.map((n) => {
                const Icon = ICON[n.kind];
                return (
                  <li key={n.id} className={cn('flex items-start gap-3 rounded-xl p-4', !n.read_at && 'bg-primary/5')}>
                    <div className={cn('rounded-xl p-2', n.read_at ? 'bg-glass-secondary text-muted-foreground' : 'bg-primary/15 text-primary')}>
                      <Icon className="h-4 w-4" aria-hidden />
                    </div>
                    <div className="min-w-0 flex-1">
                      <p className={cn('text-sm', !n.read_at && 'font-semibold')}>
                        {n.link ? (
                          <Link to={n.link} className="hover:text-primary" onClick={() => !n.read_at && markRead.mutate([n.id])}>
                            {n.title}
                          </Link>
                        ) : n.title}
                        {!n.read_at && <span className="sr-only"> (unread)</span>}
                      </p>
                      {n.body && <p className="mt-0.5 text-sm text-muted-foreground">{n.body}</p>}
                      <p className="mt-1 text-xs text-muted-foreground">{formatDistanceToNow(new Date(n.created_at), { addSuffix: true })}</p>
                    </div>
                    <Button size="icon" variant="ghost" aria-label="Delete notification" onClick={() => remove.mutate(n.id)}>
                      <Trash2 />
                    </Button>
                  </li>
                );
              })}
            </ul>
          ) : (
            <EmptyState title="You're all caught up" />
          )}
        </QueryState>
      </GlassCard>
    </>
  );
}
