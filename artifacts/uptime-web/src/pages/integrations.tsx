import { useState, useEffect, useCallback } from "react";
import { Layout } from "@/components/layout";
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { motion } from "framer-motion";
import { useToast } from "@/hooks/use-toast";

const BASE = import.meta.env.BASE_URL.replace(/\/$/, "");

function TelegramConnectCard() {
  const { toast } = useToast();
  const [status, setStatus] = useState<{ connected: boolean; chat_id?: string; connected_at?: string } | null>(null);
  const [loading, setLoading] = useState(false);
  const [connecting, setConnecting] = useState(false);
  const [pollTimer, setPollTimer] = useState<ReturnType<typeof setInterval> | null>(null);

  const checkStatus = useCallback(async () => {
    try {
      const res = await fetch(`${BASE}/api/telegram/status`);
      const data = await res.json();
      setStatus(data);
      return data.connected as boolean;
    } catch {
      return false;
    }
  }, []);

  useEffect(() => {
    checkStatus();
    return () => { if (pollTimer) clearInterval(pollTimer); };
  }, []);

  const handleConnect = async () => {
    setLoading(true);
    try {
      const res = await fetch(`${BASE}/api/telegram/connect-code`, { method: "POST" });
      const data = await res.json();
      setConnecting(true);
      window.open(data.deep_link, "_blank");

      const iv = setInterval(async () => {
        const connected = await checkStatus();
        if (connected) {
          clearInterval(iv);
          setPollTimer(null);
          setConnecting(false);
          toast({ title: "✅ Telegram Connected!", description: "You'll now receive DOWN/UP alerts." });
        }
      }, 3000);
      setPollTimer(iv);
    } catch {
      toast({ title: "Error", description: "Could not generate connection code.", variant: "destructive" });
    } finally {
      setLoading(false);
    }
  };

  const handleDisconnect = async () => {
    if (pollTimer) { clearInterval(pollTimer); setPollTimer(null); }
    try {
      await fetch(`${BASE}/api/telegram/disconnect`, { method: "DELETE" });
      setStatus({ connected: false });
      toast({ title: "Telegram disconnected" });
    } catch {
      toast({ title: "Error", description: "Could not disconnect.", variant: "destructive" });
    }
  };

  return (
    <Card className={`bg-card h-full flex flex-col border-2 transition-colors ${status?.connected ? "border-green-500/40" : "hover:border-primary/30"}`}>
      <CardHeader className="pb-4">
        <div className="flex items-start justify-between">
          <div className="w-10 h-10 rounded bg-[#229ED9]/10 border border-[#229ED9]/20 flex items-center justify-center text-xl">
            ✈️
          </div>
          {status?.connected ? (
            <Badge className="bg-green-500/10 text-green-400 border-green-500/20">Connected</Badge>
          ) : connecting ? (
            <Badge variant="outline" className="text-yellow-400 border-yellow-500/30 animate-pulse">Waiting...</Badge>
          ) : (
            <Badge variant="outline" className="text-muted-foreground">Available</Badge>
          )}
        </div>
        <CardTitle className="text-lg mt-4">Telegram</CardTitle>
        <CardDescription className="text-sm min-h-[40px]">
          {status?.connected
            ? `Connected · Chat ID: ${status.chat_id || "—"}`
            : "Get instant DOWN/UP alerts on your phone via Telegram bot."}
        </CardDescription>
      </CardHeader>
      <CardContent className="mt-auto pt-0 space-y-2">
        {status?.connected ? (
          <>
            <p className="text-xs text-muted-foreground">
              Connected {status.connected_at ? new Date(status.connected_at).toLocaleDateString() : ""}
            </p>
            <Button
              variant="outline"
              className="w-full border-red-500/30 text-red-400 hover:bg-red-500/10 hover:text-red-400"
              onClick={handleDisconnect}
            >
              Disconnect Telegram
            </Button>
          </>
        ) : connecting ? (
          <div className="space-y-3">
            <p className="text-xs text-muted-foreground text-center">
              Open Telegram → press <strong>Start</strong> → return here.
            </p>
            <div className="w-full h-1 bg-muted rounded overflow-hidden">
              <div className="h-full bg-[#229ED9] animate-[pulse_1.5s_ease-in-out_infinite] w-2/3 rounded" />
            </div>
            <Button variant="ghost" size="sm" className="w-full text-xs"
              onClick={() => { if (pollTimer) { clearInterval(pollTimer); setPollTimer(null); } setConnecting(false); }}>
              Cancel
            </Button>
          </div>
        ) : (
          <Button
            className="w-full bg-[#229ED9] hover:bg-[#1a8fc9] text-white"
            onClick={handleConnect}
            disabled={loading}
          >
            {loading ? "Generating link..." : "Connect Telegram"}
          </Button>
        )}
      </CardContent>
    </Card>
  );
}

