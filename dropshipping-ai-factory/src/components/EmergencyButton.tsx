"use client";
import { useState } from "react";
import { api } from "@/lib/client";

export function EmergencyButton({ active, onChange }: { active: boolean; onChange?: () => void }) {
  const [busy, setBusy] = useState(false);
  const toggle = async () => {
    if (!active && !confirm("EMERGENCY STOP: freeze all agents, halt all runs and pause every campaign launched by the factory?")) return;
    setBusy(true);
    try {
      await api("/api/emergency", { method: "POST", body: { active: !active } });
      onChange?.();
    } finally {
      setBusy(false);
    }
  };
  return (
    <button onClick={toggle} disabled={busy} className={active ? "btn-amber" : "btn-danger"} title="Emergency stop">
      {active ? "⏵ Release emergency stop" : "⛔ EMERGENCY STOP"}
    </button>
  );
}
