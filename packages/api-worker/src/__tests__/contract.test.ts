// @ts-nocheck -- cross-package contract test; Express routers are untyped JS.
/**
 * Contract tests (MUD-275): the same cases run against both API
 * implementations — packages/api (Express) and packages/api-worker
 * (Hono/Cloudflare) — with Supabase, OpenAI, Stripe and Resend mocked.
 * No real external calls happen in these tests.
 */
import express from "express";
import { Hono } from "hono";
import request from "supertest";
import { beforeEach, describe, expect, it, vi } from "vitest";

const USER = { id: "user-1", email: "contract@example.com" };
const SESSION = { access_token: "test-access", refresh_token: "test-refresh" };

const mocks = vi.hoisted(() => {
  const state = { lastUpsert: null };
  function resultFor(table, op) {
    switch (table) {
      case "intentions":
        return op === "maybeSingle"
          ? { data: { id: "intent-1", date: "2026-01-05", goals: ["Deep work"] }, error: null }
          : { data: { id: "intent-1", ...(state.lastUpsert ?? {}) }, error: null };
      case "tab_events":
        return { data: [{ domain: "example.com", duration_sec: 1800, category: "work" }], error: null };
      case "report_generation_events":
        return { data: null, count: 0, error: null };
      case "reports":
        return {
          data: { id: "report-1", ai_summary: "ok", score: 7, goals_met: ["Deep work"], goals_missed: [] },
          error: null,
        };
      case "profiles":
        return { data: { license_active: true, license_key: "test-license", app_role: "user" }, error: null };
      default:
        return { data: null, error: null };
    }
  }
  function makeChain(table) {
    const chain = {};
    for (const method of ["select", "insert", "update", "delete", "eq", "neq", "gt", "gte", "lt", "lte", "in", "is", "not", "or", "filter", "match", "order", "limit", "range"]) {
      chain[method] = () => chain;
    }
    chain.upsert = (payload) => {
      state.lastUpsert = payload;
      return chain;
    };
    chain.single = async () => resultFor(table, "single");
    chain.maybeSingle = async () => resultFor(table, "maybeSingle");
    chain.then = (resolve, reject) => Promise.resolve(resultFor(table, "await")).then(resolve, reject);
    return chain;
  }
  const supabaseAdmin = {
    from: (table) => makeChain(table),
    auth: {
      admin: {
        createUser: async ({ email }) => ({ data: { user: { id: USER_ID, email } }, error: null }),
      },
      getUser: async () => ({ data: { user: { id: USER_ID, email: "contract@example.com" } }, error: null }),
    },
  };
  const USER_ID = "user-1";
  const supabaseAuth = {
    auth: {
      signInWithPassword: async ({ email }) =>
        email.startsWith("bad@")
          ? { data: { user: null, session: null }, error: { message: "Invalid login credentials" } }
          : {
              data: { user: { id: USER_ID, email }, session: { access_token: "test-access", refresh_token: "test-refresh" } },
              error: null,
            },
      refreshSession: async () => ({
        data: { session: { access_token: "test-access", refresh_token: "test-refresh" } },
        error: null,
      }),
    },
  };
  return { state, supabaseAdmin, supabaseAuth };
});

// --- Worker mocks ---
vi.mock("../supabase", () => ({
  createSupabaseAdmin: () => mocks.supabaseAdmin,
  createSupabaseAuth: () => mocks.supabaseAuth,
}));
vi.mock("../middleware/auth", () => ({
  requireAuth: async (c, next) => {
    c.set("user", { id: "user-1", email: "contract@example.com" });
    c.set("profile", { id: "user-1", app_role: "user", license_active: true });
    await next();
  },
  requireLicense: async (_c, next) => next(),
  userHasLicense: async () => true,
  userHasLicensedOrStaffAccess: async () => true,
}));
vi.mock("../services/openai", () => ({
  generateAccountabilityReport: async () => ({ ai_summary: "ok", score: 7, goals_met: ["Deep work"], goals_missed: [] }),
}));
vi.mock("../services/stripe", () => ({
  createCheckoutSession: async () => "https://checkout.example.com/session",
  stripeClient: () => ({
    webhooks: {
      constructEvent: () => {
        throw new Error("bad signature");
      },
    },
  }),
}));
vi.mock("../services/resend", () => ({ sendLicenseEmail: async () => {}, sendWeeklyDigestEmail: async () => {} }));
vi.mock("../lib/login-events", () => ({ recordLoginEvent: async () => {} }));