const OTHER_INTEGRATIONS = [
  { type: "discord", name: "Discord", desc: "Send alerts to Discord channels via Webhook.", status: "soon" },
  { type: "slack", name: "Slack", desc: "Notify your team in Slack channels.", status: "soon" },
  { type: "teams", name: "Microsoft Teams", desc: "Alert your organization in Teams.", status: "soon" },
  { type: "webhook", name: "Webhook", desc: "POST to any custom endpoint.", status: "soon" },
  { type: "pagerduty", name: "PagerDuty", desc: "Trigger incidents in PagerDuty.", status: "soon" },
  { type: "opsgenie", name: "Opsgenie", desc: "Create alerts in Opsgenie.", status: "soon" },
  { type: "email", name: "Email", desc: "Classic email notifications.", status: "active" },
  { type: "sms", name: "SMS Messages", desc: "Text messages for critical alerts.", status: "upcoming" },
  { type: "voice", name: "Voice Call", desc: "Automated phone calls to wake you up.", status: "upcoming" },
  { type: "push", name: "Push Notifications", desc: "Mobile app notifications.", status: "upcoming" },
  { type: "api", name: "REST API", desc: "Access your data programmatically.", status: "active" },
];

export function IntegrationsPage() {
  return (
    <Layout>
      <div className="mb-8 max-w-2xl">
        <h1 className="text-3xl font-bold tracking-tight mb-2">Integrations</h1>
        <p className="text-muted-foreground text-lg">
          Connect UptimeWatch with your favorite tools to get notified when things go wrong.
        </p>
      </div>

      <div className="mb-8">
        <h2 className="text-lg font-semibold mb-4">Available Now</h2>
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-4">
          <motion.div initial={{ opacity: 0, scale: 0.95 }} animate={{ opacity: 1, scale: 1 }}>
            <TelegramConnectCard />
          </motion.div>
          {OTHER_INTEGRATIONS.filter(i => i.status === "active").map((integration, idx) => (
            <motion.div key={integration.type} initial={{ opacity: 0, scale: 0.95 }} animate={{ opacity: 1, scale: 1 }} transition={{ delay: (idx + 1) * 0.05 }}>
              <IntegrationCard integration={integration} />
            </motion.div>
          ))}
        </div>
      </div>

      <div>
        <h2 className="text-lg font-semibold mb-4 text-muted-foreground">Coming Soon</h2>
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-4">
          {OTHER_INTEGRATIONS.filter(i => i.status !== "active").map((integration, idx) => (
            <motion.div key={integration.type} initial={{ opacity: 0, scale: 0.95 }} animate={{ opacity: 1, scale: 1 }} transition={{ delay: idx * 0.04 }}>
              <IntegrationCard integration={integration} />
            </motion.div>
          ))}
        </div>
      </div>
    </Layout>
  );
}

function IntegrationCard({ integration }: { integration: (typeof OTHER_INTEGRATIONS)[0] }) {
  return (
    <Card className="bg-card h-full flex flex-col hover:border-primary/30 transition-colors">
      <CardHeader className="pb-4">
        <div className="flex items-start justify-between">
          <div className="w-10 h-10 rounded bg-muted flex items-center justify-center font-bold text-muted-foreground border border-border/50">
            {integration.name.substring(0, 1)}
          </div>
          {integration.status === "active" ? (
            <Badge className="bg-primary/10 text-primary hover:bg-primary/20">Available</Badge>
          ) : integration.status === "soon" ? (
            <Badge variant="outline" className="text-muted-foreground">Coming soon</Badge>
          ) : (
            <Badge variant="secondary" className="bg-muted text-muted-foreground">Upcoming</Badge>
          )}
        </div>
        <CardTitle className="text-lg mt-4">{integration.name}</CardTitle>
        <CardDescription className="text-sm min-h-[40px]">{integration.desc}</CardDescription>
      </CardHeader>
      <CardContent className="mt-auto pt-0">
        <Button
          variant={integration.status === "active" ? "default" : "outline"}
          className={integration.status === "active" ? "w-full bg-primary text-primary-foreground hover:bg-primary/90" : "w-full"}
          disabled={integration.status !== "active"}
        >
          {integration.status === "active" ? "Connect" : "Not available"}
        </Button>
      </CardContent>
    </Card>
  );
}
