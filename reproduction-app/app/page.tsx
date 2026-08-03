// STATIC / buffered route — the correct baseline.
// No dynamic APIs -> prerendered at build time -> served as a buffered response.
// Next.js cleanup (which sets http.route on the parent HTTP span) completes
// before the client closes the TCP connection, so response.close fires AFTER
// the BaseServer.handleRequest span ends. The HTTP root span ends with
// http.route correctly set.
//
// In production with instrumentation.ts (confirmed timing):
//   GET /       (BaseServer)  ends at ~54ms
//   GET (HTTP)  (root)        ends at ~56ms  <- http.route already set ✓
export default function Home() {
  return <p>static page (buffered) — HTTP root span has http.route ✓</p>;
}
