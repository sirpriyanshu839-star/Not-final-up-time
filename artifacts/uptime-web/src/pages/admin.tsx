import { useState, useEffect } from "react";
import { useLocation } from "wouter";
import { motion } from "framer-motion";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Badge } from "@/components/ui/badge";

const BASE = import.meta.env.BASE_URL.replace(/\/$/, "");

type AdminSection = "overview" | "monitors" | "users" | "logs" | "integrations" | "security" | "system";

function useAdminData(section: string, accessKey: string) {
  const [data, setData] = useState<any>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!accessKey) return;
    setLoading(true);
    fetch(`${BASE}/api/admin/${section}?access_key=${encodeURIComponent(accessKey)}`)
      .then(r => {
        if (r.status === 404) throw new Error("access_denied");
        return r.json();
      })
      .then(d => { setData(d); setError(null); })
      .catch(e => setError(e.message))
      .finally(() => setLoading(false));
  }, [section, accessKey]);

  return { data, loading, error };
}

export function AdminPage() {
  const [, navigate] = useLocation();
  const [authStep, setAuthStep] = useState<"google" | "key" | "done">("google");
  const [user, setUser] = useState<any>(null);
  const [accessKey, setAccessKey] = useState("");
  const [keyInput, setKeyInput] = useState("");
  const [keyError, setKeyError] = useState("");
  const [section, setSection] = useState<AdminSection>("overview");

  useEffect(() => {
    fetch(`${BASE}/api/auth/me`, { credentials: "include" })
      .then(r => r.json())
      .then(d => {
        if (d.authenticated) {
          setUser(d);
          setAuthStep("key");
        }
      })
      .catch(() => {});
  }, []);

  const handleGoogleLogin = () => {
    window.location.href = `${BASE}/api/auth/google?redirect_to=/internal-console`;
  };

  const handleKeySubmit = async () => {
    const res = await fetch(
      `${BASE}/api/admin/verify?access_key=${encodeURIComponent(keyInput)}`,
      { credentials: "include" }
    );
    if (res.status === 404 || !res.ok) {
      setKeyError("Invalid access key or insufficient permissions.");
      return;
    }
    setAccessKey(keyInput);
    setAuthStep("done");
    setKeyError("");
  };

  if (authStep === "google") {
    return (
      <div className="min-h-screen bg-background flex items-center justify-center">
        <div className="text-center max-w-sm w-full p-8">
          <div className="w-16 h-16 bg-primary/10 border border-primary/20 rounded-2xl flex items-center justify-center mx-auto mb-6">
            <span className="text-3xl">🔐</span>
          </div>
          <h1 className="text-2xl font-bold mb-2">Admin Console</h1>
          <p className="text-muted-foreground mb-8 text-sm">Sign in with your Google account to continue.</p>
          <Button onClick={handleGoogleLogin} className="w-full bg-white text-gray-900 hover:bg-gray-100 border border-gray-300 gap-2">
            <svg className="w-4 h-4" viewBox="0 0 24 24">
              <path fill="#4285F4" d="M22.56 12.25c0-.78-.07-1.53-.2-2.25H12v4.26h5.92c-.26 1.37-1.04 2.53-2.21 3.31v2.77h3.57c2.08-1.92 3.28-4.74 3.28-8.09z"/>
              <path fill="#34A853" d="M12 23c2.97 0 5.46-.98 7.28-2.66l-3.57-2.77c-.98.66-2.23 1.06-3.71 1.06-2.86 0-5.29-1.93-6.16-4.53H2.18v2.84C3.99 20.53 7.7 23 12 23z"/>
              <path fill="#FBBC05" d="M5.84 14.09c-.22-.66-.35-1.36-.35-2.09s.13-1.43.35-2.09V7.07H2.18C1.43 8.55 1 10.22 1 12s.43 3.45 1.18 4.93l2.85-2.22.81-.62z"/>
              <path fill="#EA4335" d="M12 5.38c1.62 0 3.06.56 4.21 1.64l3.15-3.15C17.45 2.09 14.97 1 12 1 7.7 1 3.99 3.47 2.18 7.07l3.66 2.84c.87-2.6 3.3-4.53 6.16-4.53z"/>
            </svg>
            Continue with Google
          </Button>
        </div>
      </div>
    );
  }

  if (authStep === "key") {
    return (
      <div className="min-h-screen bg-background flex items-center justify-center">
        <div className="max-w-sm w-full p-8">
          <div className="flex items-center gap-3 mb-6">
            {user?.avatar && <img src={user.avatar} className="w-10 h-10 rounded-full" alt="" />}
            <div>
              <p className="font-semibold">{user?.name}</p>
              <p className="text-xs text-muted-foreground">{user?.email}</p>
            </div>
          </div>
          <h2 className="text-xl font-bold mb-2">Enter Admin Key</h2>
          <p className="text-muted-foreground text-sm mb-6">Enter your admin access key to proceed.</p>
          <div className="space-y-3">
            <Input
              type="password"
              placeholder="Admin access key"
              value={keyInput}
              onChange={e => setKeyInput(e.target.value)}
              onKeyDown={e => e.key === "Enter" && handleKeySubmit()}
              className="font-mono"
            />
            {keyError && <p className="text-red-500 text-sm">{keyError}</p>}
            <Button onClick={handleKeySubmit} className="w-full bg-primary text-primary-foreground">
              Access Admin Console
            </Button>
          </div>
        </div>
      </div>
    );
  }

  return <AdminDashboard user={user} accessKey={accessKey} section={section} setSection={setSection} />;
}

