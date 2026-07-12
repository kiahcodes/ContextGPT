import { MessageSquare } from 'lucide-react';

import { cn } from '../lib/utils';

interface ContextGPTLogoProps {
  className?: string;
  iconClassName?: string;
  titleClassName?: string;
  subtitle?: string;
  subtitleClassName?: string;
}

export function ContextGPTLogo({
  className,
  iconClassName,
  titleClassName,
  subtitle,
  subtitleClassName,
}: ContextGPTLogoProps) {
  return (
    <div className={cn('flex items-center gap-3', className)}>
      <div className={cn('flex h-10 w-10 shrink-0 items-center justify-center rounded-lg bg-primary text-primary-foreground shadow-sm', iconClassName)}>
        <MessageSquare className="h-5 w-5" />
      </div>
      <div className="min-w-0">
        <h1 className={cn('text-lg font-bold leading-none text-foreground', titleClassName)}>
          ContextGPT
        </h1>
        {subtitle && (
          <p className={cn('mt-1 text-sm text-muted-foreground', subtitleClassName)}>
            {subtitle}
          </p>
        )}
      </div>
    </div>
  );
}
