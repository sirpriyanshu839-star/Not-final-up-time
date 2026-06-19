import { Globe, Key, Target, Server, Activity, Wifi } from "lucide-react";

export function MonitorIcon({ type, className = "" }: { type: string, className?: string }) {
  switch (type) {
    case "http": return <Globe className={`h-4 w-4 ${className}`} />;
    case "keyword": return <Key className={`h-4 w-4 ${className}`} />;
    case "ping": return <Target className={`h-4 w-4 ${className}`} />;
    case "port": return <Server className={`h-4 w-4 ${className}`} />;
    case "api": return <Activity className={`h-4 w-4 ${className}`} />;
    case "udp": return <Wifi className={`h-4 w-4 ${className}`} />;
    default: return <Globe className={`h-4 w-4 ${className}`} />;
  }
}