// --- Express mocks ---
vi.mock("../../../api/src/db/client.js", () => ({ supabaseAdmin: mocks.supabaseAdmin }));
vi.mock("../../../api/src/db/client-auth.js", () => ({ supabaseAuth: mocks.supabaseAuth }));
vi.mock("../../../api/src/middleware/auth.js", () => ({
  requireAuth: (req, _res, next) => {
    req.user = { id: "user-1", email: "contract@example.com" };
    req.profile = { id: "user-1", app_role: "user", license_active: true };
    next();
  },
  requireLicense: (_req, _res, next) => next(),
  userHasLicense: async () => true,
}));
vi.mock("../../../api/src/services/openai.js", () => ({
  generateAccountabilityReport: async () => ({ ai_summary: "ok", score: 7, goals_met: ["Deep work"], goals_missed: [] }),
}));
vi.mock("../../../api/src/services/stripe.js", () => ({
  createCheckoutSession: async () => "https://checkout.example.com/session",
  stripe: {
    webhooks: {
      constructEvent: () => {
        throw new Error("bad signature");
      },
    },
  },
}));
vi.mock("../../../api/src/services/resend.js", () => ({
  sendLicenseEmail: async () => {},
  sendWeeklyDigestEmail: async () => {},
}));
vi.mock("../../../api/src/config/env.js", () => ({
  env: { STRIPE_WEBHOOK_SECRET: "whsec_test", REPORT_GENERATE_MAX_PER_UTC_DAY: 5, NODE_ENV: "test" },
}));
vi.mock("../../../api/src/lib/login-events.js", () => ({ recordLoginEvent: async () => {} }));

const workerAuth = (await import("../routes/auth")).default;
const workerIntentions = (await import("../routes/intentions")).default;
const workerReports = (await import("../routes/reports")).default;
const workerPayments = (await import("../routes/payments")).default;

const expressAuth = (await import("../../../api/src/routes/auth.js")).default;
const expressIntentions = (await import("../../../api/src/routes/intentions.js")).default;
const expressReports = (await import("../../../api/src/routes/reports.js")).default;
const expressPaymentsModule = await import("../../../api/src/routes/payments.js");

function buildExpressApp() {
  const app = express();
  app.post("/api/payments/webhook", express.raw({ type: "application/json" }), expressPaymentsModule.stripeWebhookHandler);
  app.use(express.json());
  app.use("/api/auth", expressAuth);
  app.use("/api/intentions", expressIntentions);
  app.use("/api/reports", expressReports);
  app.use("/api/payments", expressPaymentsModule.default);
  app.use((err, _req, res, _next) => res.status(500).json({ error: String(err?.stack ?? err) }));
  return app;
}

function buildWorkerApp() {
  const app = new Hono();
  app.route("/api/auth", workerAuth);
  app.route("/api/intentions", workerIntentions);
  app.route("/api/reports", workerReports);
  app.route("/api/payments", workerPayments);
  app.onError((err, c) => c.json({ error: String(err?.stack ?? err) }, 500));
  return app;
}

const WORKER_ENV = {
  SUPABASE_URL: "https://stub.supabase.co",
  SUPABASE_SERVICE_ROLE_KEY: "test",
  SUPABASE_ANON_KEY: "test",
  OPENAI_API_KEY: "test",
  STRIPE_SECRET_KEY: "sk_test",
  STRIPE_PRICE_ID: "price_test",
  STRIPE_WEBHOOK_SECRET: "whsec_test",
  RESEND_API_KEY: "test",
  FROM_EMAIL: "test@example.com",
  WEB_URL: "https://example.com",
  ALLOWED_ORIGINS: "https://example.com",
};

async function callExpress({ method, path, body }) {
  const res = await request(buildExpressApp())[method](path).send(body ?? {});
  return { status: res.status, body: res.body };
}

async function callWorker({ method, path, body }) {
  const res = await buildWorkerApp().request(
    path,
    {
      method: method.toUpperCase(),
      headers: { "Content-Type": "application/json" },
      body: method === "get" ? undefined : JSON.stringify(body ?? {}),
    },
    WORKER_ENV
  );
  return { status: res.status, body: await res.json().catch(() => ({})) };
}

