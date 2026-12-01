const CHAT_TIMEOUT_MS = 45000;
const AUTH_TIMEOUT_MS = 15000;

// 自建 DataCenter 模型网关(OpenAI 兼容,会话鉴权):
//   DC_BASE_URL            网关根地址,如 https://data.sea-ridethewindbreakthewaves.xyz
//   DC_SESSION_EMAIL/PASSWORD  会话登录凭据(服务端 env,勿泄露到客户端)
//   DC_CHAT_MODEL          逻辑模型名(GET /v1/models 核对)
//   DC_PURPOSE             必需头 X-WhaleHall-Model-Purpose(默认 agent)
const DC_BASE_URL = process.env.DC_BASE_URL ?? "";
const DC_CHAT_MODEL = process.env.DC_CHAT_MODEL ?? "agnes";
const DC_PURPOSE = process.env.DC_PURPOSE ?? "agent";

interface DCSession {
  accessToken: string;
  refreshToken: string;
  expiresAtMs: number;
}

let cachedSession: DCSession | null = null;

const fetchWithTimeout = async (input: RequestInfo | URL, init: RequestInit, timeoutMs: number) => {
  const controller = new AbortController();
  const timeoutId = setTimeout(() => {
    controller.abort();
  }, timeoutMs);

  try {
    return await fetch(input, {
      ...init,
      signal: controller.signal,
    });
  } finally {
    clearTimeout(timeoutId);
  }
};

const requireSessionEnv = () => {
  const email = process.env.DC_SESSION_EMAIL ?? "";
  const password = process.env.DC_SESSION_PASSWORD ?? "";
  if (!DC_BASE_URL || !email || !password) {
    throw new Error(
      "DC model gateway is not configured (DC_BASE_URL/DC_SESSION_EMAIL/DC_SESSION_PASSWORD)",
    );
  }
  return { email, password };
};

const postSession = async (path: string, body: unknown): Promise<DCSession> => {
  const response = await fetchWithTimeout(
    `${DC_BASE_URL}${path}`,
    {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(body),
      cache: "no-store",
    },
    AUTH_TIMEOUT_MS,
  );
  if (!response.ok) {
    const detail = await response.text();
    throw new Error(`DC session ${path} failed: ${response.status} ${detail.slice(0, 200)}`);
  }
  const data = (await response.json()) as Partial<DCSession>;
  if (!data.accessToken) {
    throw new Error("DC session response has no accessToken");
  }
  return {
    accessToken: data.accessToken,
    refreshToken: data.refreshToken ?? "",
    expiresAtMs: data.expiresAtMs ?? 0,
  };
};

const ensureAccessToken = async (): Promise<string> => {
  requireSessionEnv();
  const now = Date.now();
  if (cachedSession && cachedSession.expiresAtMs - 60_000 > now) {
    return cachedSession.accessToken;
  }
  if (cachedSession?.refreshToken) {
    try {
      cachedSession = await postSession("/v1/auth/sessions/refresh", {
        refreshToken: cachedSession.refreshToken,
      });
      return cachedSession.accessToken;
    } catch {
      cachedSession = null;
    }
  }
  const { email, password } = requireSessionEnv();
  cachedSession = await postSession("/v1/auth/sessions", { email, password });
  return cachedSession.accessToken;
};

const invalidateSession = () => {
  cachedSession = null;
};

const extractMessageContent = (payload: unknown) => {
  if (!payload || typeof payload !== "object") {
    return null;
  }

  const choices = "choices" in payload ? (payload.choices as unknown[]) : [];
  if (!Array.isArray(choices) || !choices.length) {
    return null;
  }

  const firstChoice = choices[0];
  if (!firstChoice || typeof firstChoice !== "object") {
    return null;
  }

  const message =
    "message" in firstChoice ? (firstChoice.message as Record<string, unknown>) : null;
  const content = message?.content;
  return typeof content === "string" && content.trim() ? content.trim() : null;
};

const extractJSONObject = (rawText: string) => {
  const start = rawText.indexOf("{");
  const end = rawText.lastIndexOf("}");
  if (start < 0 || end <= start) {
    return null;
  }
  return rawText.slice(start, end + 1);
};

export const callChatText = async ({
  systemPrompt,
  userPrompt,
}: {
  systemPrompt: string;
  userPrompt: string;
}) => {
  const idempotencyKey =
    typeof crypto !== "undefined" && "randomUUID" in crypto
      ? crypto.randomUUID()
      : `${Date.now()}-${Math.random().toString(36).slice(2)}`;

  const doAttempt = async (token: string) =>
    fetchWithTimeout(
      `${DC_BASE_URL}/v1/chat/completions`,
      {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${token}`,
          "X-WhaleHall-Model-Purpose": DC_PURPOSE,
          "Idempotency-Key": idempotencyKey,
        },
        body: JSON.stringify({
          model: DC_CHAT_MODEL,
          messages: [
            {
              role: "system",
              content: systemPrompt,
            },
            {
              role: "user",
              content: userPrompt,
            },
          ],
          temperature: 0.3,
        }),
        cache: "no-store",
      },
      CHAT_TIMEOUT_MS,
    );

  let response = await doAttempt(await ensureAccessToken());
  if (response.status === 401) {
    invalidateSession();
    response = await doAttempt(await ensureAccessToken());
  }

  if (!response.ok) {
    const errorMessage = await response.text();
    throw new Error(`DC chat failed: ${response.status} ${errorMessage.slice(0, 400)}`);
  }

  const data = (await response.json()) as unknown;
  const content = extractMessageContent(data);
  if (!content) {
    throw new Error("DC chat response has no valid content");
  }

  return content;
};

export const callChatJson = async <T>({
  systemPrompt,
  userPrompt,
}: {
  systemPrompt: string;
  userPrompt: string;
}) => {
  const text = await callChatText({
    systemPrompt,
    userPrompt,
  });

  const jsonText = extractJSONObject(text);
  if (!jsonText) {
    throw new Error("DC chat response has no JSON object");
  }

  return JSON.parse(jsonText) as T;
};
