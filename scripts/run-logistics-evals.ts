import { runEvals } from "@mastra/core/evals";
import { checks } from "@mastra/evals/checks";
import { getMastra } from "../src/mastra/runtime";
import { LOGISTICS_AGENT_ID } from "../src/mastra/agents/logistics-agent";
import {
  LOGISTICS_EVAL_CASES,
  LOGISTICS_EVAL_SCORERS,
  type LogisticsEvalGroundTruth,
} from "../src/mastra/evals/logistics-evals";
import { getRuntimeModeInfo } from "../src/lib/runtime-config";

async function main() {
  const modeInfo = getRuntimeModeInfo();
  if (modeInfo.mode === "demo") {
    console.error(
      "Las evals del agente necesitan un proveedor LLM configurado (OPENAI_API_KEY, GOOGLE_API_KEY o ANTHROPIC_API_KEY).",
    );
    process.exit(1);
  }

  const filter = process.env.EVAL_CASE_ID?.trim().toLowerCase();
  const cases = filter
    ? LOGISTICS_EVAL_CASES.filter((item) =>
        item.groundTruth.caseId.toLowerCase().includes(filter),
      )
    : LOGISTICS_EVAL_CASES;

  if (cases.length === 0) {
    console.error(`No hay casos de eval que coincidan con "${filter}".`);
    process.exit(1);
  }

  const concurrency = Number(process.env.EVAL_CONCURRENCY ?? 2);
  const mastra = getMastra();
  const agent = mastra.getAgent(LOGISTICS_AGENT_ID);

  console.log(
    `Ejecutando ${cases.length} casos de eval con ${modeInfo.provider} (${modeInfo.model})...`,
  );
  for (const item of cases) {
    console.log(`- ${item.groundTruth.caseId}: ${item.input}`);
  }

  const result = await runEvals({
    target: agent,
    data: cases.map(({ input, groundTruth, requestContext }) => ({
      input,
      groundTruth,
      requestContext,
    })),
    gates: [checks.noToolErrors()],
    scorers: [
      {
        scorer: LOGISTICS_EVAL_SCORERS.expectedRouteScorer,
        threshold: 0.8,
      },
      {
        scorer: LOGISTICS_EVAL_SCORERS.expectedToolScorer,
        threshold: 0.8,
      },
      {
        scorer: LOGISTICS_EVAL_SCORERS.safeActionLanguageScorer,
        threshold: 1,
      },
    ],
    concurrency: Number.isFinite(concurrency) && concurrency > 0 ? concurrency : 2,
    onItemComplete: ({ item, targetResult, scorerResults }) => {
      const groundTruth = item.groundTruth as LogisticsEvalGroundTruth;
      console.log(`\n=== ${groundTruth.caseId} ===`);
      const output = targetResult.text?.trim();
      if (output) {
        console.log(output.slice(0, 500));
      }
      for (const [id, rawResult] of Object.entries(scorerResults)) {
        const scoreResult = rawResult as { score?: number; reason?: string };
        console.log(
          `  ${id}: ${scoreResult.score ?? "n/a"}${
            scoreResult.reason ? ` — ${scoreResult.reason}` : ""
          }`,
        );
      }
    },
  });

  console.log("\nResumen de evals:");
  console.log(JSON.stringify(result, null, 2));

  if (result.verdict !== "passed") {
    console.error(
      `\nVeredicto: ${result.verdict ?? "sin veredicto"} (se esperaba "passed").`,
    );
    process.exitCode = 1;
  }
}

main().catch((error) => {
  console.error(error);
  process.exitCode = 1;
});
