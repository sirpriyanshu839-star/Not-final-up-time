/**
 * PM2 Ecosystem Config — UptimeWatch
 *
 * SETUP ON VPS:
 *   1. pnpm install
 *   2. pnpm run build:all          (builds api-server + frontend)
 *   3. cp .env.example .env        (fill in your DATABASE_URL, PORT, SESSION_SECRET)
 *   4. pnpm --filter @workspace/db run push   (creates MySQL tables)
 *   5. pm2 start ecosystem.config.cjs
 *   6. pm2 save && pm2 startup     (auto-start on reboot)
 *
 * FRONTEND (static files):
 *   Built to: artifacts/uptime-web/dist/
 *   Serve with nginx pointing root to that folder.
 *   All /api/* requests proxy_pass to http://127.0.0.1:3000
 *
 * NGINX EXAMPLE CONFIG (/etc/nginx/sites-available/uptimewatch):
 *   server {
 *     listen 80;
 *     server_name yourdomain.com;
 *
 *     root /path/to/project/artifacts/uptime-web/dist;
 *     index index.html;
 *
 *     location /api/ {
 *       proxy_pass http://127.0.0.1:3000;
 *       proxy_http_version 1.1;
 *       proxy_set_header Host $host;
 *       proxy_set_header X-Real-IP $remote_addr;
 *     }
 *
 *     location / {
 *       try_files $uri $uri/ /index.html;
 *     }
 *   }
 */

module.exports = {
  apps: [
    {
      name: "uptimewatch-api",
      script: "artifacts/api-server/dist/index.mjs",
      interpreter: "node",
      interpreter_args: "--enable-source-maps",
      cwd: "/path/to/your/project",   // <-- change this to your actual project path
      env_file: ".env",
      env: {
        NODE_ENV: "production",
        PORT: "3000",
      },
      instances: 1,
      autorestart: true,
      watch: false,
      max_memory_restart: "512M",
      error_file: "logs/api-error.log",
      out_file: "logs/api-out.log",
      log_date_format: "YYYY-MM-DD HH:mm:ss",
    },
  ],
};
