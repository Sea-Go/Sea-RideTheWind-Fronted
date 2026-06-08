import type { Metadata } from "next";
import { notFound } from "next/navigation";

import { CardList } from "@/app/dashboard/_components/CardList";
import { DashboardShell } from "@/app/dashboard/_components/DashboardShell";
import { normalizeDashboardSearchMode } from "@/app/dashboard/_constants/search-mode";
import {
  DASHBOARD_TAB_LABEL_MAP,
  DASHBOARD_TAB_SLUG_SET,
  DASHBOARD_TABS,
  type DashboardTabSlug,
} from "@/app/dashboard/_constants/tabs";
import { HotRankingBoard } from "@/components/hot/HotRankingBoard";
import { buildSiteUrl, SITE_NAME } from "@/lib/seo/site";
import { fetchHotArticles, fetchPublicDashboardFeed } from "@/lib/server/public-content";

interface DashboardTabPageProps {
  params: Promise<{ tab: string }>;
  searchParams: Promise<{ q?: string; mode?: string }>;
}

export const dynamic = "force-dynamic";

const PUBLIC_INDEXED_TABS = new Set<DashboardTabSlug>(["recommend", "hot"]);

export function generateStaticParams() {
  return DASHBOARD_TABS.map((tab) => ({ tab: tab.slug }));
}

export async function generateMetadata({
  params,
  searchParams,
}: DashboardTabPageProps): Promise<Metadata> {
  const { tab } = await params;
  const { q } = await searchParams;

  if (!DASHBOARD_TAB_SLUG_SET.has(tab)) {
    return {
      title: "页面不存在",
      robots: {
        index: false,
        follow: false,
      },
    };
  }

  const tabSlug = tab as DashboardTabSlug;
  const label = DASHBOARD_TAB_LABEL_MAP[tabSlug];
  const shouldIndex = PUBLIC_INDEXED_TABS.has(tabSlug) && !q?.trim();
  const canonical = buildSiteUrl(`/dashboard/${tabSlug}`);

  return {
    title: `${label}内容`,
    description: `浏览${SITE_NAME}的${label}内容。`,
    alternates: {
      canonical,
    },
    openGraph: {
      type: "website",
      siteName: SITE_NAME,
      title: `${label}内容`,
      description: `浏览${SITE_NAME}的${label}内容。`,
      url: canonical,
    },
    robots: {
      index: shouldIndex,
      follow: shouldIndex,
    },
  };
}

export default async function DashboardTabPage({ params, searchParams }: DashboardTabPageProps) {
  const { tab } = await params;
  const { q, mode } = await searchParams;

  if (!DASHBOARD_TAB_SLUG_SET.has(tab)) {
    notFound();
  }

  const tabSlug = tab as DashboardTabSlug;
  const query = typeof q === "string" ? q.trim() : "";
  const searchMode = normalizeDashboardSearchMode(mode);
  const shouldLoadPublicInitialData =
    PUBLIC_INDEXED_TABS.has(tabSlug) && !query && searchMode === "content";
  const initialHotData =
    shouldLoadPublicInitialData && tabSlug === "hot" ? await fetchHotArticles() : null;
  const initialFeed =
    shouldLoadPublicInitialData && tabSlug !== "hot"
      ? await fetchPublicDashboardFeed(tabSlug)
      : null;

  return (
    <DashboardShell query={query} mode={searchMode}>
      {tabSlug === "hot" ? (
        <HotRankingBoard embedded initialData={initialHotData} />
      ) : (
        <CardList query={query} tabSlug={tabSlug} mode={searchMode} initialFeed={initialFeed} />
      )}
    </DashboardShell>
  );
}
