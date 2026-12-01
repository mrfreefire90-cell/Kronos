// In-process change bus. Every store write emits "change"; the SSE endpoint (/api/stream)
// pushes a fresh snapshot to connected browsers. Other instances are covered by the SSE
// endpoint's periodic refresh.
import { EventEmitter } from "node:events";

const g = globalThis as unknown as { __factoryBus?: EventEmitter };
export const bus: EventEmitter = (g.__factoryBus ??= Object.assign(new EventEmitter(), {}).setMaxListeners(1000));

export function emitChange(kind: string) {
  bus.emit("change", kind);
}