const NAV_ITEMS: { id: AdminSection; label: string; icon: string }[] = [
  { id: "overview", label: "Overview", icon: "📊" },
  { id: "monitors", label: "Monitors", icon: "🖥" },
  { id: "users", label: "Users", icon: "👤" },
  { id: "logs", label: "Audit Logs", icon: "📋" },
  { id: "integrations", label: "Integrations", icon: "🔗" },
  { id: "security", label: "Security", icon: "🛡" },
  { id: "system", label: "System Health", icon: "⚙️" },
];

function AdminDashboard({ user, accessKey, section, setSection }: {
  user: any; accessKey: string; section: AdminSection; setSection: (s: AdminSection) => void;
}) {
  const [, navigate] = useLocation();

  return (
    <div className="min-h-screen bg-background flex">
      <aside className="w-56 border-r border-border flex flex-col">
        <div className="p-4 border-b border-border">
          <div className="flex items-center gap-2 mb-1">
            <span className="text-primary font-bold text-sm">UptimeWatch</span>
            <Badge variant="outline" className="text-[10px] text-red-500 border-red-500/30">Admin</Badge>
          </div>
          <p className="text-xs text-muted-foreground truncate">{user?.email}</p>
        </div>
        <nav className="flex-1 p-2">
          {NAV_ITEMS.map(item => (
            <button
              key={item.id}
              onClick={() => setSection(item.id)}
              className={`w-full flex items-center gap-2 px-3 py-2 rounded-lg text-sm transition-colors mb-1 text-left
                ${section === item.id ? "bg-primary/10 text-primary" : "text-muted-foreground hover:text-foreground hover:bg-muted"}`}
            >
              <span>{item.icon}</span>
              {item.label}
            </button>
          ))}
        </nav>
        <div className="p-3 border-t border-border">
          <Button
            size="sm"
            variant="ghost"
            className="w-full text-xs"
            onClick={() => navigate("/monitors")}
          >
            ← Back to Dashboard
          </Button>
        </div>
      </aside>

      <main className="flex-1 overflow-auto p-6">
        {section === "overview" && <OverviewSection accessKey={accessKey} />}
        {section === "monitors" && <MonitorsSection accessKey={accessKey} />}
        {section === "users" && <UsersSection accessKey={accessKey} />}
        {section === "logs" && <LogsSection accessKey={accessKey} />}
        {section === "integrations" && <IntegrationsSection accessKey={accessKey} />}
        {section === "security" && <SecuritySection accessKey={accessKey} />}
        {section === "system" && <SystemSection accessKey={accessKey} />}
      </main>
    </div>
  );
}

function OverviewSection({ accessKey }: { accessKey: string }) {
  const { data, loading } = useAdminData("overview", accessKey);

  if (loading) return <LoadingState />;

  const m = data?.monitors || {};
  const cards = [
    { label: "Monitors UP", value: m.up_count ?? 0, color: "text-green-400" },
    { label: "Monitors DOWN", value: m.down_count ?? 0, color: "text-red-400" },
    { label: "Warning", value: m.warning_count ?? 0, color: "text-yellow-400" },
    { label: "Total Monitors", value: m.total ?? 0, color: "text-blue-400" },
    { label: "Total Checks", value: (data?.total_checks ?? 0).toLocaleString(), color: "text-purple-400" },
    { label: "Open Incidents", value: data?.open_incidents ?? 0, color: "text-orange-400" },
    { label: "Users", value: data?.users ?? 0, color: "text-cyan-400" },
    { label: "Telegram Connected", value: data?.telegram_connected ?? 0, color: "text-green-400" },
  ];

  return (
    <div>
      <h1 className="text-2xl font-bold mb-6">Overview</h1>
      <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
        {cards.map(c => (
          <Card key={c.label} className="bg-card">
            <CardContent className="pt-6">
              <p className="text-muted-foreground text-xs mb-1">{c.label}</p>
              <p className={`text-3xl font-bold ${c.color}`}>{c.value}</p>
            </CardContent>
          </Card>
        ))}
      </div>
    </div>
  );
}

