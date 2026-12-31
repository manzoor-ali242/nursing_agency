import vinext from "vinext";
import { defineConfig } from "vite";
import { fileURLToPath } from "node:url";
import { readExecutionProfile } from "./scripts/execution-profile.mjs";
import { configureToolEnvironment } from "./scripts/tool-environment.mjs";
import { sites } from "./scripts/vite/sites-vite-plugin";
import { localAuth } from "./scripts/vite/local-auth";

// macOS Seatbelt blocks FSEvents, so Codex previews need polling for HMR.
const isCodexSeatbeltSandbox = process.env.CODEX_SANDBOX === "seatbelt";
const managedLinux = readExecutionProfile() === "managed-linux";

export default defineConfig(async () => {
  configureToolEnvironment(process.cwd());

  // Wrangler snapshots its log path while the Cloudflare plugin is imported.
  const { cloudflare } = await import("@cloudflare/vite-plugin");

  return {
    resolve: {
      alias: [
        { find: "#hcs-runtime", replacement: fileURLToPath(new URL("./lib/runtime-workers.ts",import.meta.url)) },
        { find: "#hcs-auth", replacement: fileURLToPath(new URL("./lib/hosted-auth-workers.ts",import.meta.url)) },
      ],
    },
    server: {
      host: managedLinux ? "0.0.0.0" : "127.0.0.1",
      ...(managedLinux ? { allowedHosts: ["terminal.local"] } : {}),
      strictPort: true,
      fs: {
        deny: [
          ".env",
          ".env.*",
          "*.{crt,pem}",
          "**/.git/**",
          "**/.sites-runtime/**",
        ],
      },
      watch: {
        ignored: ["**/.sites-runtime/**"],
        ...(isCodexSeatbeltSandbox
          ? { useFsEvents: false, usePolling: true }
          : {}),
      },
    },
    plugins: [
      vinext(),
      sites({ portable: !managedLinux }),
      !managedLinux && localAuth(),
      cloudflare({
        viteEnvironment: { name: "rsc", childEnvironments: ["ssr"] },
        inspectorPort: false,
        config: {
          main: "./worker/index.ts",
          compatibility_flags: ["nodejs_compat"],
          d1_databases: [{ binding: "DB", database_name: "local", database_id: "00000000-0000-4000-8000-000000000000" }],
          r2_buckets: [{ binding: "NURSE_DOCUMENTS", bucket_name: "nurse-documents-local" }],
        },
      }),
    ],
  };
});
