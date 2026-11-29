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
    background_color: "#f4f4f3",
    theme_color: "#f4f4f3",
  };
}
