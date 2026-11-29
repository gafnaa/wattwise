/* eslint-disable @typescript-eslint/no-require-imports */
const fs = require("node:fs");
const path = require("node:path");

const ROOT_DIR = path.resolve(__dirname, "../..");
const FAILOVER_ENV_PATH = path.join(ROOT_DIR, ".env.failover");

function parseEnvFile(filePath) {
  const result = {};
  if (!fs.existsSync(filePath)) return result;

  const lines = fs.readFileSync(filePath, "utf8").split(/\r?\n/);
  for (const rawLine of lines) {
    const line = rawLine.trim();
    if (!line || line.startsWith("#")) continue;
    const eqIndex = line.indexOf("=");
    if (eqIndex <= 0) continue;
    const key = line.slice(0, eqIndex).trim();
    let value = line.slice(eqIndex + 1).trim();
    if (
      (value.startsWith('"') && value.endsWith('"')) ||
      (value.startsWith("'") && value.endsWith("'"))
    ) {
      value = value.slice(1, -1);
    }
    result[key] = value;
  }
  return result;
}

const failoverEnv = parseEnvFile(FAILOVER_ENV_PATH);
const port = Number(
  process.env.WATTWISE_PORT || failoverEnv.WATTWISE_PORT || 3000
);
const tunnelToken = (
  process.env.CLOUDFLARE_TUNNEL_TOKEN ||
  failoverEnv.CLOUDFLARE_TUNNEL_TOKEN ||
  ""
).trim();

const cloudflaredArgs = tunnelToken
  ? ["tunnel", "--no-autoupdate", "run", "--token", tunnelToken]
  : ["tunnel", "--no-autoupdate", "--url", `http://127.0.0.1:${port}`];

module.exports = {
  apps: [
    {
      name: "wattwise-web",
      cwd: ROOT_DIR,
      script: "./node_modules/next/dist/bin/next",
      args: `start -H 127.0.0.1 -p ${port}`,
      exec_mode: "fork",
      instances: 1,
      autorestart: true,
      watch: false,
      kill_timeout: 5000,
      max_memory_restart: "512M",
      out_file: path.join(ROOT_DIR, "logs/pm2/wattwise-web-out.log"),
      error_file: path.join(ROOT_DIR, "logs/pm2/wattwise-web-error.log"),
      merge_logs: true,
      time: true,
      env: {
        NODE_ENV: "production",
        PORT: String(port),
        HOSTNAME: "127.0.0.1",
        NODE_OPTIONS: "--max-old-space-size=384",
      },
    },
    {
      name: "wattwise-tunnel",
      cwd: ROOT_DIR,
      script: "/usr/local/bin/cloudflared",
      interpreter: "none",
      args: cloudflaredArgs,
      exec_mode: "fork",
      instances: 1,
      autorestart: true,
      watch: false,
      kill_timeout: 5000,
      max_memory_restart: "256M",
      out_file: path.join(ROOT_DIR, "logs/pm2/wattwise-tunnel-out.log"),
      error_file: path.join(ROOT_DIR, "logs/pm2/wattwise-tunnel-error.log"),
      merge_logs: true,
      time: true,
    },
  ],
};
