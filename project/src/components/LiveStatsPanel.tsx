import { useEffect } from 'react';
import { useFilesStore, useMetricsStore } from '../store';
import { Progress } from './ui/progress';
import { Badge } from './ui/badge';
import { Loader2, Cpu, HardDrive, Server, Zap, Timer, TrendingUp, FileText } from 'lucide-react';
import { cn } from '../lib/utils';

interface LiveStatsPanelProps {
  className?: string;
}

const METRICS_REFRESH_INTERVAL_MS = 3000;

function formatBytes(bytes: number): string {
  if (bytes >= 1024 * 1024 * 1024) return `${(bytes / (1024 * 1024 * 1024)).toFixed(1)} GB`;
  if (bytes >= 1024 * 1024) return `${(bytes / (1024 * 1024)).toFixed(0)} MB`;
  return `${(bytes / 1024).toFixed(0)} KB`;
}

function formatNumber(num: number): string {
  if (num >= 1000) return `${(num / 1000).toFixed(1)}k`;
  return num.toString();
}

function StatCard({
  icon: Icon,
  label,
  value,
  subValue,
  progress,
  className
}: {
  icon: React.ElementType;
  label: string;
  value: string | number;
  subValue?: string;
  progress?: number;
  className?: string;
}) {
  return (
    <div className={cn("p-3 rounded-lg bg-accent/30 border border-border/50", className)}>
      <div className="flex items-center justify-between mb-2">
        <div className="flex items-center gap-2">
          <Icon className="h-4 w-4 text-primary" />
          <span className="text-xs text-muted-foreground">{label}</span>
        </div>
        {subValue && (
          <Badge variant="secondary" className="text-xs">
            {subValue}
          </Badge>
        )}
      </div>
      <p className="text-lg font-bold text-foreground">{value}</p>
      {progress !== undefined && (
        <Progress value={progress} className="h-1.5 mt-2" />
      )}
    </div>
  );
}

export function LiveStatsPanel({ className }: LiveStatsPanelProps) {
  const { currentMetrics, loadCurrentMetrics } = useMetricsStore();
  const { sessionFiles } = useFilesStore();

  useEffect(() => {
    loadCurrentMetrics().catch(() => undefined);
    const interval = setInterval(() => {
      loadCurrentMetrics().catch(() => undefined);
    }, METRICS_REFRESH_INTERVAL_MS);
    return () => clearInterval(interval);
  }, [loadCurrentMetrics]);

  if (!currentMetrics) {
    return (
      <div className="flex items-center justify-center h-32">
        <Loader2 className="h-6 w-6 animate-spin text-muted-foreground" />
      </div>
    );
  }

  const vramPercentage = (currentMetrics.usedVRAM / currentMetrics.totalVRAM) * 100;
  const kvCachePercentage = (currentMetrics.kvCacheMemory / currentMetrics.totalVRAM) * 100;
  const modelPercentage = (currentMetrics.modelMemory / currentMetrics.totalVRAM) * 100;
  const selectedContextTokens = sessionFiles
    .filter((file) => file.isSelected)
    .reduce((sum, file) => sum + file.tokenCount, 0);
  const maxContextTokens = 128000;
  const contextMemoryPercentage = (selectedContextTokens / maxContextTokens) * 100;
  const contextMemoryProgress = Math.min(contextMemoryPercentage, 100);
  const isContextOverLimit = selectedContextTokens > 100000;

  return (
    <div className={cn("flex flex-col h-full min-h-0", className)}>
      <div className="p-4 border-b border-border">
          <h3 className="text-sm font-semibold text-foreground">Live Stats</h3>
      </div>

      <div className="flex-1 overflow-auto p-4 space-y-3">
          <div className="space-y-2">
            <h4 className="text-xs font-medium text-muted-foreground uppercase tracking-wider">Memory</h4>

          <StatCard
            icon={HardDrive}
            label="VRAM Usage"
            value={`${formatBytes(currentMetrics.usedVRAM)} / ${formatBytes(currentMetrics.totalVRAM)}`}
            subValue={`${vramPercentage.toFixed(1)}%`}
            progress={vramPercentage}
            className={cn(
              vramPercentage > 90 && "border-destructive/50",
              vramPercentage > 75 && vramPercentage <= 90 && "border-yellow-500/50"
            )}
          />

          <StatCard
            icon={FileText}
            label="Context Memory"
            value={`${formatNumber(selectedContextTokens)} / ${formatNumber(maxContextTokens)}`}
            subValue={`${contextMemoryPercentage.toFixed(1)}%`}
            progress={contextMemoryProgress}
            className={cn(
              isContextOverLimit && "border-destructive/50",
              contextMemoryPercentage > 75 && !isContextOverLimit && "border-yellow-500/50"
            )}
          />

          <div className="grid grid-cols-2 gap-2">
            <div className="p-3 rounded-lg bg-accent/30 border border-border/50">
              <div className="flex items-center gap-2 mb-1">
                <div className="w-2 h-2 rounded-full bg-blue-500" />
                <span className="text-xs text-muted-foreground">Model</span>
              </div>
              <p className="text-sm font-semibold text-foreground">
                {formatBytes(currentMetrics.modelMemory)}
              </p>
              <p className="text-xs text-muted-foreground">{modelPercentage.toFixed(1)}%</p>
            </div>

            <div className="p-3 rounded-lg bg-accent/30 border border-border/50">
              <div className="flex items-center gap-2 mb-1">
                <div className="w-2 h-2 rounded-full bg-purple-500" />
                <span className="text-xs text-muted-foreground">KV Cache</span>
              </div>
              <p className="text-xs font-semibold text-foreground">
                {formatBytes(currentMetrics.kvCacheMemory)}
              </p>
              <p className="text-xs text-muted-foreground">{kvCachePercentage.toFixed(1)}%</p>
            </div>
          </div>
        </div>

          <div className="space-y-2">
            <h4 className="text-xs font-medium text-muted-foreground uppercase tracking-wider">Current Requests</h4>

          <div className="grid grid-cols-2 gap-2">
            <StatCard
              icon={Server}
              label="Running"
              value={currentMetrics.runningRequests}
              className="p-2"
            />

            <StatCard
              icon={Zap}
              label="Waiting"
              value={currentMetrics.waitingRequests}
              className="p-2"
            />
          </div>
        </div>

          <div className="space-y-2">
            <h4 className="text-xs font-medium text-muted-foreground uppercase tracking-wider">Performance</h4>

          <div className="grid grid-cols-2 gap-2">
            <StatCard
              icon={TrendingUp}
              label="Cache Hit Rate"
              value={`${(currentMetrics.prefixCacheHitRate * 100).toFixed(1)}%`}
              className="p-2"
            />

            <StatCard
              icon={Cpu}
              label="Tokens/sec"
              value={currentMetrics.tokensPerSecond.toFixed(1)}
              className="p-2"
            />
          </div>

          <StatCard
            icon={Timer}
            label="Avg. Latency"
            value={`${currentMetrics.averageLatency.toFixed(0)}ms`}
            subValue={`${currentMetrics.promptTokensTotal.toLocaleString()} prompt tokens`}
            className="p-2"
          />
        </div>
      </div>
    </div>
  );
}
