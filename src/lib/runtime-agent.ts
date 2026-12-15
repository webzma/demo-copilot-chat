import type { AbstractAgent } from "@ag-ui/client";
import { getLocalAgent } from "@ag-ui/mastra";
import { getMastra } from "@/mastra/runtime";
import { LOGISTICS_AGENT_ID } from "@/mastra/agents/logistics-agent";
import { createDemoLogisticsAgent } from "./demo-agent";
import { getRuntimeModeInfo } from "./runtime-config";

export function createLogisticsAgent(): AbstractAgent {
  const info = getRuntimeModeInfo();
  if (info.mode === "demo") {
    return createDemoLogisticsAgent();
  }
  return getLocalAgent({
    mastra: getMastra(),
    agentId: LOGISTICS_AGENT_ID,
    resourceId: "demo-user",
  });
}
