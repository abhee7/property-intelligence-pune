import { describe, it, expect, vi, beforeEach } from "vitest";

const { execFile, db } = vi.hoisted(() => ({
  execFile: vi.fn(),
  db: { property: { findFirst: vi.fn() }, mlPrediction: { findMany: vi.fn() }, auditLog: { create: vi.fn() } },
}));
vi.mock("child_process", () => ({ execFile: (...a: any[]) => execFile(...a), default: { execFile: (...a: any[]) => execFile(...a) } }));
vi.mock("fs", async (orig) => ({ ...(await orig<typeof import("fs")>()), existsSync: () => true }));
vi.mock("@/lib/auth/middleware", () => ({
  authenticate: () => ({ tenantId: "t1", userId: "u1", role: "admin" }),
  apiSuccess: (data: any, status = 200) => Response.json({ success: true, data, error: null }, { status }),
  apiError: (error: string, status = 400) => Response.json({ success: false, data: null, error }, { status }),
}));
vi.mock("@/lib/db/client", () => ({ prisma: db }));

import { POST } from "@/app/api/properties/[id]/prediction/route";
import { describePredictFailure } from "@/modules/ml/ml.service";

const call = () => POST({} as any, { params: Promise.resolve({ id: "p1" }) });
const run = (err: any, stdout = "", stderr = "") => execFile.mockImplementation((_c, _a, _o, cb) => cb(err, stdout, stderr));

beforeEach(() => {
  vi.clearAllMocks();
  db.property.findFirst.mockResolvedValue({ id: "p1" });
  db.mlPrediction.findMany.mockResolvedValue([{ modelKind: "price_tier", probabilities: '{"low":0.2}', explanation: "[]", features: "{}" }]);
});

describe("POST /api/properties/:id/prediction", () => {
  it("returns parsed rows and writes an audit log on success", async () => {
    run(null, '{"predictions":[{}]}');
    const res = await call();
    expect(res.status).toBe(200);
    expect((await res.json()).data.predictions[0].probabilities).toEqual({ low: 0.2 });
    expect(db.auditLog.create.mock.calls[0][0].data.action).toBe("ml.predict");
  });

  it("maps a missing Python to 503", async () => {
    run(Object.assign(new Error("spawn"), { code: "ENOENT" }));
    const res = await call();
    expect(res.status).toBe(503);
    expect((await res.json()).error).toContain("Python was not found");
    expect(db.auditLog.create).not.toHaveBeenCalled();
  });

  it("surfaces the script's own error message as 503", async () => {
    run(new Error("exit 1"), "", '{"error":"model not trained"}');
    const res = await call();
    expect(res.status).toBe(503);
    expect((await res.json()).error).toBe("model not trained");
  });

  it("returns 404 for another tenant's property", async () => {
    db.property.findFirst.mockResolvedValue(null);
    expect((await call()).status).toBe(404);
  });
});

describe("describePredictFailure", () => {
  it("reports a timeout", () => {
    expect(describePredictFailure({ killed: true })).toContain("timed out");
  });
});
