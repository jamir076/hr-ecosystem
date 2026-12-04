import type { HTMLAttributes } from 'react';
import { cn } from '@/lib/utils';

interface GlassCardProps extends HTMLAttributes<HTMLDivElement> {
  hover?: boolean;
  glow?: boolean;
}

export function GlassCard({ className, hover = false, glow = false, ...props }: GlassCardProps) {
  return (
    <div
      className={cn(
        'glass-card rounded-2xl p-6 transition-all duration-300',
        hover && 'hover:-translate-y-0.5 hover:shadow-soft',
        glow && 'glow-effect',
        className,
      )}
      {...props}
    />
  );
}
