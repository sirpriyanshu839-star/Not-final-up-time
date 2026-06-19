import { useEffect, useState } from "react";
import { useParams, useLocation } from "wouter";
import { Layout } from "@/components/layout";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Slider } from "@/components/ui/slider";
import { useGetMonitor, useUpdateMonitor, getGetMonitorQueryKey } from "@workspace/api-client-react";
import { useToast } from "@/hooks/use-toast";
import { MonitorIcon } from "@/components/monitor-icon";
import { useQueryClient } from "@tanstack/react-query";
import { ArrowLeft, Save } from "lucide-react";

export function MonitorEditPage() {
  const { id } = useParams<{ id: string }>();
  const monitorId = parseInt(id, 10);
  const [, setLocation] = useLocation();
  const { toast } = useToast();
  const queryClient = useQueryClient();

  const { data: monitor, isLoading } = useGetMonitor(monitorId, {
    query: { enabled: !!monitorId, queryKey: getGetMonitorQueryKey(monitorId) },
  });

  const updateMonitor = useUpdateMonitor();

  const [form, setForm] = useState({
    name: "",
    type: "http" as string,
    target: "",
    interval: 300,
    port: "",
    keyword: "",
    httpMethod: "GET",
    responseTimeThreshold: "",
  });

  useEffect(() => {
    if (monitor) {
      setForm({
        name: monitor.name ?? "",
        type: monitor.type ?? "http",
        target: monitor.target ?? "",
        interval: monitor.interval ?? 300,
        port: monitor.port ? String(monitor.port) : "",
        keyword: monitor.keyword ?? "",
        httpMethod: monitor.httpMethod ?? "GET",
        responseTimeThreshold: monitor.responseTimeThreshold
          ? String(monitor.responseTimeThreshold)
          : "",
      });
    }
  }, [monitor]);

  const handleSave = () => {
    updateMonitor.mutate(
      {
        id: monitorId,
        data: {
          name: form.name || form.target,
          type: form.type as any,
          target: form.target,
          interval: form.interval,
          port: form.port ? parseInt(form.port) : undefined,
          keyword: form.keyword || undefined,
          httpMethod: form.httpMethod !== "GET" ? form.httpMethod : undefined,
          responseTimeThreshold: form.responseTimeThreshold
            ? parseInt(form.responseTimeThreshold)
            : undefined,
        },
      },
      {
        onSuccess: () => {
          queryClient.invalidateQueries({ queryKey: getGetMonitorQueryKey(monitorId) });
          toast({ title: "Monitor updated successfully" });
          setLocation(`/monitors/${monitorId}`);
        },
        onError: () => {
          toast({ title: "Failed to update monitor", variant: "destructive" });
        },
      },
    );
  };

  if (isLoading) {
    return (
      <Layout>
        <div className="flex items-center justify-center py-32">
          <div className="h-8 w-8 rounded-full border-2 border-primary border-t-transparent animate-spin" />
        </div>
      </Layout>
    );
  }

  if (!monitor) {
    return (
      <Layout>
        <div className="text-center py-32 text-muted-foreground">Monitor not found.</div>
      </Layout>
    );
  }

  return (
    <Layout>
      <div className="max-w-2xl mx-auto py-8">
        <div className="mb-8 flex items-center gap-4">
          <Button
            variant="ghost"
            size="sm"
            onClick={() => setLocation(`/monitors/${monitorId}`)}
            className="text-muted-foreground hover:text-foreground"
          >
            <ArrowLeft className="w-4 h-4 mr-1" /> Back
          </Button>
          <h1 className="text-3xl font-bold tracking-tight">Edit Monitor</h1>
        </div>

        <div className="space-y-6">
          <Card className="bg-card">
            <CardHeader>
              <CardTitle>Basic Settings</CardTitle>
              <CardDescription>Change what this monitor tracks.</CardDescription>
            </CardHeader>
            <CardContent className="space-y-5">
              <div className="space-y-2">
                <Label>Monitor Type</Label>
                <Select
                  value={form.type}
                  onValueChange={(v) => setForm({ ...form, type: v })}
                >
                  <SelectTrigger>
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="http">
                      <div className="flex items-center gap-2">
                        <MonitorIcon type="http" /> HTTP(s) / Website
                      </div>
                    </SelectItem>
                    <SelectItem value="ping">
                      <div className="flex items-center gap-2">
                        <MonitorIcon type="ping" /> Ping
                      </div>
                    </SelectItem>
                    <SelectItem value="port">
                      <div className="flex items-center gap-2">
                        <MonitorIcon type="port" /> Port
                      </div>
                    </SelectItem>
                    <SelectItem value="keyword">
                      <div className="flex items-center gap-2">
                        <MonitorIcon type="keyword" /> Keyword
                      </div>
                    </SelectItem>
                    <SelectItem value="api">
                      <div className="flex items-center gap-2">
                        <MonitorIcon type="api" /> API
                      </div>
                    </SelectItem>
                    <SelectItem value="udp">
                      <div className="flex items-center gap-2">
                        <MonitorIcon type="udp" /> UDP
                      </div>
                    </SelectItem>
                  </SelectContent>
                </Select>
              </div>

              <div className="space-y-2">
                <Label>Friendly Name</Label>
                <Input
                  placeholder="My Website"
                  value={form.name}
                  onChange={(e) => setForm({ ...form, name: e.target.value })}
                />
              </div>

              <div className="space-y-2">
                <Label>URL or IP Address</Label>
                <Input
                  placeholder="https://example.com"
                  value={form.target}
                  onChange={(e) => setForm({ ...form, target: e.target.value })}
                />
              </div>

              {form.type === "port" && (
                <div className="space-y-2">
                  <Label>Port Number</Label>
                  <Input
                    type="number"
                    placeholder="8080"
                    value={form.port}
                    onChange={(e) => setForm({ ...form, port: e.target.value })}
                  />
                </div>
              )}

              {form.type === "keyword" && (
                <div className="space-y-2">
                  <Label>Keyword to find</Label>
                  <Input
                    placeholder="Success"
                    value={form.keyword}
                    onChange={(e) => setForm({ ...form, keyword: e.target.value })}
                  />
                </div>
              )}
            </CardContent>
          </Card>

          <Card className="bg-card">
            <CardHeader>
              <CardTitle>Check Settings</CardTitle>
              <CardDescription>Configure frequency and alert thresholds.</CardDescription>
            </CardHeader>
            <CardContent className="space-y-6">
              <div className="space-y-3">
                <div className="flex justify-between items-center">
                  <Label>Check Interval</Label>
                  <span className="font-mono text-sm text-primary">
                    {form.interval < 60
                      ? `${form.interval}s`
                      : `${form.interval / 60} minute${form.interval / 60 !== 1 ? "s" : ""}`}
                  </span>
                </div>
                <Slider
                  min={60}
                  max={86400}
                  step={60}
                  value={[form.interval]}
                  onValueChange={([v]) => setForm({ ...form, interval: v })}
                />
                <div className="flex justify-between text-xs text-muted-foreground">
                  <span>1m</span>
                  <span>5m</span>
                  <span>1h</span>
                  <span>24h</span>
                </div>
              </div>

              {(form.type === "http" || form.type === "api") && (
                <>
                  <div className="space-y-2">
                    <Label>HTTP Method</Label>
                    <Select
                      value={form.httpMethod}
                      onValueChange={(v) => setForm({ ...form, httpMethod: v })}
                    >
                      <SelectTrigger>
                        <SelectValue />
                      </SelectTrigger>
                      <SelectContent>
                        <SelectItem value="GET">GET</SelectItem>
                        <SelectItem value="POST">POST</SelectItem>
                        <SelectItem value="PUT">PUT</SelectItem>
                        <SelectItem value="HEAD">HEAD</SelectItem>
                      </SelectContent>
                    </Select>
                  </div>

                  <div className="space-y-2">
                    <Label>Slow Response Threshold (ms)</Label>
                    <Input
                      type="number"
                      placeholder="e.g. 2000 — alert if response takes longer"
                      value={form.responseTimeThreshold}
                      onChange={(e) =>
                        setForm({ ...form, responseTimeThreshold: e.target.value })
                      }
                    />
                    <p className="text-xs text-muted-foreground">
                      Leave blank to disable slow-response alerts.
                    </p>
                  </div>
                </>
              )}
            </CardContent>
          </Card>

          <div className="flex gap-4">
            <Button
              variant="outline"
              onClick={() => setLocation(`/monitors/${monitorId}`)}
              className="w-1/3"
              disabled={updateMonitor.isPending}
            >
              Cancel
            </Button>
            <Button
              onClick={handleSave}
              className="w-2/3 bg-primary hover:bg-primary/90"
              disabled={updateMonitor.isPending || !form.target}
            >
              {updateMonitor.isPending ? (
                "Saving..."
              ) : (
                <>
                  <Save className="w-4 h-4 mr-2" /> Save Changes
                </>
              )}
            </Button>
          </div>
        </div>
      </div>
    </Layout>
  );
}
