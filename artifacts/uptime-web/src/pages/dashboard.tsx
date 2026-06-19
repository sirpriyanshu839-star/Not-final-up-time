import { Layout } from "@/components/layout";
import { useListMonitors, useGetMonitorsSummary } from "@workspace/api-client-react";
import { Card, CardContent } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Link, useLocation } from "wouter";
import { StatusDot } from "@/components/status-dot";
import { MonitorIcon } from "@/components/monitor-icon";
import { Badge } from "@/components/ui/badge";
import { Skeleton } from "@/components/ui/skeleton";
import { formatDistanceToNow } from "date-fns";
import { motion } from "framer-motion";
import { Globe } from "lucide-react";

export function DashboardPage() {
  const [, setLocation] = useLocation();
  const { data: summary, isLoading: loadingSummary } = useGetMonitorsSummary();
  const { data: monitors, isLoading: loadingMonitors } = useListMonitors();

  return (
    <Layout>
      <div className="flex items-center justify-between mb-8">
        <h1 className="text-3xl font-bold tracking-tight">Monitors</h1>
        <Button asChild className="bg-primary hover:bg-primary/90 text-primary-foreground">
          <Link href="/monitors/new">+ New Monitor</Link>
        </Button>
      </div>

      <div className="grid grid-cols-2 md:grid-cols-4 gap-4 mb-8">
        <Card className="bg-card">
          <CardContent className="p-6">
            <p className="text-sm font-medium text-muted-foreground mb-1">Up Monitors</p>
            <div className="flex items-center gap-2">
              <StatusDot status="up" />
              <h2 className="text-3xl font-bold">{loadingSummary ? <Skeleton className="h-8 w-12" /> : summary?.up || 0}</h2>
            </div>
          </CardContent>
        </Card>
        <Card className="bg-card">
          <CardContent className="p-6">
            <p className="text-sm font-medium text-muted-foreground mb-1">Down Monitors</p>
            <div className="flex items-center gap-2">
              <StatusDot status="down" />
              <h2 className="text-3xl font-bold">{loadingSummary ? <Skeleton className="h-8 w-12" /> : summary?.down || 0}</h2>
            </div>
          </CardContent>
        </Card>
        <Card className="bg-card">
          <CardContent className="p-6">
            <p className="text-sm font-medium text-muted-foreground mb-1">Paused Monitors</p>
            <div className="flex items-center gap-2">
              <StatusDot status="paused" />
              <h2 className="text-3xl font-bold">{loadingSummary ? <Skeleton className="h-8 w-12" /> : summary?.paused || 0}</h2>
            </div>
          </CardContent>
        </Card>
        <Card className="bg-card">
          <CardContent className="p-6">
            <p className="text-sm font-medium text-muted-foreground mb-1">24h Overall Uptime</p>
            <div className="flex items-center gap-2">
              <h2 className="text-3xl font-bold text-primary">
                {loadingSummary ? <Skeleton className="h-8 w-20" /> : `${summary?.overallUptime24h?.toFixed(2) || "100.00"}%`}
              </h2>
            </div>
          </CardContent>
        </Card>
      </div>

      <div className="space-y-4">
        {loadingMonitors ? (
          Array.from({ length: 5 }).map((_, i) => (
            <Card key={i} className="bg-card">
              <CardContent className="p-4 flex items-center justify-between">
                <div className="flex items-center gap-4">
                  <Skeleton className="h-4 w-4 rounded-full" />
                  <div className="space-y-2">
                    <Skeleton className="h-5 w-40" />
                    <Skeleton className="h-4 w-24" />
                  </div>
                </div>
              </CardContent>
            </Card>
          ))
        ) : monitors?.length === 0 ? (
          <Card className="bg-card border-dashed">
            <CardContent className="p-12 text-center flex flex-col items-center justify-center">
              <div className="w-12 h-12 bg-muted rounded-full flex items-center justify-center mb-4">
                <Globe className="h-6 w-6 text-muted-foreground" />
              </div>
              <h3 className="text-lg font-semibold mb-2">No monitors yet</h3>
              <p className="text-muted-foreground mb-6">Create your first monitor to start tracking uptime.</p>
              <Button asChild>
                <Link href="/monitors/new">Create your first monitor</Link>
              </Button>
            </CardContent>
          </Card>
        ) : (
          monitors?.map((monitor, i) => (
            <motion.div
              key={monitor.id}
              initial={{ opacity: 0, y: 10 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ delay: i * 0.05 }}
            >
              <Card 
                className="bg-card hover:border-primary/50 transition-colors cursor-pointer"
                onClick={() => setLocation(`/monitors/${monitor.id}`)}
              >
                <CardContent className="p-4 sm:px-6 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                  <div className="flex items-center gap-4">
                    <StatusDot status={monitor.status} />
                    <div>
                      <div className="flex items-center gap-2 mb-1">
                        <h3 className="font-semibold text-base">{monitor.name}</h3>
                        <Badge variant="outline" className="text-xs font-normal">
                          <MonitorIcon type={monitor.type} className="mr-1 h-3 w-3" />
                          <span className="uppercase">{monitor.type}</span>
                        </Badge>
                      </div>
                      <div className="flex items-center gap-4 text-xs text-muted-foreground">
                        <span className="truncate max-w-[200px] sm:max-w-[300px]">{monitor.target}</span>
                        <span>•</span>
                        <span>Checked {monitor.lastCheckedAt ? formatDistanceToNow(new Date(monitor.lastCheckedAt), { addSuffix: true }) : "never"}</span>
                      </div>
                    </div>
                  </div>
                  
                  <div className="flex items-center gap-6 self-start sm:self-auto">
                    <div className="text-right">
                      <p className="text-xs text-muted-foreground mb-1">24h Uptime</p>
                      <p className={`font-mono font-medium ${monitor.uptime24h && monitor.uptime24h < 99 ? "text-yellow-500" : "text-primary"}`}>
                        {monitor.uptime24h ? `${monitor.uptime24h.toFixed(2)}%` : "N/A"}
                      </p>
                    </div>
                  </div>
                </CardContent>
              </Card>
            </motion.div>
          ))
        )}
      </div>
    </Layout>
  );
}
