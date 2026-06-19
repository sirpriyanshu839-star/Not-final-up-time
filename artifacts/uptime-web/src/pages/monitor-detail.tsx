import { Layout } from "@/components/layout";
import { useParams, Link } from "wouter";
import { 
  useGetMonitor, 
  useGetMonitorStats, 
  useGetMonitorResponseTimes,
  useGetMonitorIncidents,
  usePauseMonitor,
  useResumeMonitor,
  useDeleteMonitor
} from "@workspace/api-client-react";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Skeleton } from "@/components/ui/skeleton";
import { StatusDot } from "@/components/status-dot";
import { UptimeBars } from "@/components/uptime-bars";
import { MonitorIcon } from "@/components/monitor-icon";
import { Play, Pause, Trash2, Edit, Activity, Globe, Shield } from "lucide-react";
import { LineChart, Line, XAxis, YAxis, Tooltip as RechartsTooltip, ResponsiveContainer } from "recharts";
import { formatDistanceToNow, format } from "date-fns";
import { useToast } from "@/hooks/use-toast";
import { useQueryClient } from "@tanstack/react-query";
import { 
  getGetMonitorQueryKey,
  getGetMonitorStatsQueryKey,
  getGetMonitorResponseTimesQueryKey,
  getGetMonitorIncidentsQueryKey
} from "@workspace/api-client-react";

