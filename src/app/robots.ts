import type { MetadataRoute } from "next";

import { buildSiteUrl, SITE_ORIGIN } from "@/lib/seo/site";

export default function robots(): MetadataRoute.Robots {
  return {
    rules: [
      {
        userAgent: "*",
        allow: ["/", "/dashboard/recommend", "/dashboard/hot", "/article/", "/author/"],
        disallow: [
          "/api/",
          "/admin/",
          "/login",
          "/messages",
          "/onboarding/",
          "/post/",
          "/profile/",
          "/settings",
          "/dashboard/travel-agent",
        ],
      },
    ],
    sitemap: buildSiteUrl("/sitemap.xml"),
    host: SITE_ORIGIN,
  };
}