const DATE = "2026-01-05";
// Keep Express auth cases <= 10: its authLimiter allows 10 per 15 minutes.
const CASES = [
  // auth
  { name: "signup rejects a weak password", method: "post", path: "/api/auth/signup", body: { email: "a@example.com", password: "lowercase123!" }, status: 400, errorIncludes: "uppercase" },
  { name: "signup rejects unknown fields", method: "post", path: "/api/auth/signup", body: { email: "a@example.com", password: "VeryStrong#2026", admin: true }, status: 400 },
  { name: "signup accepts a strong password", method: "post", path: "/api/auth/signup", body: { email: "a@example.com", password: "VeryStrong#2026" }, status: 200, check: (b) => expect(b.data.session.access_token).toBe(SESSION.access_token) },
  { name: "login rejects a malformed email", method: "post", path: "/api/auth/login", body: { email: "not-an-email", password: "x" }, status: 400 },
  { name: "login succeeds with valid credentials", method: "post", path: "/api/auth/login", body: { email: "a@example.com", password: "whatever" }, status: 200, check: (b) => expect(b.data.user.email).toBe("a@example.com") },
  { name: "login rejects bad credentials", method: "post", path: "/api/auth/login", body: { email: "bad@example.com", password: "whatever" }, status: 401, errorIncludes: "Invalid credentials" },
  { name: "refresh rejects a missing token", method: "post", path: "/api/auth/refresh", body: {}, status: 400 },
  { name: "refresh returns a session", method: "post", path: "/api/auth/refresh", body: { refresh_token: "test-refresh" }, status: 200, check: (b) => expect(b.data.session.access_token).toBe(SESSION.access_token) },
  // intentions
  { name: "intentions create accepts valid goals", method: "post", path: "/api/intentions", body: { date: DATE, goals: ["Deep work"] }, status: 200, check: (b) => expect(b.data.goals).toEqual(["Deep work"]) },
  { name: "intentions create rejects an empty goal", method: "post", path: "/api/intentions", body: { date: DATE, goals: [""] }, status: 400 },
  { name: "intentions create rejects 21 goals", method: "post", path: "/api/intentions", body: { date: DATE, goals: Array(21).fill("goal") }, status: 400 },
  { name: "intentions create rejects a caller-supplied user_id", method: "post", path: "/api/intentions", body: { date: DATE, goals: ["x"], user_id: "attacker" }, status: 400 },
  { name: "intentions create rejects a bad date", method: "post", path: "/api/intentions", body: { date: "05-01-2026", goals: ["x"] }, status: 400 },
  { name: "intentions get returns the day", method: "get", path: `/api/intentions/${DATE}`, status: 200, check: (b) => expect(b.data.goals).toEqual(["Deep work"]) },
  { name: "intentions get rejects a bad date", method: "get", path: "/api/intentions/not-a-date", status: 400 },
  // reports
  { name: "report generate succeeds", method: "post", path: "/api/reports/generate", body: { date: DATE }, status: 200, check: (b) => { expect(b.data.ai_summary).toBe("ok"); expect(b.data.score).toBe(7); } },
  { name: "report generate rejects a bad date", method: "post", path: "/api/reports/generate", body: { date: "tomorrow" }, status: 400 },
  { name: "report generate rejects unknown fields", method: "post", path: "/api/reports/generate", body: { date: DATE, model: "gpt-x" }, status: 400 },
  { name: "report get returns the report", method: "get", path: `/api/reports/${DATE}`, status: 200, check: (b) => expect(b.data.id).toBe("report-1") },
  // payments
  { name: "payments status shape", method: "get", path: "/api/payments/status", status: 200, check: (b) => expect(b.data).toEqual({ license_active: true, license_key: "test-license", app_role: "user" }) },
  { name: "checkout create returns a url", method: "post", path: "/api/payments/create-session", body: {}, status: 200, check: (b) => expect(b.data.url).toContain("checkout.example.com") },
  { name: "checkout create rejects unknown fields", method: "post", path: "/api/payments/create-session", body: { price: 1 }, status: 400 },
];

describe.each([
  ["Express (packages/api)", callExpress],
  ["Worker (packages/api-worker)", callWorker],
])("contract: %s", (_name, call) => {
  beforeEach(() => {
    mocks.state.lastUpsert = null;
  });

  it.each(CASES)("$name", async (testCase) => {
    const { status, body } = await call(testCase);
    expect(status, JSON.stringify(body)).toBe(testCase.status);
    if (testCase.status >= 400) {
      expect(typeof body.error).toBe("string");
      if (testCase.errorIncludes) expect(body.error).toContain(testCase.errorIncludes);
    }
    testCase.check?.(body);
  });

  it("stripe webhook rejects a bad signature", async () => {
    if (call === callExpress) {
      const res = await request(buildExpressApp())
        .post("/api/payments/webhook")
        .set("stripe-signature", "bad")
        .set("Content-Type", "application/json")
        .send("{}");
      expect(res.status).toBe(400);
    } else {
      const res = await buildWorkerApp().request(
        "/api/payments/webhook",
        { method: "POST", headers: { "stripe-signature": "bad" }, body: "{}" },
        WORKER_ENV
      );
      expect(res.status).toBe(400);
    }
  });
});
