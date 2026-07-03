import { useEffect } from 'react';
import { useMetricsStore } from '../store';
import { Progress } from './ui/progress';
import { Badge } from './ui/badge';
import { Loader2, Cpu, HardDrive, Server, Zap, Timer, TrendingUp } from 'lucide-react';
import { cn } from '../lib/utils';

function formatBytes(bytes: number): string {
  if (bytes >= 1024 * 1024 * 1024) return `${(bytes / (1024 * 1024 * 1024)).toFixed(1)} GB`;
  if (bytes >= 1024 * 1024) return `${(bytes / (1024 * 1024)).toFixed(0)} MB`;
  return `${(bytes / 1024).toFixed(0)} KB`;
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

export function LiveStatsPanel() {
  const { currentMetrics, loadCurrentMetrics } = useMetricsStore();

  useEffect(() => {
    loadCurrentMetrics();
    const interval = setInterval(loadCurrentMetrics, 5000);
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
  const kvCachePercentage = (currentMetrics.kvCacheMemory / currentMetrics.totalVRAM) * 10;
  const modelPercentage = (currentMetrics.modelMemory / currentMetrics.totalVRAM) * 100;

  return (
    <div className="flex flex-col h-full">
      <div className="p-4 border-b border-border">
        <div className="flex items-center justify-between mb-2">
          <h3 className="text-sm font-semibold text-foreground">Live Stats</h3>
          <div className="flex items-center gap-1">
            <span className="relative flex h-2 w-2">
              <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-green-400 opacity-75" />
              <span className="relative inline-flex rounded-full h-2 w-2 bg-green-500" />
            </span>
            <span className="text-xs text-muted-foreground">Live</span>
          </div>
        </div>
        <Badge className="text-xs">
          {currentMetrics.gpuName}
        </Badge>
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
          <h4 className="text-xs font-medium text-muted-foreground uppercase tracking-wider">Sessions</h4>

          <div className="grid grid-cols-2 gap-2">
            <StatCard
              icon={Server}
              label="Active"
              value={currentMetrics.activeSessions}
              className="p-2"
            />

            <StatCard
              icon={Zap}
              label="Context Tokens"
              value={currentMetrics.loadedContextTokens.toLocaleString()}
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
            className="p-2"
          />
        </div>
      </div>

      <div className="p-3 border-t border-border">
        <p className="text-xs text-muted-foreground text-center">
          Updates every 5 seconds
        </p>
      </div>
    </div>
  );
}
