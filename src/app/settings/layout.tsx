import type { ReactNode } from "react";

import { NO_INDEX_METADATA } from "@/lib/seo/noindex";

export const metadata = NO_INDEX_METADATA;

export default function SettingsLayout({ children }: { children: ReactNode }) {
  return children;
}
