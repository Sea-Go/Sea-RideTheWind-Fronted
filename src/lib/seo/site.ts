export const SITE_ORIGIN = "https://sea-ridethewindbreakthewaves.xyz";
export const SITE_NAME = "识海社区";
export const SITE_DESCRIPTION = "识海社区是一个更安静、更清爽的中文内容社区。";

export const buildSiteUrl = (path = "/"): string => {
  const normalizedPath = path.startsWith("/") ? path : `/${path}`;
  return new URL(normalizedPath, SITE_ORIGIN).toString();
};
