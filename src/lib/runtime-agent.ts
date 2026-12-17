import type { AbstractAgent } from "@ag-ui/client";
import { getLocalAgent } from "@ag-ui/mastra";
import { getMastra } from "@/mastra/runtime";
import { LOGISTICS_AGENT_ID } from "@/mastra/agents/logistics-agent";

export function createLogisticsAgent(): AbstractAgent {
  return getLocalAgent({
    mastra: getMastra(),
    agentId: LOGISTICS_AGENT_ID,
    resourceId: "demo-user",
  });
}
