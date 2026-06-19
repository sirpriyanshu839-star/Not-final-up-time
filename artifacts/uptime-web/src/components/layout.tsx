import { Link, useLocation } from "wouter";
import { Activity } from "lucide-react";
import { Button } from "@/components/ui/button";

export function Layout({ children }: { children: React.ReactNode }) {
  const [location] = useLocation();

  const isPublicPage = location.startsWith('/status/');
  const isLanding = location === '/';

  if (isPublicPage) {
    return <div className="min-h-screen flex flex-col">{children}</div>;
  }

  return (
    <div className="min-h-screen flex flex-col">
      <header className="sticky top-0 z-50 w-full border-b border-border/40 bg-background/95 backdrop-blur supports-[backdrop-filter]:bg-background/60">
        <div className="container mx-auto flex h-14 max-w-screen-2xl items-center px-4 md:px-8">
          <Link href="/" className="flex items-center gap-2 mr-6 text-foreground font-semibold tracking-tight">
            <Activity className="h-5 w-5 text-primary" />
            <span>UptimeWatch</span>
          </Link>

          {!isLanding && (
            <nav className="flex items-center gap-6 text-sm font-medium text-muted-foreground">
              <Link href="/monitors" className={`transition-colors hover:text-foreground ${location.startsWith('/monitors') ? 'text-foreground' : ''}`}>Dashboard</Link>
              <Link href="/integrations" className={`transition-colors hover:text-foreground ${location.startsWith('/integrations') ? 'text-foreground' : ''}`}>Integrations</Link>
              <Link href="/settings" className={`transition-colors hover:text-foreground ${location.startsWith('/settings') ? 'text-foreground' : ''}`}>Settings</Link>
            </nav>
          )}

          <div className="flex flex-1 items-center justify-end space-x-2 text-sm font-medium">
            {isLanding ? (
              <Button asChild variant="default" size="sm" className="bg-primary text-primary-foreground hover:bg-primary/90">
                <Link href="/monitors">Get started</Link>
              </Button>
            ) : (
              <Button asChild variant="default" size="sm" className="bg-primary text-primary-foreground hover:bg-primary/90">
                <Link href="/monitors/new">+ New Monitor</Link>
              </Button>
            )}
          </div>
        </div>
      </header>

      <main className="flex-1 container mx-auto max-w-screen-2xl px-4 py-8 md:px-8">
        {children}
      </main>
      
      <footer className="py-6 md:px-8 md:py-0 border-t border-border/40">
        <div className="container flex flex-col items-center justify-between gap-4 md:h-16 md:flex-row max-w-screen-2xl px-4">
          <p className="text-sm leading-loose text-muted-foreground text-center md:text-left">
            Built for developers by UptimeWatch.
          </p>
        </div>
      </footer>
    </div>
  );
}