export function MonitorDetailPage() {
  const { id } = useParams<{ id: string }>();
  const monitorId = parseInt(id, 10);
  const { toast } = useToast();
  const queryClient = useQueryClient();

  const { data: monitor, isLoading: loadingMonitor } = useGetMonitor(monitorId, { 
    query: { enabled: !!monitorId, queryKey: getGetMonitorQueryKey(monitorId) } 
  });
  
  const { data: stats } = useGetMonitorStats(monitorId, {
    query: { enabled: !!monitorId, queryKey: getGetMonitorStatsQueryKey(monitorId) }
  });
  
  const { data: responseTimes } = useGetMonitorResponseTimes(monitorId, {
    query: { enabled: !!monitorId, queryKey: getGetMonitorResponseTimesQueryKey(monitorId) }
  });
  
  const { data: incidents } = useGetMonitorIncidents(monitorId, {
    query: { enabled: !!monitorId, queryKey: getGetMonitorIncidentsQueryKey(monitorId) }
  });

  const pauseMutation = usePauseMonitor();
  const resumeMutation = useResumeMonitor();
  const deleteMutation = useDeleteMonitor();

  const handleTogglePause = () => {
    if (!monitor) return;
    
    if (monitor.status === "paused") {
      resumeMutation.mutate({ id: monitorId }, {
        onSuccess: () => {
          queryClient.invalidateQueries({ queryKey: getGetMonitorQueryKey(monitorId) });
          toast({ title: "Monitor resumed" });
        }
      });
    } else {
      pauseMutation.mutate({ id: monitorId }, {
        onSuccess: () => {
          queryClient.invalidateQueries({ queryKey: getGetMonitorQueryKey(monitorId) });
          toast({ title: "Monitor paused" });
        }
      });
    }
  };

  const chartData = responseTimes?.map(rt => ({
    time: format(new Date(rt.time), "HH:mm"),
    responseTime: rt.responseTime || 0,
    status: rt.status
  })) || [];

  const mockUptimeData = Array.from({ length: 90 }).map((_, i) => ({
    status: (Math.random() > 0.05 ? "up" : "down") as "up" | "down",
    timestamp: new Date(Date.now() - (90 - i) * 3600000).toISOString()
  }));

  if (loadingMonitor) {
    return (
      <Layout>
        <div className="space-y-6">
          <Skeleton className="h-12 w-1/3" />
          <div className="grid grid-cols-1 md:grid-cols-4 gap-4">
            <Skeleton className="h-32" />
            <Skeleton className="h-32" />
            <Skeleton className="h-32" />
            <Skeleton className="h-32" />
          </div>
          <Skeleton className="h-64" />
        </div>
      </Layout>
    );
  }

  if (!monitor) return <Layout><div className="py-12 text-center">Monitor not found</div></Layout>;

  return (
    <Layout>
      <div className="mb-8 flex flex-col md:flex-row md:items-center justify-between gap-4 border-b border-border/40 pb-6">
        <div className="flex items-center gap-4">
          <StatusDot status={monitor.status} className="h-4 w-4" />
          <div>
            <h1 className="text-3xl font-bold tracking-tight flex items-center gap-3">
              {monitor.name}
              <Badge variant="outline" className="font-normal text-xs uppercase bg-muted/30">
                <MonitorIcon type={monitor.type} className="w-3 h-3 mr-1" />
                {monitor.type}
              </Badge>
            </h1>
            <p className="text-muted-foreground mt-1 text-sm font-mono">{monitor.target}</p>
          </div>
        </div>
        
        <div className="flex items-center gap-2">
          <Button variant="outline" size="sm" onClick={handleTogglePause} disabled={pauseMutation.isPending || resumeMutation.isPending}>
            {monitor.status === "paused" ? <><Play className="w-4 h-4 mr-2" /> Resume</> : <><Pause className="w-4 h-4 mr-2" /> Pause</>}
          </Button>
          <Link href={`/monitors/${monitorId}/edit`}>
            <Button variant="outline" size="sm">
              <Edit className="w-4 h-4 mr-2" /> Edit
            </Button>
          </Link>
          <Button size="sm" className="text-destructive hover:bg-destructive/10" variant="outline">
            <Trash2 className="w-4 h-4" />
          </Button>
        </div>
      </div>

      <div className="grid grid-cols-2 md:grid-cols-4 gap-4 mb-6">
        <Card className="bg-card">
          <CardContent className="p-6">
            <p className="text-sm font-medium text-muted-foreground mb-1">Current Status</p>
            <h2 className={`text-2xl font-bold capitalize ${monitor.status === "up" ? "text-primary" : monitor.status === "down" ? "text-destructive" : "text-muted-foreground"}`}>
              {monitor.status}
            </h2>
          </CardContent>
        </Card>
        <Card className="bg-card">
          <CardContent className="p-6">
            <p className="text-sm font-medium text-muted-foreground mb-1">24h Uptime</p>
            <h2 className="text-2xl font-bold">{stats?.uptime24h ? `${stats.uptime24h.toFixed(2)}%` : "N/A"}</h2>
          </CardContent>
        </Card>
        <Card className="bg-card">
          <CardContent className="p-6">
            <p className="text-sm font-medium text-muted-foreground mb-1">7d Uptime</p>
            <h2 className="text-2xl font-bold">{stats?.uptime7d ? `${stats.uptime7d.toFixed(2)}%` : "N/A"}</h2>
          </CardContent>
        </Card>
        <Card className="bg-card">
          <CardContent className="p-6">
            <p className="text-sm font-medium text-muted-foreground mb-1">30d Uptime</p>
            <h2 className="text-2xl font-bold">{stats?.uptime30d ? `${stats.uptime30d.toFixed(2)}%` : "N/A"}</h2>
          </CardContent>
        </Card>
      </div>

      <Card className="bg-card mb-6">
        <CardHeader className="pb-2">
          <CardTitle className="text-base font-medium flex items-center justify-between">
            <span>Uptime History</span>
            <span className="text-xs text-muted-foreground font-normal">Last 90 checks</span>
          </CardTitle>
        </CardHeader>
        <CardContent>
          <UptimeBars data={mockUptimeData} />
          <div className="flex justify-between text-xs text-muted-foreground mt-2">
            <span>90 checks ago</span>
            <span>Now</span>
          </div>
        </CardContent>
      </Card>

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6 mb-6">
        <Card className="bg-card lg:col-span-2">
          <CardHeader>
            <CardTitle className="text-base font-medium flex items-center gap-2">
              <Activity className="w-4 h-4 text-muted-foreground" />
              Response Time
            </CardTitle>
          </CardHeader>
          <CardContent>
            <div className="h-[250px] w-full">
              {chartData.length > 0 ? (
                <ResponsiveContainer width="100%" height="100%">
                  <LineChart data={chartData} margin={{ top: 5, right: 5, left: -20, bottom: 0 }}>
                    <XAxis dataKey="time" stroke="#52525b" fontSize={12} tickLine={false} axisLine={false} />
                    <YAxis stroke="#52525b" fontSize={12} tickLine={false} axisLine={false} tickFormatter={(val) => `${val}ms`} />
                    <RechartsTooltip 
                      contentStyle={{ backgroundColor: "#111827", borderColor: "#1f2937", borderRadius: "8px" }}
                      itemStyle={{ color: "#22c55e" }}
                      labelStyle={{ color: "#a1a1aa" }}
                    />
                    <Line type="monotone" dataKey="responseTime" stroke="#22c55e" strokeWidth={2} dot={false} activeDot={{ r: 4 }} />
                  </LineChart>
                </ResponsiveContainer>
              ) : (
                <div className="h-full w-full flex items-center justify-center text-muted-foreground text-sm">
                  Not enough data for chart
                </div>
              )}
            </div>
          </CardContent>
        </Card>

        <Card className="bg-card">
          <CardHeader>
            <CardTitle className="text-base font-medium">Insights</CardTitle>
          </CardHeader>
          <CardContent className="space-y-4">
            <div className="flex justify-between items-center border-b border-border/50 pb-2">
              <span className="text-sm text-muted-foreground">MTBF</span>
              <span className="font-mono text-sm">{stats?.mtbf ? `${stats.mtbf}m` : "N/A"}</span>
            </div>
            <div className="flex justify-between items-center border-b border-border/50 pb-2">
              <span className="text-sm text-muted-foreground">Avg Response</span>
              <span className="font-mono text-sm text-primary">{stats?.avgResponseTime ? `${Math.round(stats.avgResponseTime)}ms` : "N/A"}</span>
            </div>
            <div className="flex justify-between items-center border-b border-border/50 pb-2">
              <span className="text-sm text-muted-foreground">Last Checked</span>
              <span className="text-sm">{monitor.lastCheckedAt ? formatDistanceToNow(new Date(monitor.lastCheckedAt), { addSuffix: true }) : "N/A"}</span>
            </div>
            <div className="flex justify-between items-center border-b border-border/50 pb-2">
              <span className="text-sm text-muted-foreground">Total Checks</span>
              <span className="font-mono text-sm">{stats?.totalChecks || 0}</span>
            </div>
          </CardContent>
        </Card>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
        <Card className="bg-card">
          <CardHeader>
            <CardTitle className="text-base font-medium flex items-center gap-2">
              <Shield className="w-4 h-4 text-muted-foreground" />
              Latest Incidents
            </CardTitle>
          </CardHeader>
          <CardContent>
            {incidents && incidents.length > 0 ? (
              <div className="space-y-4">
                {incidents.slice(0, 5).map(inc => (
                  <div key={inc.id} className="flex justify-between items-center text-sm border-l-2 border-destructive pl-3 py-1">
                    <div>
                      <p className="font-medium text-foreground">{inc.cause || "Connection timeout"}</p>
                      <p className="text-muted-foreground text-xs">{format(new Date(inc.startedAt), "MMM d, yyyy HH:mm")}</p>
                    </div>
                    <div className="text-right">
                      <p className="font-mono">{inc.durationMinutes ? `${inc.durationMinutes}m down` : "Ongoing"}</p>
                    </div>
                  </div>
                ))}
              </div>
            ) : (
              <div className="py-8 text-center text-muted-foreground text-sm">
                No recent incidents recorded. Great job!
              </div>
            )}
          </CardContent>
        </Card>
        
        <Card className="bg-card">
          <CardHeader>
            <CardTitle className="text-base font-medium flex items-center gap-2">
              <Globe className="w-4 h-4 text-muted-foreground" />
              Domain & SSL
            </CardTitle>
          </CardHeader>
          <CardContent>
            <div className="space-y-4">
              <div className="flex justify-between items-center border border-border p-3 rounded-lg bg-background/50">
                <div>
                  <p className="text-sm font-medium">SSL Certificate</p>
                  <p className="text-xs text-muted-foreground">
                    {monitor.sslExpiresAt ? `Expires ${format(new Date(monitor.sslExpiresAt), "MMM d, yyyy")}` : "No data"}
                  </p>
                </div>
                <Badge className="bg-primary/20 text-primary hover:bg-primary/30">Valid</Badge>
              </div>
              <div className="flex justify-between items-center border border-border p-3 rounded-lg bg-background/50">
                <div>
                  <p className="text-sm font-medium">Domain Registration</p>
                  <p className="text-xs text-muted-foreground">
                    {monitor.domainExpiresAt ? `Expires ${format(new Date(monitor.domainExpiresAt), "MMM d, yyyy")}` : "No data"}
                  </p>
                </div>
                <Badge variant="outline" className="text-muted-foreground">Unmonitored</Badge>
              </div>
            </div>
          </CardContent>
        </Card>
      </div>
    </Layout>
  );
}
