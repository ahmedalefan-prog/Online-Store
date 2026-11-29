import type { MetadataRoute } from "next";

export const dynamic = "force-static";

export default function manifest(): MetadataRoute.Manifest {
  return {
    name: "بوتیک یاس — نمونهٔ آزمایشی",
    short_name: "بوتیک یاس",
    lang: "fa",
    dir: "rtl",
    start_url: "/",
    display: "standalone",
    background_color: "#edece8",
    theme_color: "#edece8",
  };
}
