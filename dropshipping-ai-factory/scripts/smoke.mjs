// End-to-end smoke test against a running server (default http://localhost:3000, demo mode).
// Starts a run, approves every gate, and checks the run completes. Usage: node scripts/smoke.mjs [baseUrl]
const BASE = process.argv[2] ?? process.env.BASE_URL ?? "http://localhost:3000";
const call = async (path, init = {}) => {
  const res = await fetch(BASE + path, { ...init, headers: { "content-type": "application/json" }, body: init.body ? JSON.stringify(init.body) : undefined });
  const data = await res.json();
  if (!res.ok) throw new Error(`${path} -> ${res.status} ${JSON.stringify(data)}`);
  return data;
};
const health = await call("/api/health");
if (health.mode !== "demo") throw new Error("Smoke test only runs against demo mode (it approves everything).");
const { run } = await call("/api/pipeline", { method: "POST", body: { niche: "smoke test niche", productCost: 6, sellingPrice: 44.99 } });
let status = run.status;
for (let i = 0; i < 40 && !["completed", "failed", "halted"].includes(status); i++) {
  const r = await call(`/api/pipeline/${run.id}/advance`, { method: "POST" });
  status = r.run.status;
  if (status === "waiting_approval") {
    const a = await call(`/api/tasks/${r.task.id}/approval`, { method: "POST", body: { decision: "approve" } });
    status = a.run.status;
    console.log(`approved ${r.task.stage}`);
  }
}
const { report } = await call(`/api/pipeline/${run.id}/report`);
console.log(JSON.stringify(report, null, 2));
if (report.status !== "completed" || !report.simulated) process.exit(1);
console.log("SMOKE OK");
