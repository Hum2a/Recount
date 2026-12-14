// @ts-nocheck -- cross-package test; Express routers are untyped JS.
/**
 * MUD-276: admin PATCH /intentions/:id must validate goals exactly like
 * the user intentions route (shared goalsSchema: max 20 goals, each
 * 1-500 chars), in both the Express API and the Worker. Supabase mocked.
 */
import express from "express";
import { Hono } from "hono";
import request from "supertest";
import { describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => {
  const state = { lastUpdate: null };
  function makeChain() {
    const chain = {};
    for (const method of ["select", "insert", "delete", "eq", "order", "range", "limit"]) {
      chain[method] = () => chain;
    }
    chain.update = (payload) => {
      state.lastUpdate = payload;
      return chain;
    };
    chain.single = async () => ({
      data: { id: "11111111-1111-4111-8111-111111111111", ...(state.lastUpdate ?? {}) },
      error: null,
    });
    chain.maybeSingle = async () => ({ data: null, error: null });
    chain.then = (resolve, reject) => Promise.resolve({ data: [], error: null }).then(resolve, reject);
    return chain;
  }
  return { state, supabaseAdmin: { from: () => makeChain() } };
});

vi.mock("../supabase", () => ({
  createSupabaseAdmin: () => mocks.supabaseAdmin,
  createSupabaseAuth: () => ({ auth: {} }),
}));
vi.mock("../middleware/auth", () => ({
  requireAuth: async (c, next) => {
    c.set("user", { id: "admin-1", email: "admin@example.com" });
    c.set("profile", { id: "admin-1", app_role: "admin", license_active: true });
    await next();
  },
  requireLicense: async (_c, next) => next(),
}));
vi.mock("../middleware/roles", () => ({
  requireElevatedStaff: async (_c, next) => next(),
  requireAppRole: () => async (_c, next) => next(),
}));

vi.mock("../../../api/src/db/client.js", () => ({ supabaseAdmin: mocks.supabaseAdmin }));
vi.mock("../../../api/src/middleware/auth.js", () => ({
  requireAuth: (req, _res, next) => {
    req.user = { id: "admin-1", email: "admin@example.com" };
    req.profile = { id: "admin-1", app_role: "admin", license_active: true };
    next();
  },
  requireLicense: (_req, _res, next) => next(),
}));
vi.mock("../../../api/src/middleware/roles.js", () => ({
  requireElevatedStaff: (_req, _res, next) => next(),
  requireAppRole: () => (_req, _res, next) => next(),
}));

const workerAdmin = (await import("../routes/admin")).default;
const expressAdmin = (await import("../../../api/src/routes/admin.js")).default;

const INTENTION_ID = "11111111-1111-4111-8111-111111111111";
const PATH = `/api/admin/intentions/${INTENTION_ID}`;

async function callExpress(body) {
  const app = express();
  app.use(express.json());
  app.use("/api/admin", expressAdmin);
  const res = await request(app).patch(PATH).send(body);
  return { status: res.status, body: res.body };
}

async function callWorker(body) {
  const app = new Hono();
  app.route("/api/admin", workerAdmin);
  const res = await app.request(
    PATH,
    { method: "PATCH", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) },
    {}
  );
  return { status: res.status, body: await res.json().catch(() => ({})) };
}

const CASES = [
  { name: "rejects an empty goal string", body: { goals: [""] }, status: 400 },
  { name: "rejects a goal over 500 characters", body: { goals: ["x".repeat(501)] }, status: 400 },
  { name: "rejects more than 20 goals", body: { goals: Array(21).fill("goal") }, status: 400 },
  { name: "rejects non-string goals", body: { goals: [42] }, status: 400 },
  { name: "rejects an empty patch", body: {}, status: 400 },
  { name: "accepts valid goals", body: { goals: ["Deep work", "Exercise"] }, status: 200 },
  { name: "accepts exactly 20 goals", body: { goals: Array(20).fill("goal") }, status: 200 },
  { name: "accepts a goal of exactly 500 characters", body: { goals: ["x".repeat(500)] }, status: 200 },
  { name: "accepts an empty goals array (clearing goals)", body: { goals: [] }, status: 200 },
  { name: "accepts a date-only patch", body: { date: "2026-01-05" }, status: 200 },
];

describe.each([
  ["Express (packages/api)", callExpress],
  ["Worker (packages/api-worker)", callWorker],
])("admin patch intention goals: %s", (_name, call) => {
  it.each(CASES)("$name", async (testCase) => {
    mocks.state.lastUpdate = null;
    const { status, body } = await call(testCase.body);
    expect(status, JSON.stringify(body)).toBe(testCase.status);
    if (testCase.status === 200 && testCase.body.goals !== undefined) {
      expect(mocks.state.lastUpdate.goals).toEqual(testCase.body.goals);
    }
  });
});
