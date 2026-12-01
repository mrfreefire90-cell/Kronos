"use client";
import { useState } from "react";
import { api } from "@/lib/client";
import type { Task } from "@/lib/types";

const ACTION_TEXT: Record<string, string> = {
  reviewLaunch: "Approve the launch package",
  publishProduct: "Publish this product to Shopify",
  launchCampaign: "Create this Meta campaign (spends ad budget)",
  applyOptimization: "Apply this change to the live campaign",
};

export function ApprovalButtons({ task, onDone }: { task: Task; onDone?: () => void }) {
  const [busy, setBusy] = useState<null | "approve" | "reject">(null);
  const [err, setErr] = useState<string | null>(null);
  const decide = async (decision: "approve" | "reject") => {
    setBusy(decision);
    setErr(null);
    try {
      await api(`/api/tasks/${task.id}/approval`, { method: "POST", body: { decision } });
      onDone?.();
    } catch (e) {
      setErr((e as Error).message);
    } finally {
      setBusy(null);
    }
  };
  return (
    <div className="mt-2 rounded-md border border-factory-amber/40 bg-factory-amber/5 p-2">
      <div className="text-xs text-factory-amber">⚠ {ACTION_TEXT[task.approvalKey ?? ""] ?? "Approval required"}{task.simulated ? " — simulated, nothing external will happen" : ""}</div>
      <div className="mt-2 flex gap-2">
        <button className="btn-primary" disabled={!!busy} onClick={() => decide("approve")}>{busy === "approve" ? "Approving…" : "Approve"}</button>
        <button className="btn-ghost" disabled={!!busy} onClick={() => decide("reject")}>{busy === "reject" ? "Rejecting…" : "Reject"}</button>
      </div>
      {err && <div className="mt-1 text-xs text-factory-danger">{err}</div>}
    </div>
  );
}
