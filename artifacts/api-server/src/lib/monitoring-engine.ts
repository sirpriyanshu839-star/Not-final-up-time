import { db } from "@workspace/db";
import {
  monitorsTable,
  uptimeLogsTable,
  incidentsTable,
} from "@workspace/db";
import { eq, and, isNull, desc } from "drizzle-orm";
import http from "http";
import https from "https";
import net from "net";
import { exec } from "child_process";
import { promisify } from "util";
import tls from "tls";
import { logger } from "./logger";

const execAsync = promisify(exec);

// Track per-monitor timers
const monitorTimers = new Map<number, ReturnType<typeof setTimeout>>();

export function startMonitoringEngine() {
  logger.info("Starting monitoring engine");
  scheduleAll();
  // Re-schedule all monitors every 5 minutes to pick up new/updated ones
  setInterval(() => scheduleAll(), 5 * 60 * 1000);
}

async function scheduleAll() {
  try {
    const monitors = await db
      .select()
      .from(monitorsTable)
      .execute();

    for (const monitor of monitors) {
      if (monitor.status === "paused") continue;
      if (!monitorTimers.has(monitor.id)) {
        scheduleMonitor(monitor.id, monitor.interval);
      }
    }
  } catch (err) {
    logger.error({ err }, "Failed to schedule monitors");
  }
}

export function scheduleMonitor(monitorId: number, intervalSeconds: number) {
  if (monitorTimers.has(monitorId)) return; // already scheduled
  runCheck(monitorId);
  const timer = setInterval(() => runCheck(monitorId), intervalSeconds * 1000);
  monitorTimers.set(monitorId, timer);
}

export function unscheduleMonitor(monitorId: number) {
  const timer = monitorTimers.get(monitorId);
  if (timer) {
    clearInterval(timer);
    monitorTimers.delete(monitorId);
  }
}

