import "server-only";

import type { ArticleItem } from "@/services/article";
import type { HotArticleItem, HotArticlesResponse } from "@/services/hot";
import type { DashboardFeedResponse, DashboardPost } from "@/types";

export const PUBLISHED_ARTICLE_STATUS = 2;

const DEFAULT_ARTICLE_PAGE_SIZE = 100;
const DASHBOARD_PUBLIC_LIMIT = 20;
const SITEMAP_ARTICLE_LIMIT = 1000;

const asRecord = (value: unknown): Record<string, unknown> | null =>
  value && typeof value === "object" && !Array.isArray(value)
    ? (value as Record<string, unknown>)
    : null;

const normalizeBaseUrl = (value?: string): string | null => {
  const trimmed = value?.trim();
  return trimmed ? trimmed.replace(/\/+$/, "") : null;
};

const getArticleApiBaseUrl = (): string | null =>
  normalizeBaseUrl(process.env.ARTICLE_API_SERVER_URL);

const getHotApiBaseUrl = (): string | null => normalizeBaseUrl(process.env.HOT_API_SERVER_URL);

const toText = (value: unknown, fallback = ""): string =>
  typeof value === "string" && value.trim()
    ? value.trim()
    : value === undefined || value === null
      ? fallback
      : String(value).trim() || fallback;

const toNumber = (value: unknown, fallback = 0): number => {
  if (typeof value === "number" && Number.isFinite(value)) {
    return value;
  }
  if (typeof value === "string" && value.trim()) {
    const parsed = Number(value);
    if (Number.isFinite(parsed)) {
      return parsed;
    }
  }
  return fallback;
};

const fetchJson = async (url: URL): Promise<unknown> => {
  const response = await fetch(url, {
    cache: "no-store",
  });
  const text = await response.text();
  const payload = text ? (JSON.parse(text) as unknown) : null;
  if (!response.ok) {
    const record = asRecord(payload);
    throw new Error(toText(record?.msg ?? record?.message ?? record?.error, "请求失败"));
  }
  return unwrapApiPayload(payload);
};

const unwrapApiPayload = (payload: unknown): unknown => {
  const record = asRecord(payload);
  if (!record) {
    return payload;
  }

  if (typeof record.code === "number" && Object.hasOwn(record, "data")) {
    if (record.code !== 200) {
      throw new Error(toText(record.msg, "请求失败"));
    }
    return record.data;
  }

  return payload;
};

const pickArticle = (payload: unknown): ArticleItem | null => {
  const value = unwrapApiPayload(payload);
  const record = asRecord(value);
  if (!record) {
    return null;
  }

  const nestedArticle = asRecord(record.article);
  if (nestedArticle) {
    return nestedArticle as ArticleItem;
  }

  const nestedData = asRecord(record.data);
  if (nestedData) {
    const nested = asRecord(nestedData.article) ?? nestedData;
    return nested as ArticleItem;
  }

  return record as ArticleItem;
};

const pickArticles = (payload: unknown): ArticleItem[] => {
  const value = unwrapApiPayload(payload);
  const record = asRecord(value);
  if (!record) {
    return [];
  }

  for (const key of ["articles", "list", "items", "records", "rows"]) {
    const items = record[key];
    if (Array.isArray(items)) {
      return items.map((item) => item as ArticleItem);
    }
  }

  const nestedData = asRecord(record.data);
  return nestedData ? pickArticles(nestedData) : [];
};

export const isPublishedArticle = (article: ArticleItem | Record<string, unknown>): boolean =>
  toNumber(article.status, 0) === PUBLISHED_ARTICLE_STATUS;

export const getArticleId = (article: ArticleItem | Record<string, unknown>): string =>
  toText(article.id ?? article.article_id);

export const getArticleTitle = (article: ArticleItem | Record<string, unknown>): string =>
  toText(article.title, "未命名文章");

