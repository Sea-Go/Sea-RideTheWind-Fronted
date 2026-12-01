import { NextRequest, NextResponse } from "next/server";

import { generateCoverAssetFromContent } from "@/lib/cover";

// 文生图已下线:返回结构化摘要 + 封面提示词(供人工出图)。
export async function POST(request: NextRequest) {
  try {
    const { title, content } = await request.json();

    if (typeof content !== "string" || !content.trim()) {
      return NextResponse.json({ success: false, error: "文章内容不能为空" }, { status: 400 });
    }

    const result = await generateCoverAssetFromContent({
      title: typeof title === "string" ? title : undefined,
      content,
    });

    return NextResponse.json({
      success: true,
      prompt: result.prompt,
      promptSource: result.promptSource,
      promptGroundingMatchedCount: result.promptGroundingMatchedCount,
      summary: result.summary,
      summarySource: result.summarySource,
      summaryGroundingScore: result.summaryGroundingScore,
    });
  } catch (error) {
    console.error("Failed to generate cover prompt:", error);
    return NextResponse.json({ success: false, error: "封面提示词生成失败" }, { status: 500 });
  }
}
