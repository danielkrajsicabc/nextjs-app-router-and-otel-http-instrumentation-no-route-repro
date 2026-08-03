import { Suspense } from "react";

// STREAMED / dynamic route — this is where the bug shows.
// force-dynamic + an async Suspense boundary guarantees a ReadableStream
// response.
//
// Confirmed mechanism (instrumentation-http@0.219.0 + next@canary, prod mode):
//   1. Streaming response: Next.js begins sending chunks before rendering
//      is complete. The 50ms Suspense delay means the stream stays open.
//   2. When the last chunk is flushed, the client (curl) closes the TCP
//      connection. response.close fires -> instrumentation-http ends the
//      HTTP root span (no http.route yet; it reads request.route which
//      Next.js does not set on the Node IncomingMessage).
//   3. BaseServer.handleRequest continues post-close cleanup, ends its own
//      span (with http.route correctly on itself) ~3ms later.
//   4. Next.js tries to promote http.route onto the parent HTTP span ->
//      "Cannot execute the operation on ended Span" -> no-op.
//
// In production with instrumentation.ts (confirmed timing):
//   GET /dynamic  (BaseServer)  ends at ~74ms
//   GET (HTTP)    (root)        ends at ~71ms  <- response.close fires first ✗
//
// Contrast with / (static): there, response.close fires AFTER cleanup because
// the buffered response completes before the client disconnects.
export const dynamic = "force-dynamic";

async function SlowContent() {
  await new Promise((resolve) => setTimeout(resolve, 50));
  return <p>dynamic content (streamed)</p>;
}

export default function DynamicPage() {
  return (
    <Suspense fallback={<p>loading…</p>}>
      <SlowContent />
    </Suspense>
  );
}
