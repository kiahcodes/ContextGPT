import { useEffect, useState } from 'react';
import { useMetricsStore } from '../store';
import { Card, CardContent, CardHeader, CardTitle } from '../components/ui/card';
import { Badge } from '../components/ui/badge';
import { Button } from '../components/ui/button';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '../components/ui/tabs';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '../components/ui/select';
import {
  LineChart,
  Line,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  ResponsiveContainer,
  AreaChart,
  Area,
  BarChart,
  Bar
} from 'recharts';
import {
  Activity,
  Cpu,
  HardDrive,
  Server,
  Timer,
  TrendingUp,
  Zap,
  RefreshCw
} from 'lucide-react';
import type { GPUMetrics } from '../api';

function formatBytes(bytes: number): string {
  if (bytes >= 1024 * 1024 * 1024) return `${(bytes / (1024 * 1024 * 1024)).toFixed(1)} GB`;
  if (bytes >= 1024 * 1024) return `${(bytes / (1024 * 1024)).toFixed(0)} MB`;
  return `${(bytes / 1024).toFixed(0)} KB`;
}

function formatTime(dateString: string): string {
  return new Date(dateString).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
}

function StatCard({
  icon: Icon,
  title,
  value,
  subValue,
  color = 'text-primary'
}: {
  icon: React.ElementType;
  title: string;
  value: string | number;
  subValue?: string;
  color?: string;
}) {
  return (
    <Card>
      <CardContent className="p-4">
        <div className="flex items-start justify-between">
          <div className="flex items-center gap-3">
            <div className={`p-2 rounded-lg bg-accent ${color}`}>
              <Icon className="h-5 w-5" />
            </div>
            <div>
              <p className="text-sm text-muted-foreground">{title}</p>
              <p className="text-2xl font-bold text-foreground">{value}</p>
              {subValue && <p className="text-xs text-muted-foreground">{subValue}</p>}
            </div>
          </div>
        </div>
      </CardContent>
    </Card>
  );
}

