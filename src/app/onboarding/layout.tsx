import type { ReactNode } from "react";

import { NO_INDEX_METADATA } from "@/lib/seo/noindex";

export const metadata = NO_INDEX_METADATA;

export default function OnboardingLayout({ children }: { children: ReactNode }) {
  return children;
}
