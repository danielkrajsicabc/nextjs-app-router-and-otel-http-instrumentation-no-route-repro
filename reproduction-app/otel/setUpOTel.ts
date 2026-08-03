import { resourceFromAttributes } from "@opentelemetry/resources";
import { NodeSDK } from "@opentelemetry/sdk-node";
import {
  ConsoleSpanExporter,
  SimpleSpanProcessor,
} from "@opentelemetry/sdk-trace-base";
import {
  ATTR_SERVICE_NAME,
  ATTR_SERVICE_VERSION,
} from "@opentelemetry/semantic-conventions";
import { HttpInstrumentation } from "@opentelemetry/instrumentation-http";
import http from "node:http";

export async function setUpOTel() {
  const sdk = new NodeSDK({
    resource: resourceFromAttributes({
      [ATTR_SERVICE_NAME]: "broken-route-attr-repro",
      [ATTR_SERVICE_VERSION]: "0.0.0",
    }),
    resourceDetectors: [],
    spanProcessors: [new SimpleSpanProcessor(new ConsoleSpanExporter())],
    instrumentations: [new HttpInstrumentation({})],
  });

  await sdk.start();

  // After sdk.start(), RITM has patched Module.prototype.require AND
  // process.getBuiltinModule. But http was already in require.cache before
  // register() was called (Next.js bootstrap loads it before instrumentation),
  // and inside webpack-compiled code require('http') becomes __webpack_require__()
  // which bypasses RITM entirely.
  //
  // process.getBuiltinModule is not transformed by webpack and IS hooked by
  // RITM. Calling it here forces RITM to run onrequire on the already-loaded
  // http module, which makes HttpInstrumentation wrap http.Server.prototype.emit
  // retroactively. Because it is a prototype patch it applies to the
  // already-running Next.js http.Server instance immediately.
  //
  // In a real app this retro-patch typically fires naturally: something later
  // in the init chain (e.g. a logging or profiling library) calls native
  // require('http'), which goes through RITM. This repo has no such chain, so
  // the call is explicit.
  if (typeof process.getBuiltinModule === "function") {
    process.getBuiltinModule("http");
    process.getBuiltinModule("https");
  }

  // Probe: should print true when the retro-patch succeeds (Node >= 22.3.0).
  console.log(
    "[probe] http.Server.prototype.emit wrapped:",
    (http.Server.prototype.emit as unknown as { __wrapped?: boolean })
      .__wrapped === true
  );
}
