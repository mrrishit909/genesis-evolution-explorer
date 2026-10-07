// Per-frame runtime that must not go through React: the motion orchestrator and telemetry.
import { Orchestrator } from "@genesis/motion";
import { Telemetry } from "@genesis/telemetry";

export const orchestrator = new Orchestrator();
export const telemetry = new Telemetry((s) => {
  const api = process.env.NEXT_PUBLIC_API_URL;
  if (api && typeof navigator !== "undefined") navigator.sendBeacon?.(`${api}/v1/telemetry`, new Blob([JSON.stringify(s)], { type: "application/json" }));
});
