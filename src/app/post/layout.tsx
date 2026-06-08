import type { ReactNode } from "react";

import { NO_INDEX_METADATA } from "@/lib/seo/noindex";

import "bytemd/dist/index.css";
import "@/components/article/bytemd-overrides.css";

export const metadata = NO_INDEX_METADATA;

export default function PostLayout({ children }: { children: ReactNode }) {
  return children;
}