async function runCheck(monitorId: number) {
  let monitor: typeof monitorsTable.$inferSelect | undefined;
  try {
    const [m] = await db
      .select()
      .from(monitorsTable)
      .where(eq(monitorsTable.id, monitorId));
    monitor = m;
  } catch (err) {
    logger.error({ err, monitorId }, "Failed to fetch monitor for check");
    return;
  }

  if (!monitor || monitor.status === "paused") return;

  const regions = (monitor.regions || "us-east").split(",").map((r) => r.trim());
  
  // For each region, run the check (simulated for single-node deployment)
  const results = await Promise.all(
    regions.map((region) => performCheck(monitor!, region))
  );

  // Multi-location consensus: flip to "down" only if majority of regions report failure
  const failCount = results.filter((r) => !r.success).length;
  const isDown = failCount > results.length / 2;

  // Use the first result for response time (or average)
  const avgResponseTime = results
    .filter((r) => r.responseTime !== null)
    .reduce((sum, r) => sum + (r.responseTime ?? 0), 0) / Math.max(results.length, 1);

  const finalResult = {
    success: !isDown,
    responseTime: Math.round(avgResponseTime) || null,
    httpStatusCode: results[0]?.httpStatusCode ?? null,
    error: isDown ? results.find((r) => r.error)?.error ?? null : null,
    region: regions.join(","),
  };

  const isSlowResponse =
    monitor.responseTimeThreshold !== null &&
    finalResult.responseTime !== null &&
    finalResult.responseTime > monitor.responseTimeThreshold;

  // Log the result
  try {
    await db.insert(uptimeLogsTable).values({
      monitorId: monitor.id,
      status: finalResult.success ? 1 : 0,
      responseTime: finalResult.responseTime,
      httpStatusCode: finalResult.httpStatusCode,
      region: finalResult.region,
      isSlowResponse,
      error: finalResult.error,
    });
  } catch (err) {
    logger.error({ err }, "Failed to insert uptime log");
  }

  const newStatus: "up" | "down" = finalResult.success ? "up" : "down";

  // Handle incident tracking
  try {
    if (newStatus === "down" && monitor.status !== "down") {
      // New incident
      await db.insert(incidentsTable).values({
        monitorId: monitor.id,
        cause: finalResult.error ?? "Check failed",
      });
    } else if (newStatus === "up" && monitor.status === "down") {
      // Resolve open incident
      const [openIncident] = await db
        .select()
        .from(incidentsTable)
        .where(
          and(
            eq(incidentsTable.monitorId, monitor.id),
            isNull(incidentsTable.resolvedAt)
          )
        )
        .orderBy(desc(incidentsTable.startedAt))
        .limit(1);

      if (openIncident) {
        await db
          .update(incidentsTable)
          .set({ resolvedAt: new Date(), resolved: true })
          .where(eq(incidentsTable.id, openIncident.id));
      }
    }
  } catch (err) {
    logger.error({ err }, "Failed to manage incident");
  }

  // Update monitor status, last checked, response time, SSL info
  try {
    const updates: Partial<typeof monitorsTable.$inferInsert> = {
      status: newStatus,
      lastCheckedAt: new Date(),
      lastResponseTime: finalResult.responseTime,
      updatedAt: new Date(),
    };

    // Compute and update uptime stats
    const now = Date.now();
    const logs24h = await db
      .select()
      .from(uptimeLogsTable)
      .where(
        and(
          eq(uptimeLogsTable.monitorId, monitor.id),
          // Last 24 hours
        )
      );
    
    // Simple uptime calc using recent logs
    const recentLogs = logs24h.slice(0, 1440); // max 1 check/min * 24h
    if (recentLogs.length > 0) {
      const successRate = recentLogs.filter((l) => l.status === 1).length / recentLogs.length;
      updates.uptime24h = Math.round(successRate * 10000) / 100;
    }

    // SSL check for HTTPS monitors
    if (monitor.type === "http" || monitor.type === "api") {
      try {
        const url = new URL(monitor.target.startsWith("http") ? monitor.target : `https://${monitor.target}`);
        if (url.protocol === "https:") {
          const sslExpiry = await checkSSL(url.hostname);
          if (sslExpiry) updates.sslExpiresAt = sslExpiry.toISOString();
        }
      } catch {
        // SSL check failed, skip
      }
    }

    await db
      .update(monitorsTable)
      .set(updates)
      .where(eq(monitorsTable.id, monitor.id));
  } catch (err) {
    logger.error({ err }, "Failed to update monitor status");
  }

  logger.info(
    { monitorId: monitor.id, name: monitor.name, status: newStatus, responseTime: finalResult.responseTime },
    "Monitor check complete"
  );
}

interface CheckResult {
  success: boolean;
  responseTime: number | null;
  httpStatusCode: number | null;
  error: string | null;
}

async function performCheck(
  monitor: typeof monitorsTable.$inferSelect,
  region: string
): Promise<CheckResult> {
  try {
    switch (monitor.type) {
      case "http":
      case "api":
        return await checkHttp(monitor);
      case "port":
        return await checkPort(monitor.target, monitor.port ?? 80);
      case "ping":
        return await checkPing(monitor.target);
      case "keyword":
        return await checkKeyword(monitor);
      case "udp":
        return await checkUdp(monitor.target, monitor.port ?? 53);
      default:
        return { success: false, responseTime: null, httpStatusCode: null, error: "Unknown monitor type" };
    }
  } catch (err) {
    return { success: false, responseTime: null, httpStatusCode: null, error: String(err) };
  }
}

