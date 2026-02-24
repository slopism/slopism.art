import type { MetadataRoute } from "next";

export default function robots(): MetadataRoute.Robots {
  return {
    rules: { userAgent: "*", allow: "/" },
    sitemap: "https://slopism.art/sitemap.xml",
    host: "https://slopism.art",
  };
}
