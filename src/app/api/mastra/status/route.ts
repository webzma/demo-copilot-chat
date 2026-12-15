import { connection, NextResponse } from "next/server";
import { getMastra, MASTRA_DB_URL } from "@/mastra/runtime";
import { LOGISTICS_AGENT_ID } from "@/mastra/agents/logistics-agent";
import { getRuntimeModeInfo } from "@/lib/runtime-config";

export async function GET() {
  await connection();
  const info = getRuntimeModeInfo();

  if (info.mode === "demo") {
    return NextResponse.json({
      ok: true,
      runtime: "ag-ui-local-demo",
      mode: info.mode,
      provider: info.provider,
      model: info.model,
      mastra: { active: false, reason: "Sin API key: se usa el agente demo local." },
    });
  }

  try {
    const mastra = getMastra();
    const agent = mastra.getAgent(LOGISTICS_AGENT_ID);
    const agentTools = await agent.listTools();
    const registeredTools = mastra.listTools() ?? {};

    return NextResponse.json({
      ok: true,
      runtime: "mastra-in-process",
      mode: info.mode,
      provider: info.provider,
      model: info.model,
      mastra: {
        active: true,
        agentId: LOGISTICS_AGENT_ID,
        agents: Object.keys(mastra.listAgents()),
        agentTools: Object.keys(agentTools),
        registeredTools: Object.keys(registeredTools),
        memory: { enabled: true, lastMessages: 20 },
        storage: { provider: "libsql", url: MASTRA_DB_URL },
      },
    });
  } catch (error) {
    return NextResponse.json(
      {
        ok: false,
        runtime: "mastra-in-process",
        mode: info.mode,
        provider: info.provider,
        model: info.model,
        error: error instanceof Error ? error.message : String(error),
      },
      { status: 500 },
    );
  }
}