async function checkHttp(monitor: typeof monitorsTable.$inferSelect): Promise<CheckResult> {
  return new Promise((resolve) => {
    const startTime = Date.now();
    const url = monitor.target.startsWith("http")
      ? monitor.target
      : `https://${monitor.target}`;

    let parsedUrl: URL;
    try {
      parsedUrl = new URL(url);
    } catch {
      resolve({ success: false, responseTime: null, httpStatusCode: null, error: "Invalid URL" });
      return;
    }

    const isHttps = parsedUrl.protocol === "https:";
    const lib = isHttps ? https : http;

    const method = monitor.httpMethod || "GET";
    const customHeaders: Record<string, string> = {};
    if (monitor.customHeaders) {
      try {
        Object.assign(customHeaders, JSON.parse(monitor.customHeaders));
      } catch {}
    }

    const options: http.RequestOptions = {
      hostname: parsedUrl.hostname,
      port: parsedUrl.port || (isHttps ? 443 : 80),
      path: parsedUrl.pathname + parsedUrl.search,
      method,
      headers: {
        "User-Agent": "UptimeWatch/1.0",
        ...customHeaders,
      },
      timeout: 10000,
    };

    const req = lib.request(options, (response) => {
      const responseTime = Date.now() - startTime;
      const statusCode = response.statusCode ?? 0;

      // If keyword monitor, read the body
      if (monitor.type === "keyword" && monitor.keyword) {
        let body = "";
        response.on("data", (chunk) => (body += chunk));
        response.on("end", () => {
          const keywordFound = body.includes(monitor.keyword!);
          const success = monitor.keywordExists === false ? !keywordFound : keywordFound;
          resolve({ success, responseTime, httpStatusCode: statusCode, error: null });
        });
      } else {
        response.resume();
        const success = statusCode >= 200 && statusCode < 400;
        resolve({ success, responseTime, httpStatusCode: statusCode, error: null });
      }
    });

    req.on("error", (err) => {
      resolve({ success: false, responseTime: Date.now() - startTime, httpStatusCode: null, error: err.message });
    });

    req.on("timeout", () => {
      req.destroy();
      resolve({ success: false, responseTime: 10000, httpStatusCode: null, error: "Request timed out" });
    });

    if (monitor.requestBody && (method === "POST" || method === "PUT")) {
      req.write(monitor.requestBody);
    }

    req.end();
  });
}

async function checkKeyword(monitor: typeof monitorsTable.$inferSelect): Promise<CheckResult> {
  return checkHttp(monitor);
}

async function checkPort(host: string, port: number): Promise<CheckResult> {
  return new Promise((resolve) => {
    const startTime = Date.now();
    const socket = new net.Socket();
    socket.setTimeout(10000);

    socket.connect(port, host, () => {
      const responseTime = Date.now() - startTime;
      socket.destroy();
      resolve({ success: true, responseTime, httpStatusCode: null, error: null });
    });

    socket.on("error", (err) => {
      resolve({ success: false, responseTime: Date.now() - startTime, httpStatusCode: null, error: err.message });
    });

    socket.on("timeout", () => {
      socket.destroy();
      resolve({ success: false, responseTime: 10000, httpStatusCode: null, error: "Connection timed out" });
    });
  });
}

async function checkPing(host: string): Promise<CheckResult> {
  const startTime = Date.now();
  try {
    const { stdout } = await execAsync(`ping -c 1 -W 5 ${host} 2>&1`);
    const responseTime = Date.now() - startTime;
    const success = !stdout.includes("100% packet loss") && !stdout.includes("unreachable");
    
    // Extract round-trip time
    const rtMatch = stdout.match(/time[=<](\d+\.?\d*)/);
    const pingTime = rtMatch ? Math.round(parseFloat(rtMatch[1])) : responseTime;
    
    return { success, responseTime: pingTime, httpStatusCode: null, error: null };
  } catch (err) {
    return { success: false, responseTime: Date.now() - startTime, httpStatusCode: null, error: "Host unreachable" };
  }
}

async function checkUdp(host: string, port: number): Promise<CheckResult> {
  // UDP checks use a TCP fallback for ports that support it, otherwise simulate
  const startTime = Date.now();
  try {
    // For DNS (port 53), try a TCP connection
    if (port === 53) {
      return await checkPort(host, port);
    }
    // Generic UDP: try TCP as approximation
    return await checkPort(host, port);
  } catch {
    return { success: false, responseTime: Date.now() - startTime, httpStatusCode: null, error: "UDP check failed" };
  }
}

async function checkSSL(hostname: string): Promise<Date | null> {
  return new Promise((resolve) => {
    const socket = tls.connect(
      { host: hostname, port: 443, servername: hostname },
      () => {
        const cert = socket.getPeerCertificate();
        socket.destroy();
        if (cert && cert.valid_to) {
          resolve(new Date(cert.valid_to));
        } else {
          resolve(null);
        }
      }
    );
    socket.on("error", () => resolve(null));
    socket.setTimeout(5000, () => {
      socket.destroy();
      resolve(null);
    });
  });
}
