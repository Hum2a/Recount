/**
 * Local stub for the Playwright smoke test: stands in for both the Recount
 * API (/api/*) and Supabase Auth (/auth/v1/*) so login -> dashboard runs
 * with no real Supabase, Stripe, OpenAI or Resend calls and no secrets.
 */
import { createServer } from "node:http";

const PORT = Number(process.env.E2E_MOCK_PORT ?? 4010);

function base64url(obj) {
  return Buffer.from(JSON.stringify(obj)).toString("base64url");
}

// Unsigned test JWT: supabase-js only decodes expiry client-side, and every
// server-side check in this stub accepts it. Never a real credential.
const accessToken = [
  base64url({ alg: "none", typ: "JWT" }),
  base64url({
    sub: "00000000-0000-4000-8000-000000000001",
    email: "smoke@example.com",
    aud: "authenticated",
    role: "authenticated",
    exp: Math.floor(Date.now() / 1000) + 60 * 60,
  }),
  "test-signature",
].join(".");

const user = {
  id: "00000000-0000-4000-8000-000000000001",
  aud: "authenticated",
  role: "authenticated",
  email: "smoke@example.com",
  email_confirmed_at: "2026-01-01T00:00:00.000Z",
  app_metadata: { provider: "email" },
  user_metadata: {},
  created_at: "2026-01-01T00:00:00.000Z",
  updated_at: "2026-01-01T00:00:00.000Z",
};

const session = {
  access_token: accessToken,
  refresh_token: "test-refresh-token",
  token_type: "bearer",
  expires_in: 3600,
  expires_at: Math.floor(Date.now() / 1000) + 3600,
  user,
};

function send(res, status, body) {
  const text = JSON.stringify(body);
  res.writeHead(status, {
    "Content-Type": "application/json",
    "Access-Control-Allow-Origin": res.req.headers.origin ?? "*",
    "Access-Control-Allow-Credentials": "true",
    "Access-Control-Allow-Headers":
      res.req.headers["access-control-request-headers"] ??
      "authorization, content-type, apikey, x-client-info, x-supabase-api-version",
    "Access-Control-Allow-Methods": "GET, POST, PATCH, DELETE, OPTIONS",
  });
  res.end(text);
}

const server = createServer((req, res) => {
  const url = new URL(req.url ?? "/", `http://127.0.0.1:${PORT}`);
  const path = url.pathname;
  if (req.method === "OPTIONS") return send(res, 204, {});

  // Supabase Auth stub
  if (path === "/auth/v1/user") return send(res, 200, user);
  if (path === "/auth/v1/token") return send(res, 200, session);
  if (path === "/auth/v1/logout") return send(res, 204, {});

  // Recount API stub
  if (path === "/api/auth/login" && req.method === "POST") {
    return send(res, 200, { data: { user, session } });
  }
  if (path === "/api/payments/status") {
    return send(res, 200, { data: { license_active: true, license_key: "test-license", app_role: "user" } });
  }
  if (path === "/api/events/summary") {
    return send(res, 200, {
      data: {
        domains: [{ domain: "example.com", seconds: 1800, category: "work" }],
        total_active_sec: 1800,
      },
    });
  }
  if (/^\/api\/intentions\/\d{4}-\d{2}-\d{2}$/.test(path)) {
    return send(res, 200, { data: { goals: ["Ship the smoke test"] } });
  }
  if (path === "/api/profiles/me/streaks") {
    return send(res, 200, {
      data: { intention_streak: 2, tracking_streak: 3, tracking_min_sec_per_day: 300 },
    });
  }
  if (path === "/api/profiles/me") {
    return send(res, 200, { data: { id: user.id, email: user.email, app_role: "user", license_active: true } });
  }
  if (/^\/api\/reports\/\d{4}-\d{2}-\d{2}$/.test(path)) {
    return send(res, 200, { data: null });
  }
  return send(res, 404, { error: `No stub for ${req.method} ${path}` });
});

server.listen(PORT, "127.0.0.1", () => {
  console.log(`e2e mock api+auth listening on http://127.0.0.1:${PORT}`);
});
