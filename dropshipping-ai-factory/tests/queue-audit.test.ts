import { beforeEach, describe, expect, it, vi } from "vitest";
import { bus } from "@/lib/events";
import { parseAdLibraryResponse, summarizeAdLibrary } from "@/lib/integrations/meta";
import { INSTANCE_ID, advanceRun, decideApproval, setEmergencyStop, startRun } from "@/lib/pipeline/engine";
import { getStore, setStore } from "@/lib/store";
import { MemoryStore } from "@/lib/store/memory";
import { tick } from "@/lib/worker";

describe("task queue", () => {
  beforeEach(() => {
    vi.stubEnv("APP_MODE", "demo");
    vi.stubEnv("DEMO_STEP_DELAY_MS", "0");
    setStore(new MemoryStore());
  });

  it("leases are exclusive until released or expired", async () => {
    const s = getStore();
    expect(await s.claimRun("r1", "a", 60_000)).toBe(true);
    expect(await s.claimRun("r1", "b", 60_000)).toBe(false);
    expect(await s.claimRun("r1", "a", 60_000)).toBe(true); // re-entrant for the owner
    await s.releaseRun("r1", "b"); // not the owner: no effect
    expect(await s.claimRun("r1", "b", 60_000)).toBe(false);
    await s.releaseRun("r1", "a");
    expect(await s.claimRun("r1", "b", 1)).toBe(true);
    await new Promise((r) => setTimeout(r, 5));
    expect(await s.claimRun("r1", "a", 60_000)).toBe(true); // expired lease can be taken
  });

  it("a run leased by another instance is not advanced", async () => {
    const run = await startRun({ niche: "lamps", productCost: 5, sellingPrice: 40 });
    await getStore().claimRun(run.id, "other-instance", 60_000);
    const r = await advanceRun(run.id);
    expect(r.task).toBeNull();
    expect(r.message).toMatch(/another worker/);
    await getStore().releaseRun(run.id, "other-instance");
    expect((await advanceRun(run.id)).task).not.toBeNull();
    expect(await getStore().claimRun(run.id, "other-instance", 1000)).toBe(true); // released after advancing
    expect(INSTANCE_ID).toMatch(/^inst_/);
  });

  it("the worker drives runs to the approval gate and never approves", async () => {
    const run = await startRun({ niche: "desk", productCost: 5, sellingPrice: 40 });
    for (let i = 0; i < 12; i++) await tick();
    const r = (await getStore().getRun(run.id))!;
    expect(r.status).toBe("waiting_approval");
    const pending = (await getStore().listTasks({ runId: run.id })).filter((t) => t.approvalStatus === "pending");
    expect(pending).toHaveLength(1);
    for (let i = 0; i < 3; i++) await tick();
    expect((await getStore().getRun(run.id))!.status).toBe("waiting_approval");
  });

  it("store writes emit realtime change events", async () => {
    const seen: string[] = [];
    const fn = (k: string) => seen.push(k);
    bus.on("change", fn);
    await startRun({ niche: "events" });
    bus.off("change", fn);
    expect(seen).toContain("createRun");
    expect(seen).toContain("addAudit");
  });
});

describe("audit log", () => {
  beforeEach(() => {
    vi.stubEnv("APP_MODE", "demo");
    vi.stubEnv("DEMO_STEP_DELAY_MS", "0");
    setStore(new MemoryStore());
  });

  it("records run start, approvals, external actions and emergency stop", async () => {
    const run = await startRun({ niche: "audit", productCost: 5, sellingPrice: 40 });
    let r = await advanceRun(run.id);
    while (r.run.status === "running") r = await advanceRun(run.id);
    await decideApproval(r.task!.id, "approve");
    await setEmergencyStop(true);
    await setEmergencyStop(false);
    const actions = (await getStore().listAudit()).map((a) => a.action);
    for (const a of ["run.start", "approval.approve", "external.user_approval", "emergency.activate", "emergency.release"]) expect(actions).toContain(a);
    const entry = (await getStore().listAudit()).find((a) => a.action === "approval.approve")!;
    expect(entry.actor).toBeTruthy();
    expect(entry.details.stage).toBe("user_approval");
  });
});

describe("Meta Ad Library", () => {
  it("parses ads_archive responses and summarizes per advertiser", () => {
    const ads = parseAdLibraryResponse({
      data: [
        { id: 1, page_name: "Shop A", ad_creative_bodies: ["Buy now"], ad_delivery_start_time: "2026-11-01", ad_snapshot_url: "https://www.facebook.com/ads/archive/render_ad/?id=1", publisher_platforms: ["facebook"] },
        { id: 2, page_name: "Shop A" },
        { id: 3, page_name: "Shop B", ad_creative_bodies: [] },
      ],
    });
    expect(ads[0]).toMatchObject({ id: "1", pageName: "Shop A", body: "Buy now", platforms: ["facebook"] });
    expect(ads[2].body).toBeNull();
    const s = summarizeAdLibrary(ads);
    expect(s.totalAdsFound).toBe(3);
    expect(s.advertisers).toEqual([{ pageName: "Shop A", activeAds: 2 }, { pageName: "Shop B", activeAds: 1 }]);
    expect(parseAdLibraryResponse({})).toEqual([]);
  });
});
