import type { MetadataRoute } from "next";

import { buildSiteUrl } from "@/lib/seo/site";
import {
  collectAuthorEntriesFromArticles,
  fetchPublishedArticlesForSitemap,
  getArticleId,
  getArticleLastModified,
} from "@/lib/server/public-content";

export const dynamic = "force-dynamic";

export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  const articles = await fetchPublishedArticlesForSitemap();
  const now = new Date();

  const staticEntries: MetadataRoute.Sitemap = [
    {
      url: buildSiteUrl("/"),
      lastModified: now,
      changeFrequency: "daily",
      priority: 1,
    },
    {
      url: buildSiteUrl("/dashboard/recommend"),
      lastModified: now,
      changeFrequency: "hourly",
      priority: 0.9,
    },
    {
      url: buildSiteUrl("/dashboard/hot"),
      lastModified: now,
      changeFrequency: "hourly",
      priority: 0.9,
    },
  ];

  const articleEntries: MetadataRoute.Sitemap = [];
  for (const article of articles) {
    const id = getArticleId(article);
    if (!id) {
      continue;
    }
    articleEntries.push({
      url: buildSiteUrl(`/article/${encodeURIComponent(id)}`),
      lastModified: getArticleLastModified(article) ?? now,
      changeFrequency: "weekly",
      priority: 0.8,
    });
  }

  const authorEntries: MetadataRoute.Sitemap = collectAuthorEntriesFromArticles(articles).map(
    (author) => ({
      url: buildSiteUrl(`/author/${encodeURIComponent(author.id)}`),
      lastModified: author.lastModified ?? now,
      changeFrequency: "weekly",
      priority: 0.6,
    }),
  );

  return [...staticEntries, ...authorEntries, ...articleEntries];
}
