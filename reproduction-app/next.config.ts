import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  reactStrictMode: true,
  // Keep the OTel stack OUT of the server bundle.
  //
  // RITM (require-in-the-middle) patches Module.prototype.require to intercept
  // future require('http') calls. Inside a webpack-compiled module, require()
  // is rewritten to __webpack_require__(), which bypasses RITM entirely.
  // Externalising these packages means webpack emits native require() calls for
  // them, so RITM's hook is on the real Module.prototype.require and http is
  // properly patched.
  //
  // Even with serverExternalPackages, http is already in require.cache by the
  // time instrumentation.ts register() runs (Next.js bootstrap loads it before
  // instrumentation). The workaround in setUpOTel.ts is to call
  // process.getBuiltinModule('http') after sdk.start(): RITM also hooks
  // process.getBuiltinModule (Node >=22.3.0), it is not transformed by webpack,
  // and calling it forces RITM to retro-patch http.Server.prototype.emit on the
  // already-running server instance.
  serverExternalPackages: [
    "require-in-the-middle",
    "@opentelemetry/sdk-node",
    "@opentelemetry/instrumentation",
    "@opentelemetry/instrumentation-http",
    "@opentelemetry/sdk-trace-base",
    "@opentelemetry/resources",
  ],
};

export default nextConfig;
