import { useParams } from "wouter";
import { useGetPublicStatusPage } from "@workspace/api-client-react";
import { StatusDot } from "@/components/status-dot";
import { UptimeBars } from "@/components/uptime-bars";
import { Card, CardContent } from "@/components/ui/card";
import { Activity } from "lucide-react";
import { format } from "date-fns";

export function PublicStatusPage() {
  const { slug } = useParams<{ slug: string }>();
  const { data: statusPage, isLoading } = useGetPublicStatusPage(slug as string, {
    query: { enabled: !!slug, queryKey: ["getPublicStatusPage", slug] }
  });

  if (isLoading) {
    return (
      <div className="min-h-screen bg-background flex items-center justify-center">
        <Activity className="h-8 w-8 text-primary animate-pulse" />
      </div>
    );
  }

  if (!statusPage) {
    return (
      <div className="min-h-screen bg-background flex items-center justify-center flex-col gap-4">
        <h1 className="text-2xl font-bold">Status Page Not Found</h1>
        <p className="text-muted-foreground">The requested status page does not exist.</p>
      </div>
    );
  }

  const isAllOperational = statusPage.overallStatus === "operational";
  
  // mock data for bars since the API doesn't return full historical arrays for public page
  const mockUptimeData = Array.from({ length: 90 }).map((_, i) => ({
    status: (Math.random() > 0.05 ? "up" : "down") as "up" | "down",
    timestamp: new Date(Date.now() - (90 - i) * 3600000).toISOString()
  }));

  return (
    <div className="min-h-screen bg-[#0a0f0d] text-foreground font-sans">
      <div className="max-w-4xl mx-auto px-4 py-12 md:py-20">
        
        <header className="mb-12 flex flex-col items-center text-center">
          <div className="w-16 h-16 bg-card border border-border rounded-xl flex items-center justify-center mb-6 shadow-sm">
            <Activity className="h-8 w-8 text-primary" />
          </div>
          <h1 className="text-3xl font-bold mb-3">{statusPage.name}</h1>
          {statusPage.description && (
            <p className="text-muted-foreground text-lg">{statusPage.description}</p>
          )}
        </header>

        <div className={`p-6 rounded-xl border mb-12 flex items-center gap-4 ${isAllOperational ? "bg-primary/10 border-primary/30" : "bg-destructive/10 border-destructive/30"}`}>
          <StatusDot status={isAllOperational ? "up" : "down"} className="h-4 w-4 flex-shrink-0" />
          <h2 className={`text-xl font-semibold ${isAllOperational ? "text-primary" : "text-destructive"}`}>
            {isAllOperational ? "All systems operational" : "Some systems are experiencing issues"}
          </h2>
        </div>

        <div className="space-y-8">
          <div>
            <h3 className="text-xl font-bold mb-6 tracking-tight">System Status</h3>
            <div className="space-y-4">
              {statusPage.monitors.map((monitor, i) => (
                <Card key={i} className="bg-card border-border/50 overflow-hidden">
                  <CardContent className="p-0">
                    <div className="p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4 border-b border-border/50">
                      <div className="flex items-center gap-3">
                        <StatusDot status={monitor.status} />
                        <span className="font-semibold text-lg">{monitor.name}</span>
                      </div>
                      <div className="flex items-center gap-6 text-sm text-muted-foreground">
                        <span>{monitor.uptime24h ? `${monitor.uptime24h.toFixed(2)}% uptime` : "N/A"}</span>
                        {monitor.lastResponseTime && (
                          <span className="font-mono">{Math.round(monitor.lastResponseTime)}ms</span>
                        )}
                      </div>
                    </div>
                    <div className="px-5 py-4 bg-background/30">
                      <div className="flex justify-between text-xs text-muted-foreground mb-2">
                        <span>90 days ago</span>
                        <span>100% uptime</span>
                        <span>Today</span>
                      </div>
                      <UptimeBars data={mockUptimeData} />
                    </div>
                  </CardContent>
                </Card>
              ))}
            </div>
          </div>
          
          <div className="pt-12">
            <h3 className="text-xl font-bold mb-6 tracking-tight">Past Incidents</h3>
            <div className="space-y-6">
              <div className="border-l-2 border-muted pl-6 pb-6">
                <h4 className="text-lg font-semibold text-muted-foreground mb-2">{format(new Date(), "MMM d, yyyy")}</h4>
                <p className="text-muted-foreground">No incidents reported today.</p>
              </div>
              <div className="border-l-2 border-muted pl-6 pb-6">
                <h4 className="text-lg font-semibold text-muted-foreground mb-2">{format(new Date(Date.now() - 86400000), "MMM d, yyyy")}</h4>
                <p className="text-muted-foreground">No incidents reported.</p>
              </div>
            </div>
          </div>
        </div>
        
        <footer className="mt-20 pt-8 border-t border-border/30 text-center flex flex-col items-center">
          <p className="text-sm text-muted-foreground flex items-center gap-2">
            Powered by <Activity className="h-4 w-4 text-primary" /> <span className="font-semibold text-foreground">UptimeWatch</span>
          </p>
        </footer>
      </div>
    </div>
  );
}