export function MonitoringPage() {
  const { currentMetrics, metricsHistory, loadCurrentMetrics, loadMetricsHistory } = useMetricsStore();
  const [timeRange, setTimeRange] = useState('1h');
  const [autoRefresh, setAutoRefresh] = useState(true);

  useEffect(() => {
    loadCurrentMetrics();
    loadMetricsHistory();
  }, [loadCurrentMetrics, loadMetricsHistory]);

  useEffect(() => {
    if (autoRefresh) {
      const interval = setInterval(loadCurrentMetrics, 5000);
      return () => clearInterval(interval);
    }
  }, [autoRefresh, loadCurrentMetrics]);

  const chartData = metricsHistory.map((m, i) => ({
    time: formatTime(m.timestamp),
    vram: Math.round(m.usedVRAM / 1024),
    kvCache: Math.round(m.kvCacheMemory / 1024),
    tps: m.tokensPerSecond.toFixed(1),
    sessions: m.activeSessions,
    index: i
  }));

  const latestMetrics: GPUMetrics | null = currentMetrics || (metricsHistory.length > 0 ? metricsHistory[metricsHistory.length - 1] : null);

  return (
    <div className="min-h-screen bg-background">
      <div className="border-b border-border bg-card/50 backdrop-blur-sm sticky top-0 z-10">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
          <div className="py-6">
            <div className="flex items-center justify-between">
              <div>
                <h1 className="text-2xl font-bold text-foreground">System Monitoring</h1>
                <p className="text-sm text-muted-foreground mt-1">
                  Real-time GPU performance metrics
                </p>
              </div>
              <div className="flex items-center gap-3">
                <Select value={timeRange} onValueChange={setTimeRange}>
                  <SelectTrigger className="w-32">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="1h">Last 1 hour</SelectItem>
                    <SelectItem value="6h">Last 6 hours</SelectItem>
                    <SelectItem value="24h">Last 24 hours</SelectItem>
                  </SelectContent>
                </Select>
                <Button
                  variant="outline"
                  size="sm"
                  onClick={() => {
                    loadCurrentMetrics();
                    loadMetricsHistory();
                  }}
                >
                  <RefreshCw className="mr-2 h-4 w-4" />
                  Refresh
                </Button>
                <Button
                  variant={autoRefresh ? "default" : "outline"}
                  size="sm"
                  onClick={() => setAutoRefresh(!autoRefresh)}
                >
                  <Activity className="mr-2 h-4 w-4" />
                  {autoRefresh ? 'Live' : 'Paused'}
                </Button>
              </div>
            </div>
          </div>
        </div>
      </div>

      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8">
        {/* System info */}
        {latestMetrics && (
          <Card className="mb-8 bg-gradient-to-r from-card via-accent/30 to-card border">
            <CardContent className="p-6">
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-4">
                  <div className="p-4 rounded-lg bg-primary shadow-sm">
                    <Cpu className="h-8 w-8 text-primary-foreground" />
                  </div>
                  <div>
                    <p className="text-xs text-muted-foreground uppercase tracking-wider">GPU</p>
                    <h2 className="text-xl font-bold text-foreground">{latestMetrics.gpuName}</h2>
                    <div className="flex items-center gap-2 mt-1">
                      <Badge className="bg-green-500/10 text-green-600 border-green-500/20">
                        Online
                      </Badge>
                      <span className="text-sm text-muted-foreground">
                        {autoRefresh && (
                          <span className="flex items-center gap-1">
                            <span className="relative flex h-2 w-2">
                              <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-green-400 opacity-75" />
                              <span className="relative inline-flex rounded-full h-2 w-2 bg-green-500" />
                            </span>
                            Connected
                          </span>
                        )}
                      </span>
                    </div>
                  </div>
                </div>
                <div className="text-right">
                  <p className="text-xs text-muted-foreground">Total VRAM</p>
                  <p className="text-3xl font-bold text-foreground">{formatBytes(latestMetrics.totalVRAM)}</p>
                </div>
              </div>
            </CardContent>
          </Card>
        )}

        {/* Stats grid */}
        {latestMetrics && (
          <div className="grid grid-cols-2 md:grid-cols-4 gap-4 mb-8">
            <StatCard
              icon={HardDrive}
              title="VRAM Usage"
              value={`${formatBytes(latestMetrics.usedVRAM)}`}
              subValue={`${((latestMetrics.usedVRAM / latestMetrics.totalVRAM) * 100).toFixed(1)}%`}
              color="text-purple-500"
            />
            <StatCard
              icon={Server}
              title="Active Sessions"
              value={latestMetrics.activeSessions}
              color="text-green-500"
            />
            <StatCard
              icon={Zap}
              title="Tokens/sec"
              value={latestMetrics.tokensPerSecond.toFixed(1)}
              color="text-primary"
            />
            <StatCard
              icon={Timer}
              title="Avg. Latency"
              value={`${latestMetrics.averageLatency.toFixed(0)}ms`}
              color="text-yellow-600"
            />
          </div>
        )}

        {/* Charts */}
        <Tabs defaultValue="vram" className="space-y-6">
          <TabsList>
            <TabsTrigger value="vram">VRAM Usage</TabsTrigger>
            <TabsTrigger value="tokens">Token Generation</TabsTrigger>
            <TabsTrigger value="sessions">Sessions</TabsTrigger>
            <TabsTrigger value="cache">Cache Stats</TabsTrigger>
          </TabsList>

          <TabsContent value="vram">
            <Card>
              <CardHeader>
                <CardTitle className="flex items-center gap-2">
                  <HardDrive className="h-5 w-5 text-purple-500" />
                  VRAM & KV Cache Memory (GB)
                </CardTitle>
              </CardHeader>
              <CardContent>
                <div className="h-[300px]">
                  <ResponsiveContainer width="100%" height="100%">
                    <AreaChart data={chartData}>
                      <CartesianGrid strokeDasharray="3 3" className="stroke-border" />
                      <XAxis
                        dataKey="time"
                        className="text-muted-foreground"
                        tick={{ fill: 'hsl(var(--muted-foreground))', fontSize: 12 }}
                        interval="preserveStartEnd"
                      />
                      <YAxis
                        className="text-muted-foreground"
                        tick={{ fill: 'hsl(var(--muted-foreground))', fontSize: 12 }}
                        tickFormatter={(v) => `${v}GB`}
                      />
                      <Tooltip
                        contentStyle={{
                          backgroundColor: 'hsl(var(--card))',
                          border: '1px solid hsl(var(--border))',
                          borderRadius: '8px'
                        }}
                        labelStyle={{ color: 'hsl(var(--foreground))' }}
                        itemStyle={{ color: 'hsl(var(--foreground))' }}
                      />
                      <Area
                        type="monotone"
                        dataKey="vram"
                        stroke="#8b5cf6"
                        fill="#8b5cf6"
                        fillOpacity={0.2}
                        name="VRAM"
                      />
                      <Area
                        type="monotone"
                        dataKey="kvCache"
                        stroke="hsl(var(--primary))"
                        fill="hsl(var(--primary))"
                        fillOpacity={0.2}
                        name="KV Cache"
                      />
                    </AreaChart>
                  </ResponsiveContainer>
                </div>
              </CardContent>
            </Card>
          </TabsContent>

          <TabsContent value="tokens">
            <Card>
              <CardHeader>
                <CardTitle className="flex items-center gap-2">
                  <TrendingUp className="h-5 w-5 text-primary" />
                  Tokens per Second
                </CardTitle>
              </CardHeader>
              <CardContent>
                <div className="h-[300px]">
                  <ResponsiveContainer width="100%" height="100%">
                    <LineChart data={chartData}>
                      <CartesianGrid strokeDasharray="3 3" className="stroke-border" />
                      <XAxis
                        dataKey="time"
                        className="text-muted-foreground"
                        tick={{ fill: 'hsl(var(--muted-foreground))', fontSize: 12 }}
                        interval="preserveStartEnd"
                      />
                      <YAxis
                        className="text-muted-foreground"
                        tick={{ fill: 'hsl(var(--muted-foreground))', fontSize: 12 }}
                      />
                      <Tooltip
                        contentStyle={{
                          backgroundColor: 'hsl(var(--card))',
                          border: '1px solid hsl(var(--border))',
                          borderRadius: '8px'
                        }}
                        labelStyle={{ color: 'hsl(var(--foreground))' }}
                        itemStyle={{ color: 'hsl(var(--foreground))' }}
                      />
                      <Line
                        type="monotone"
                        dataKey="tps"
                        stroke="hsl(var(--primary))"
                        strokeWidth={2}
                        dot={false}
                        name="Tokens/sec"
                      />
                    </LineChart>
                  </ResponsiveContainer>
                </div>
              </CardContent>
            </Card>
          </TabsContent>

          <TabsContent value="sessions">
            <Card>
              <CardHeader>
                <CardTitle className="flex items-center gap-2">
                  <Server className="h-5 w-5 text-green-500" />
                  Active Sessions
                </CardTitle>
              </CardHeader>
              <CardContent>
                <div className="h-[300px]">
                  <ResponsiveContainer width="100%" height="100%">
                    <BarChart data={chartData}>
                      <CartesianGrid strokeDasharray="3 3" className="stroke-border" />
                      <XAxis
                        dataKey="time"
                        className="text-muted-foreground"
                        tick={{ fill: 'hsl(var(--muted-foreground))', fontSize: 12 }}
                        interval="preserveStartEnd"
                      />
                      <YAxis
                        className="text-muted-foreground"
                        tick={{ fill: 'hsl(var(--muted-foreground))', fontSize: 12 }}
                      />
                      <Tooltip
                        contentStyle={{
                          backgroundColor: 'hsl(var(--card))',
                          border: '1px solid hsl(var(--border))',
                          borderRadius: '8px'
                        }}
                        labelStyle={{ color: 'hsl(var(--foreground))' }}
                        itemStyle={{ color: 'hsl(var(--foreground))' }}
                      />
                      <Bar
                        dataKey="sessions"
                        fill="#10b981"
                        radius={[4, 4, 0, 0]}
                        name="Sessions"
                      />
                    </BarChart>
                  </ResponsiveContainer>
                </div>
              </CardContent>
            </Card>
          </TabsContent>

          <TabsContent value="cache">
            <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
              {latestMetrics && (
                <>
                  <Card>
                    <CardHeader>
                      <CardTitle className="flex items-center gap-2">
                        <Activity className="h-5 w-5 text-primary" />
                        Prefix Cache Hit Rate
                      </CardTitle>
                    </CardHeader>
                    <CardContent>
                      <div className="text-center py-8">
                        <p className="text-5xl font-bold text-primary">
                          {(latestMetrics.prefixCacheHitRate * 100).toFixed(1)}%
                        </p>
                        <p className="text-sm text-muted-foreground mt-2">
                          of context prefixes served from cache
                        </p>
                      </div>
                    </CardContent>
                  </Card>

                  <Card>
                    <CardHeader>
                      <CardTitle className="flex items-center gap-2">
                        <Zap className="h-5 w-5 text-yellow-600" />
                        Context Tokens Loaded
                      </CardTitle>
                    </CardHeader>
                    <CardContent>
                      <div className="text-center py-8">
                        <p className="text-5xl font-bold text-foreground">
                          {latestMetrics.loadedContextTokens.toLocaleString()}
                        </p>
                        <p className="text-sm text-muted-foreground mt-2">
                          tokens in current context
                        </p>
                      </div>
                    </CardContent>
                  </Card>
                </>
              )}
            </div>
          </TabsContent>
        </Tabs>
      </div>
    </div>
  );
}
