import { buildCoverPromptFromSummary } from "./prompt-service";
import { generateStructuredSummary } from "./summary-service";
import type { CoverPipelineResult } from "./types";

// 文生图(qwen-image-plus)已随 dashscope 依赖下线:管线降级为两段——
// 结构化摘要 + 封面提示词,产物供人工出图使用。
export const runCoverPipeline = async ({
  title,
  content,
}: {
  title?: string;
  content: string;
}): Promise<CoverPipelineResult> => {
  const summaryResult = await generateStructuredSummary({ title, content });
  const summary = summaryResult.summary;

  const promptResult = await buildCoverPromptFromSummary({
    summary,
    title,
    content,
  });

  return {
    summary,
    prompt: promptResult.prompt,
    summarySource: summaryResult.source,
    summaryGroundingScore: summaryResult.groundingScore,
    promptSource: promptResult.source,
    promptGroundingMatchedCount: promptResult.groundingMatchedCount,
  };
};
