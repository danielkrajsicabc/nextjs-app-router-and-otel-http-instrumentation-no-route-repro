import { diag, DiagConsoleLogger, DiagLogLevel } from "@opentelemetry/api";
diag.setLogger(new DiagConsoleLogger(), DiagLogLevel.WARN);

export async function register() {
  if (process.env.NEXT_RUNTIME === "nodejs") {
    const { setUpOTel } = await import("./otel/setUpOTel");
    await setUpOTel();
  }
}
