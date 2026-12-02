import type { MetadataRoute } from "next";

export default function manifest(): MetadataRoute.Manifest {
  return {
    name: "FileOk",
    short_name: "FileOk",
    description:
      "Tamper-proof academic credential verification platform with hybrid Web2 speed and Web3 immutability.",
    start_url: "/",
    display: "standalone",
    background_color: "#F8FAFC",
    theme_color: "#10B981",
    icons: [
      {
        src: "/icons/icon-192x192.png",
        sizes: "192x192",
        type: "image/png",
      },
      {
        src: "/icons/icon-512x512.png",
        sizes: "512x512",
        type: "image/png",
      },
    ],
  };
}
