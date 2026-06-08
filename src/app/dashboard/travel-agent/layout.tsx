import type { ReactNode } from "react";

import { NO_INDEX_METADATA } from "@/lib/seo/noindex";

import "bytemd/dist/index.css";
import "@/components/article/bytemd-overrides.css";
import "@/components/travel-agent/travel-chat-markdown.css";

export const metadata = NO_INDEX_METADATA;

export default function DashboardTravelAgentLayout({ children }: { children: ReactNode }) {
  return children;
}