export const getArticleCover = (article: ArticleItem | Record<string, unknown>): string =>
  toText(article.cover_image_url ?? article.cover);

export const getArticleAuthorId = (article: ArticleItem | Record<string, unknown>): string =>
  toText(article.author_id);

export const getArticleAuthorName = (article: ArticleItem | Record<string, unknown>): string => {
  const authorName = toText(article.author_name ?? article.username);
  const authorId = getArticleAuthorId(article);
  return authorName || (authorId ? `用户 ${authorId}` : "未知作者");
};

export const getArticlePublishedAt = (article: ArticleItem | Record<string, unknown>): string =>
  toText(article.create_time ?? article.created_at ?? article.published_at);

export const getArticleLastModified = (
  article: ArticleItem | Record<string, unknown>,
): Date | undefined => {
  const value = toText(
    article.update_time ?? article.updated_at ?? article.create_time ?? article.created_at,
  );
  if (!value) {
    return undefined;
  }

  const timestamp = toNumber(value, Number.NaN);
  const date = Number.isFinite(timestamp)
    ? new Date(timestamp > 1_000_000_000_000 ? timestamp : timestamp * 1000)
    : new Date(value);
  return Number.isNaN(date.getTime()) ? undefined : date;
};

export const stripMarkdown = (value: string): string =>
  value
    .replace(/!\[[^\]]*]\([^)]+\)/g, "")
    .replace(/\[[^\]]+]\(([^)]+)\)/g, "$1")
    .replace(/[`#>*_~\-]+/g, " ")
    .replace(/<[^>]+>/g, " ")
    .replace(/\s+/g, " ")
    .trim();

export const buildArticleSummary = (
  article: ArticleItem | Record<string, unknown>,
  limit = 150,
): string => {
  const brief = toText(article.brief);
  const content = brief || stripMarkdown(toText(article.content));
  if (!content) {
    return "识海社区文章。";
  }
  return content.length > limit ? `${content.slice(0, limit)}...` : content;
};

export const articleToDashboardPost = (
  article: ArticleItem | Record<string, unknown>,
  index: number,
): DashboardPost => {
  const id = getArticleId(article) || `article-${index}`;
  return {
    id,
    title: getArticleTitle(article),
    image: getArticleCover(article) || null,
    author: getArticleAuthorName(article),
    likes: toNumber(article.like_count ?? article.likes, 0),
    content: buildArticleSummary(article, 120),
    publishedAt: getArticlePublishedAt(article),
  };
};

export const fetchArticleById = async (
  id: string,
  { incrementView = false }: { incrementView?: boolean } = {},
): Promise<ArticleItem | null> => {
  const baseUrl = getArticleApiBaseUrl();
  if (!baseUrl || !id.trim()) {
    return null;
  }

  const url = new URL(`/v1/article/${encodeURIComponent(id)}`, baseUrl);
  url.searchParams.set("incr_view", String(incrementView));
  const payload = await fetchJson(url).catch(() => null);
  const article = pickArticle(payload);
  if (!article) {
    return null;
  }

  return {
    ...article,
    id: article.id ?? article.article_id ?? id,
    article_id: article.article_id ?? article.id ?? id,
  };
};

export const fetchPublishedArticleById = async (
  id: string,
  options?: { incrementView?: boolean },
): Promise<ArticleItem | null> => {
  const article = await fetchArticleById(id, options);
  return article && isPublishedArticle(article) ? article : null;
};

export const fetchPublishedArticles = async ({
  authorId,
  limit = DASHBOARD_PUBLIC_LIMIT,
  maxPages = 8,
  sortBy = "create_time",
  desc = true,
}: {
  authorId?: string;
  limit?: number;
  maxPages?: number;
  sortBy?: string;
  desc?: boolean;
} = {}): Promise<ArticleItem[]> => {
  const baseUrl = getArticleApiBaseUrl();
  if (!baseUrl) {
    return [];
  }

  const articles: ArticleItem[] = [];
  for (let page = 1; page <= maxPages && articles.length < limit; page += 1) {
    const url = new URL("/v1/articles", baseUrl);
    url.searchParams.set("page", String(page));
    url.searchParams.set("page_size", String(DEFAULT_ARTICLE_PAGE_SIZE));
    url.searchParams.set("sort_by", sortBy);
    url.searchParams.set("desc", String(desc));
    if (authorId) {
      url.searchParams.set("author_id", authorId);
    }

    const payload = await fetchJson(url).catch(() => null);
    const pageArticles = pickArticles(payload);
    if (!pageArticles.length) {
      break;
    }

    articles.push(...pageArticles.filter(isPublishedArticle));
    if (pageArticles.length < DEFAULT_ARTICLE_PAGE_SIZE) {
      break;
    }
  }

  return articles.slice(0, limit);
};

export const fetchPublishedArticlesForSitemap = async (): Promise<ArticleItem[]> =>
  fetchPublishedArticles({
    limit: SITEMAP_ARTICLE_LIMIT,
    maxPages: Math.ceil(SITEMAP_ARTICLE_LIMIT / DEFAULT_ARTICLE_PAGE_SIZE),
  });

const hotItemToDashboardPost = (item: HotArticleItem): DashboardPost => ({
  id: toText(item.article_id),
  title: toText(item.title, "未命名文章"),
  image: toText(item.cover_image_url) || null,
  author: item.author_id ? `用户 ${item.author_id}` : "未知作者",
  likes: toNumber(item.like_count, 0),
  content: toText(item.brief, "暂无摘要"),
  publishedAt: item.create_time ? String(item.create_time) : "",
});

export const fetchHotArticles = async (): Promise<HotArticlesResponse | null> => {
  const baseUrl = getHotApiBaseUrl();
  if (!baseUrl) {
    return null;
  }

  const url = new URL("/v1/articles", baseUrl);
  url.searchParams.set("page", "1");
  url.searchParams.set("page_size", String(DASHBOARD_PUBLIC_LIMIT));
  const payload = await fetchJson(url).catch(() => null);
  const record = asRecord(payload);
  const items = record?.items;
  if (!record || !Array.isArray(items)) {
    return null;
  }

  return {
    items: items as HotArticleItem[],
    total: toNumber(record.total, items.length),
    page: toNumber(record.page, 1),
    page_size: toNumber(record.page_size, DASHBOARD_PUBLIC_LIMIT),
    scope: toText(record.scope),
  };
};

export const fetchPublicDashboardFeed = async (tabSlug: string): Promise<DashboardFeedResponse> => {
  const hotData = tabSlug === "hot" ? await fetchHotArticles() : null;
  const posts = hotData
    ? hotData.items.map(hotItemToDashboardPost).filter((post) => post.id)
    : (await fetchPublishedArticles({ limit: DASHBOARD_PUBLIC_LIMIT })).map(articleToDashboardPost);

  const authorIdMap = Object.fromEntries(
    posts
      .map((post, index) => {
        if (hotData) {
          return [post.id, toText(hotData.items[index]?.author_id)];
        }
        return [post.id, ""];
      })
      .filter(([, authorId]) => authorId),
  );

  return {
    posts,
    authorResults: [],
    searchEvidence: null,
    authorIdMap,
    fetchedAt: Date.now(),
  };
};

export const collectAuthorEntriesFromArticles = (
  articles: ArticleItem[],
): Array<{ id: string; name: string; lastModified?: Date }> => {
  const authors = new Map<string, { id: string; name: string; lastModified?: Date }>();
  for (const article of articles) {
    const id = getArticleAuthorId(article);
    if (!id || authors.has(id)) {
      continue;
    }
    authors.set(id, {
      id,
      name: getArticleAuthorName(article),
      lastModified: getArticleLastModified(article),
    });
  }
  return Array.from(authors.values());
};
