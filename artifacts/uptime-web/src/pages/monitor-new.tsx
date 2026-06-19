import { useState } from "react";
import { Layout } from "@/components/layout";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Switch } from "@/components/ui/switch";
import { Badge } from "@/components/ui/badge";
import { useCreateMonitor } from "@workspace/api-client-react";
import { useLocation } from "wouter";
import { useToast } from "@/hooks/use-toast";
import { MonitorIcon } from "@/components/monitor-icon";

export function MonitorNewPage() {
  const [, setLocation] = useLocation();
  const { toast } = useToast();
  const createMonitor = useCreateMonitor();
  
  const [step, setStep] = useState(1);
  const [formData, setFormData] = useState({
    name: "",
    type: "http" as any,
    target: "",
    interval: 300,
    port: "",
    keyword: "",
    httpMethod: "GET",
    createStatusPage: true,
  });

  const handleNext = () => setStep(s => s + 1);
  const handlePrev = () => setStep(s => s - 1);

  const handleSubmit = () => {
    createMonitor.mutate(
      {
        data: {
          name: formData.name || formData.target,
          type: formData.type,
          target: formData.target,
          interval: formData.interval,
          port: formData.port ? parseInt(formData.port) : undefined,
          keyword: formData.keyword || undefined,
          httpMethod: formData.httpMethod !== "GET" ? formData.httpMethod : undefined,
        }
      },
      {
        onSuccess: (data) => {
          toast({ title: "Monitor created successfully" });
          setLocation(`/monitors/${data.id}`);
        },
        onError: () => {
          toast({ title: "Failed to create monitor", variant: "destructive" });
        }
      }
    );
  };

  return (
    <Layout>
      <div className="max-w-2xl mx-auto py-8">
        <div className="mb-8 flex items-center justify-between">
          <h1 className="text-3xl font-bold tracking-tight">Create Monitor</h1>
          <div className="flex gap-2">
            {[1, 2, 3].map(i => (
              <div key={i} className={`h-2 w-12 rounded-full ${step >= i ? "bg-primary" : "bg-muted"}`} />
            ))}
          </div>
        </div>

        {step === 1 && (
          <Card className="bg-card">
            <CardHeader>
              <CardTitle>What would you like to monitor?</CardTitle>
              <CardDescription>Select the type of monitor and target destination.</CardDescription>
            </CardHeader>
            <CardContent className="space-y-6">
              <div className="space-y-2">
                <Label>Monitor Type</Label>
                <Select value={formData.type} onValueChange={v => setFormData({ ...formData, type: v })}>
                  <SelectTrigger>
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="http"><div className="flex items-center gap-2"><MonitorIcon type="http" /> HTTP(s) / Website</div></SelectItem>
                    <SelectItem value="ping"><div className="flex items-center gap-2"><MonitorIcon type="ping" /> Ping</div></SelectItem>
                    <SelectItem value="port"><div className="flex items-center gap-2"><MonitorIcon type="port" /> Port</div></SelectItem>
                    <SelectItem value="keyword"><div className="flex items-center gap-2"><MonitorIcon type="keyword" /> Keyword</div></SelectItem>
                    <SelectItem value="api"><div className="flex items-center gap-2"><MonitorIcon type="api" /> API</div></SelectItem>
                    <SelectItem value="udp"><div className="flex items-center gap-2"><MonitorIcon type="udp" /> UDP</div></SelectItem>
                  </SelectContent>
                </Select>
              </div>

              <div className="space-y-2">
                <Label>Friendly Name</Label>
                <Input 
                  placeholder="My Awesome Website" 
                  value={formData.name}
                  onChange={e => setFormData({ ...formData, name: e.target.value })}
                />
              </div>

              <div className="space-y-2">
                <Label>URL or IP</Label>
                <Input 
                  placeholder="https://example.com" 
                  value={formData.target}
                  onChange={e => setFormData({ ...formData, target: e.target.value })}
                />
              </div>

              {formData.type === 'port' && (
                <div className="space-y-2">
                  <Label>Port Number</Label>
                  <Input 
                    type="number" 
                    placeholder="8080" 
                    value={formData.port}
                    onChange={e => setFormData({ ...formData, port: e.target.value })}
                  />
                </div>
              )}

              {formData.type === 'keyword' && (
                <div className="space-y-2">
                  <Label>Keyword to find</Label>
                  <Input 
                    placeholder="Success" 
                    value={formData.keyword}
                    onChange={e => setFormData({ ...formData, keyword: e.target.value })}
                  />
                </div>
              )}

              <Button 
                onClick={handleNext} 
                disabled={!formData.target} 
                className="w-full bg-primary hover:bg-primary/90"
              >
                Next Step
              </Button>
            </CardContent>
          </Card>
        )}

        {step === 2 && (
          <Card className="bg-card">
            <CardHeader>
              <CardTitle>Configure checks</CardTitle>
              <CardDescription>Set how often and how we check your target.</CardDescription>
            </CardHeader>
            <CardContent className="space-y-8">
              <div className="space-y-3">
                <Label>Check Interval</Label>
                <div className="grid gap-2">
                  {[
                    { value: 300, label: "5 minutes", tag: "Recommended" },
                    { value: 600, label: "10 minutes", tag: "" },
                    { value: 1800, label: "30 minutes", tag: "" },
                    { value: 3600, label: "1 hour", tag: "" },
                  ].map(opt => (
                    <button
                      key={opt.value}
                      type="button"
                      onClick={() => setFormData({ ...formData, interval: opt.value })}
                      className={`flex items-center justify-between px-4 py-3 rounded-lg border text-sm transition-colors text-left
                        ${formData.interval === opt.value
                          ? "border-primary bg-primary/10 text-primary"
                          : "border-border bg-background/50 text-foreground hover:border-primary/40"}`}
                    >
                      <span>{opt.label}</span>
                      {opt.tag && (
                        <Badge className="bg-primary/10 text-primary text-[10px]">{opt.tag}</Badge>
                      )}
                    </button>
                  ))}
                  <div className="flex items-center justify-between px-4 py-3 rounded-lg border border-border/40 bg-muted/30 opacity-60 cursor-not-allowed">
                    <span className="text-sm text-muted-foreground">1 minute</span>
                    <Badge variant="outline" className="text-[10px] text-yellow-500 border-yellow-500/30">Pro / Admin only</Badge>
                  </div>
                </div>
                <p className="text-xs text-muted-foreground">
                  ℹ️ We add a small random delay to checks to avoid aggressive traffic patterns.
                </p>
              </div>

              <div className="space-y-4">
                <Label>Advanced Settings</Label>
                <div className="grid gap-4 border border-border p-4 rounded-lg bg-background/50">
                  <div className="flex items-center justify-between">
                    <div className="space-y-0.5">
                      <Label>SSL & Domain Expiry Alerts</Label>
                      <p className="text-xs text-muted-foreground">Get notified before certificates expire</p>
                    </div>
                    <Switch defaultChecked />
                  </div>
                  
                  {formData.type === 'http' || formData.type === 'api' ? (
                    <div className="space-y-2 pt-4 border-t border-border">
                      <Label>HTTP Method</Label>
                      <Select value={formData.httpMethod} onValueChange={v => setFormData({ ...formData, httpMethod: v })}>
                        <SelectTrigger><SelectValue /></SelectTrigger>
                        <SelectContent>
                          <SelectItem value="GET">GET</SelectItem>
                          <SelectItem value="POST">POST</SelectItem>
                          <SelectItem value="PUT">PUT</SelectItem>
                          <SelectItem value="HEAD">HEAD</SelectItem>
                        </SelectContent>
                      </Select>
                    </div>
                  ) : null}
                </div>
              </div>

              <div className="flex gap-4">
                <Button variant="outline" onClick={handlePrev} className="w-1/3">Back</Button>
                <Button onClick={handleNext} className="w-2/3 bg-primary hover:bg-primary/90">Next Step</Button>
              </div>
            </CardContent>
          </Card>
        )}

        {step === 3 && (
          <Card className="bg-card">
            <CardHeader>
              <CardTitle>Notifications & Status Page</CardTitle>
              <CardDescription>How should we notify you when things go wrong?</CardDescription>
            </CardHeader>
            <CardContent className="space-y-8">
              <div className="space-y-4">
                <Label>Alert Contacts</Label>
                <div className="grid gap-3">
                  <div className="flex items-center justify-between border border-border p-3 rounded-lg bg-background/50">
                    <div className="flex items-center gap-3">
                      <div className="w-2 h-2 rounded-full bg-primary" />
                      <span className="font-medium">Account Email</span>
                    </div>
                    <Switch defaultChecked />
                  </div>
                  <div className="flex items-center justify-between border border-border p-3 rounded-lg bg-background/50 opacity-60">
                    <div className="flex items-center gap-3">
                      <div className="w-2 h-2 rounded-full bg-muted-foreground" />
                      <span className="font-medium flex items-center gap-2">SMS <Badge variant="secondary" className="text-[10px]">Upcoming</Badge></span>
                    </div>
                    <Switch disabled />
                  </div>
                  <div className="flex items-center justify-between border border-border p-3 rounded-lg bg-background/50 opacity-60">
                    <div className="flex items-center gap-3">
                      <div className="w-2 h-2 rounded-full bg-muted-foreground" />
                      <span className="font-medium flex items-center gap-2">Voice Call <Badge variant="secondary" className="text-[10px]">Upcoming</Badge></span>
                    </div>
                    <Switch disabled />
                  </div>
                  <div className="flex items-center justify-between border border-border p-3 rounded-lg bg-background/50 opacity-60">
                    <div className="flex items-center gap-3">
                      <div className="w-2 h-2 rounded-full bg-muted-foreground" />
                      <span className="font-medium flex items-center gap-2">Push Notification <Badge variant="secondary" className="text-[10px]">Upcoming</Badge></span>
                    </div>
                    <Switch disabled />
                  </div>
                </div>
              </div>

              <div className="space-y-4 pt-4 border-t border-border">
                <div className="flex items-center justify-between">
                  <div className="space-y-0.5">
                    <Label>Add to public status page</Label>
                    <p className="text-xs text-muted-foreground">Make this monitor visible on your status page</p>
                  </div>
                  <Switch 
                    checked={formData.createStatusPage} 
                    onCheckedChange={v => setFormData({ ...formData, createStatusPage: v })} 
                  />
                </div>
              </div>

              <div className="flex gap-4 pt-4">
                <Button variant="outline" onClick={handlePrev} className="w-1/3" disabled={createMonitor.isPending}>Back</Button>
                <Button 
                  onClick={handleSubmit} 
                  className="w-2/3 bg-primary hover:bg-primary/90"
                  disabled={createMonitor.isPending}
                >
                  {createMonitor.isPending ? "Creating..." : "Create Monitor"}
                </Button>
              </div>
            </CardContent>
          </Card>
        )}
      </div>
    </Layout>
  );
}