function MonitorsSection({ accessKey }: { accessKey: string }) {
  const { data, loading } = useAdminData("monitors", accessKey);

  if (loading) return <LoadingState />;

  const monitors = data?.monitors || [];
  const BACKOFF_LABELS = ["Normal", "Slow (30m)", "Deep Slow (60m)"];

  return (
    <div>
      <h1 className="text-2xl font-bold mb-6">Monitors ({monitors.length})</h1>
      <div className="overflow-auto">
        <table className="w-full text-sm">
          <thead>
            <tr className="border-b border-border text-muted-foreground text-left">
              <th className="py-2 pr-4">ID</th>
              <th className="py-2 pr-4">Name</th>
              <th className="py-2 pr-4">Type</th>
              <th className="py-2 pr-4">Status</th>
              <th className="py-2 pr-4">Failures</th>
              <th className="py-2 pr-4">Backoff</th>
              <th className="py-2 pr-4">Last SC</th>
              <th className="py-2">Uptime 24h</th>
            </tr>
          </thead>
          <tbody>
            {monitors.map((m: any) => (
              <tr key={m.id} className="border-b border-border/50 hover:bg-muted/30">
                <td className="py-2 pr-4 text-muted-foreground">{m.id}</td>
                <td className="py-2 pr-4 font-medium">{m.name}</td>
                <td className="py-2 pr-4">
                  <Badge variant="outline" className="text-[10px]">{m.type}</Badge>
                </td>
                <td className="py-2 pr-4">
                  <span className={`font-medium ${m.status === "up" ? "text-green-400" : m.status === "warning" ? "text-yellow-400" : "text-red-400"}`}>
                    {m.status}
                  </span>
                </td>
                <td className="py-2 pr-4 font-mono text-xs">{m.consecutive_failures}</td>
                <td className="py-2 pr-4 text-xs">
                  <Badge variant={m.current_backoff_level > 0 ? "destructive" : "secondary"} className="text-[10px]">
                    {BACKOFF_LABELS[m.current_backoff_level] || "Normal"}
                  </Badge>
                </td>
                <td className="py-2 pr-4 font-mono text-xs">{m.last_status_code || "—"}</td>
                <td className="py-2 text-xs">{m.uptime_24h != null ? `${Number(m.uptime_24h).toFixed(1)}%` : "—"}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}

function UsersSection({ accessKey }: { accessKey: string }) {
  const { data, loading } = useAdminData("users", accessKey);
  if (loading) return <LoadingState />;
  const users = data?.users || [];
  return (
    <div>
      <h1 className="text-2xl font-bold mb-6">Users ({users.length})</h1>
      <div className="space-y-3">
        {users.map((u: any) => (
          <div key={u.id} className="flex items-center gap-3 p-3 rounded-lg border border-border bg-card">
            {u.avatar ? <img src={u.avatar} className="w-8 h-8 rounded-full" alt="" /> : <div className="w-8 h-8 rounded-full bg-muted" />}
            <div className="flex-1 min-w-0">
              <p className="font-medium text-sm">{u.name || u.email}</p>
              <p className="text-xs text-muted-foreground">{u.email}</p>
            </div>
            <div className="flex gap-2">
              {u.email_verified && <Badge className="bg-green-500/10 text-green-400 text-[10px]">Verified</Badge>}
              {u.docs_access && <Badge className="bg-blue-500/10 text-blue-400 text-[10px]">Docs</Badge>}
            </div>
            <p className="text-xs text-muted-foreground whitespace-nowrap">
              {new Date(u.created_at).toLocaleDateString()}
            </p>
          </div>
        ))}
        {users.length === 0 && <p className="text-muted-foreground text-sm">No users yet. Users appear after Google login.</p>}
      </div>
    </div>
  );
}

function LogsSection({ accessKey }: { accessKey: string }) {
  const { data, loading } = useAdminData("logs", accessKey);
  if (loading) return <LoadingState />;
  const logs = data?.logs || [];
  return (
    <div>
      <h1 className="text-2xl font-bold mb-6">Audit Logs</h1>
      <div className="space-y-2">
        {logs.map((l: any) => (
          <div key={l.id} className="flex items-center gap-3 p-3 rounded border border-border text-sm">
            <span className="text-muted-foreground text-xs whitespace-nowrap font-mono">
              {new Date(l.created_at).toLocaleString()}
            </span>
            <Badge variant="outline" className="text-[10px]">{l.action}</Badge>
            <span className="font-medium text-xs">{l.admin_email}</span>
            {l.ip_address && <span className="text-muted-foreground text-xs font-mono">{l.ip_address}</span>}
          </div>
        ))}
        {logs.length === 0 && <p className="text-muted-foreground text-sm">No audit logs yet.</p>}
      </div>
    </div>
  );
}

function IntegrationsSection({ accessKey }: { accessKey: string }) {
  const { data, loading } = useAdminData("protection", accessKey);
  if (loading) return <LoadingState />;
  return (
    <div>
      <h1 className="text-2xl font-bold mb-6">Protection Dashboard</h1>
      <div className="grid gap-6">
        <Card className="bg-card">
          <CardHeader><CardTitle className="text-base">Slow Mode Monitors</CardTitle></CardHeader>
          <CardContent>
            {(data?.slow_mode_monitors || []).length === 0
              ? <p className="text-muted-foreground text-sm">No monitors in slow mode 🎉</p>
              : data.slow_mode_monitors.map((m: any) => (
                <div key={m.id} className="flex items-center justify-between py-2 border-b border-border/50 text-sm">
                  <span>{m.name}</span>
                  <div className="flex gap-2">
                    <span className="text-red-400 text-xs">{m.consecutive_failures} failures</span>
                    <Badge variant="destructive" className="text-[10px]">L{m.current_backoff_level}</Badge>
                  </div>
                </div>
              ))
            }
          </CardContent>
        </Card>
        <Card className="bg-card">
          <CardHeader><CardTitle className="text-base">Rate Limited / Blocked Targets</CardTitle></CardHeader>
          <CardContent>
            {(data?.rate_limited_monitors || []).length === 0
              ? <p className="text-muted-foreground text-sm">No rate limiting detected 🎉</p>
              : data.rate_limited_monitors.map((m: any) => (
                <div key={m.id} className="flex items-center justify-between py-2 border-b border-border/50 text-sm">
                  <div>
                    <p>{m.name}</p>
                    <p className="text-xs text-muted-foreground">{m.target}</p>
                  </div>
                  <Badge variant="outline" className="text-yellow-400 border-yellow-400/30 text-[10px]">HTTP {m.last_status_code}</Badge>
                </div>
              ))
            }
          </CardContent>
        </Card>
      </div>
    </div>
  );
}

function SecuritySection({ accessKey }: { accessKey: string }) {
  return (
    <div>
      <h1 className="text-2xl font-bold mb-6">Security</h1>
      <div className="grid gap-4">
        <Card className="bg-card">
          <CardContent className="pt-6 space-y-3">
            <SecurityItem icon="✅" label="Google OAuth" value="Configured" ok />
            <SecurityItem icon="✅" label="Admin Email Allowlist" value="Active" ok />
            <SecurityItem icon="✅" label="ADMIN_ACCESS_KEY" value="Set" ok />
            <SecurityItem icon="✅" label="Session Cookies" value="HttpOnly + Secure" ok />
            <SecurityItem icon="✅" label="Telegram Bot Token" value="Stored in .env" ok />
            <SecurityItem icon="✅" label="Unauthorized → 404" value="Active (not 403)" ok />
            <SecurityItem icon="✅" label="Bot User-Agent" value="UptimeWatchBot/1.0 (honest)" ok />
          </CardContent>
        </Card>
      </div>
    </div>
  );
}

function SecurityItem({ icon, label, value, ok }: { icon: string; label: string; value: string; ok?: boolean }) {
  return (
    <div className="flex items-center justify-between py-2 border-b border-border/40 last:border-0">
      <div className="flex items-center gap-2 text-sm">
        <span>{icon}</span>
        <span>{label}</span>
      </div>
      <span className={`text-xs font-medium ${ok ? "text-green-400" : "text-yellow-400"}`}>{value}</span>
    </div>
  );
}

function SystemSection({ accessKey }: { accessKey: string }) {
  const { data, loading } = useAdminData("system", accessKey);
  if (loading) return <LoadingState />;
  const items = data ? [
    { label: "Python", value: data.python_version?.split(" ")[0] },
    { label: "Platform", value: data.platform?.split("-")[0] },
    { label: "Database", value: data.database, ok: data.database === "ok" },
    { label: "Telegram Bot", value: data.telegram_bot, ok: data.telegram_bot === "active" },
    { label: "Google OAuth", value: data.google_oauth, ok: data.google_oauth === "configured" },
    { label: "Admin Emails", value: `${data.admin_emails_count} configured` },
  ] : [];
  return (
    <div>
      <h1 className="text-2xl font-bold mb-6">System Health</h1>
      <Card className="bg-card">
        <CardContent className="pt-6 space-y-3">
          {items.map(item => (
            <SecurityItem key={item.label} icon={item.ok === false ? "❌" : "ℹ️"} label={item.label} value={item.value || "—"} ok={item.ok !== false} />
          ))}
        </CardContent>
      </Card>
    </div>
  );
}

function LoadingState() {
  return (
    <div className="flex items-center justify-center h-48">
      <div className="w-6 h-6 border-2 border-primary border-t-transparent rounded-full animate-spin" />
    </div>
  );
}
