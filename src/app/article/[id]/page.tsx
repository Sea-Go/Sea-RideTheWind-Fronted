import type { Metadata } from "next";
import { notFound } from "next/navigation";

import { buildSiteUrl, SITE_NAME } from "@/lib/seo/site";
import {
  buildArticleSummary,
  fetchPublishedArticleById,
  getArticleCover,
  getArticleTitle,
} from "@/lib/server/public-content";

import { ArticleDetailClient } from "./ArticleDetailClient";

export const dynamic = "force-dynamic";

interface ArticleDetailPageProps {
  params: Promise<{ id: string }>;
}

const resolveArticleId = async (params: ArticleDetailPageProps["params"]): Promise<string> => {
  const { id } = await params;
  return decodeURIComponent(id);
};

export async function generateMetadata({ params }: ArticleDetailPageProps): Promise<Metadata> {
  const articleId = await resolveArticleId(params);
  const article = await fetchPublishedArticleById(articleId);

  if (!article) {
    return {
      title: "文章不存在",
      robots: {
        index: false,
        follow: false,
      },
    };
  }

  const title = getArticleTitle(article);
  const description = buildArticleSummary(article);
  const cover = getArticleCover(article);
  const canonical = buildSiteUrl(`/article/${encodeURIComponent(articleId)}`);

  return {
    title,
    description,
    alternates: {
      canonical,
    },
    openGraph: {
      type: "article",
      siteName: SITE_NAME,
      title,
      description,
      url: canonical,
      images: cover ? [{ url: cover, alt: title }] : undefined,
    },
    robots: {
      index: true,
      follow: true,
    },
  };
}

export default async function ArticleDetailPage({ params }: ArticleDetailPageProps) {
  const articleId = await resolveArticleId(params);
  const article = await fetchPublishedArticleById(articleId, { incrementView: false });

  if (!article) {
    notFound();
  }

  return <ArticleDetailClient articleId={articleId} initialArticle={article} />;
}
