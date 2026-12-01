import { NextRequest, NextResponse } from "next/server";

import { isKnowledgeRoute } from "@/server/knowledge-routes";

// Desktop WhaleHall transports speak the canonical /v1/knowledge origin paths
// (RTWProductSearchClient / RTWCloudToolsClient) and cannot carry the /api/sea
// prefix, so this route mirrors the /api/sea knowledge gateway at those paths.
// The public surface is intentionally narrower than routes.json: only the
// module reads and the answer-sessions subtree the product contract needs.
const allowed =
  /^knowledge\/(?:modules(?:\/[^/]+(?:\/published)?)?|answer-sessions\/[^/]+(?:\/(?:searches(?:\/[^/]+)?|tool-runs(?:\/[^/]+(?:\/(?:searches(?:\/[^/]+)?|evidence-reads))?)?)|accepted-answers(?:\/[^/]+(?:\/citations)?)?)?)$/;

export async function GET(request: NextRequest, context: { params: Promise<{ path: string[] }> }) {
  return proxyKnowledge(request, context);
}

export async function POST(request: NextRequest, context: { params: Promise<{ path: string[] }> }) {
  return proxyKnowledge(request, context);
}

async function proxyKnowledge(
  request: NextRequest,
  context: { params: Promise<{ path: string[] }> },
) {
  const { path } = await context.params;
  // routes.json 与 allowed 白名单都以 knowledge/ 前缀表达契约路径。
  const pathname = `knowledge/${path.map(encodeURIComponent).join("/")}`;
  if (!allowed.test(pathname) || !isKnowledgeRoute(pathname, request.method))
    return NextResponse.json({ code: 404, msg: "未知产品契约路径", data: null }, { status: 404 });
  const userCookie = request.cookies.get("user_center_token")?.value;
  const authorization =
    request.headers.get("authorization") || (userCookie && `Bearer ${userCookie}`);
  const base = (
    process.env.KNOWLEDGE_PRODUCT_API_SERVER_URL || process.env.SEA_PRODUCT_API_SERVER_URL
  )?.trim();
  if (!base)
    return NextResponse.json(
      { code: 503, msg: "产品服务尚未配置，请设置 KNOWLEDGE_PRODUCT_API_SERVER_URL", data: null },
      { status: 503 },
    );
  const headers = new Headers({
    Accept: request.headers.get("accept") || "application/json",
    "Content-Type": request.headers.get("content-type") || "application/json",
  });
  if (authorization) headers.set("Authorization", authorization);
  try {
    const upstream = await fetch(
      `${base.replace(/\/$/, "")}/v1/${pathname}${request.nextUrl.search}`,
      {
        method: request.method,
        headers,
        body:
          request.method === "GET" || request.method === "HEAD" ? undefined : await request.text(),
        signal: request.signal,
        cache: "no-store",
      },
    );
    const responseHeaders = new Headers({
      "Content-Type": upstream.headers.get("content-type") || "application/json",
      "Cache-Control": "no-store, no-transform",
    });
    return new Response(upstream.body, { status: upstream.status, headers: responseHeaders });
  } catch (e) {
    if (request.signal.aborted) return new Response(null, { status: 499 });
    return NextResponse.json(
      { code: 502, msg: e instanceof Error ? e.message : "上游暂不可用", data: null },
      { status: 502 },
    );
  }
}
