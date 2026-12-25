import type { NextConfig } from "next";
import { withSentryConfig } from "@sentry/nextjs/config";

const nextConfig: NextConfig = {
  // pg is a Node-only driver; keep it out of the bundle.
  serverExternalPackages: ["pg"],
};

// Sentry error tracking. No source-map upload (that needs a paid-plan token setup),
// and the SDK stays silent and off unless a DSN is set (see instrumentation*.ts).
export default withSentryConfig(nextConfig, {
  silent: true,
  telemetry: false,
  sourcemaps: { disable: true },
});
