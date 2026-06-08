import type { Metadata } from "next";
import { notFound } from "next/navigation";

import { buildSiteUrl, SITE_NAME } from "@/lib/seo/site";
import {
  buildArticleSummary,
  fetchPublishedArticles,
  getArticleAuthorName,
} from "@/lib/server/public-content";

import { AuthorSpaceClient } from "./AuthorSpaceClient";

export const dynamic = "force-dynamic";

interface AuthorSpacePageProps {
  params: Promise<{ id: string }>;
  searchParams: Promise<{ name?: string }>;
}

const resolveAuthorId = async (params: AuthorSpacePageProps["params"]): Promise<string> => {
  const { id } = await params;
  return decodeURIComponent(id).trim();
};

const resolveAuthorNameHint = async (
  searchParams: AuthorSpacePageProps["searchParams"],
): Promise<string> => {
  const { name } = await searchParams;
  return typeof name === "string" && name.trim() ? name.trim() : "";
};

export async function generateMetadata({
  params,
  searchParams,
}: AuthorSpacePageProps): Promise<Metadata> {
  const authorId = await resolveAuthorId(params);
  const authorNameHint = await resolveAuthorNameHint(searchParams);

  if (!authorId) {
    return {
      title: "作者空间",
      robots: {
        index: false,
        follow: false,
      },
    };
  }

  const articles = await fetchPublishedArticles({ authorId, limit: 1, maxPages: 3 });
  const authorName = articles[0]
    ? getArticleAuthorName(articles[0])
    : authorNameHint || `作者 ${authorId}`;
  const description = articles[0]
    ? `${authorName} 在 ${SITE_NAME} 发布的内容：${buildArticleSummary(articles[0], 100)}`
    : `${authorName} 在 ${SITE_NAME} 的作者空间。`;
  const canonical = buildSiteUrl(`/author/${encodeURIComponent(authorId)}`);

  return {
    title: `${authorName}的作者空间`,
    description,
    alternates: {
      canonical,
    },
    openGraph: {
      type: "profile",
      siteName: SITE_NAME,
      title: `${authorName}的作者空间`,
      description,
      url: canonical,
    },
    robots: {
      index: true,
      follow: true,
    },
  };
}

export default async function AuthorSpacePage({ params, searchParams }: AuthorSpacePageProps) {
  const authorId = await resolveAuthorId(params);
  const authorNameHint = await resolveAuthorNameHint(searchParams);

  if (!authorId) {
    notFound();
  }

  const initialArticles = await fetchPublishedArticles({ authorId, limit: 12, maxPages: 4 });

  return (
    <AuthorSpaceClient
      authorId={authorId}
      authorNameHint={authorNameHint}
      initialArticles={initialArticles}
    />
  );
}
