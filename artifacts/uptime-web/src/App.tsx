import { Switch, Route, Router as WouterRouter } from "wouter";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { Toaster } from "@/components/ui/toaster";
import { TooltipProvider } from "@/components/ui/tooltip";
import NotFound from "@/pages/not-found";

import { LandingPage } from "./pages/landing";
import { DashboardPage } from "./pages/dashboard";
import { MonitorNewPage } from "./pages/monitor-new";
import { MonitorDetailPage } from "./pages/monitor-detail";
import { MonitorEditPage } from "./pages/monitor-edit";
import { IntegrationsPage } from "./pages/integrations";
import { SettingsPage } from "./pages/settings";
import { PublicStatusPage } from "./pages/status-page";
import { AdminPage } from "./pages/admin";

const queryClient = new QueryClient();

function Router() {
  return (
    <Switch>
      <Route path="/" component={LandingPage} />
      <Route path="/monitors" component={DashboardPage} />
      <Route path="/monitors/new" component={MonitorNewPage} />
      <Route path="/monitors/:id/edit" component={MonitorEditPage} />
      <Route path="/monitors/:id" component={MonitorDetailPage} />
      <Route path="/integrations" component={IntegrationsPage} />
      <Route path="/settings" component={SettingsPage} />
      <Route path="/status/:slug" component={PublicStatusPage} />
      <Route path="/internal-console" component={AdminPage} />
      <Route component={NotFound} />
    </Switch>
  );
}

function App() {
  return (
    <QueryClientProvider client={queryClient}>
      <TooltipProvider>
        <WouterRouter base={import.meta.env.BASE_URL.replace(/\/$/, "")}>
          <div className="dark min-h-screen bg-background text-foreground">
            <Router />
          </div>
        </WouterRouter>
        <Toaster />
      </TooltipProvider>
    </QueryClientProvider>
  );
}

export default App;
