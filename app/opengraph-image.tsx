import { ImageResponse } from "next/og";
import { readDiscoverCache } from "@/lib/discover";

export const alt = "Troves — an archive of architecture books";
export const size = { width: 1200, height: 630 };
export const contentType = "image/png";

export default async function OgImage() {
  const cache = readDiscoverCache();
  return new ImageResponse(
    (
      <div
        style={{
          width: "100%",
          height: "100%",
          display: "flex",
          flexDirection: "column",
          justifyContent: "space-between",
          background: "#ffffff",
          color: "#111111",
          padding: "80px 90px",
          fontFamily: "sans-serif",
        }}
      >
        <div
          style={{
            display: "flex",
            justifyContent: "space-between",
            alignItems: "baseline",
            fontSize: 20,
            letterSpacing: 6,
            textTransform: "uppercase",
            color: "#555",
          }}
        >
          <span>Troves</span>
          <span>An Archive</span>
        </div>

        <div
          style={{
            display: "flex",
            alignItems: "center",
            gap: 60,
          }}
        >
          <svg width="160" height="160" viewBox="0 0 100 100">
            <path
              d="M 10 90 L 10 50 A 40 35 0 0 1 90 50 L 90 90 Z"
              fill="#111111"
            />
          </svg>
          <div
            style={{
              display: "flex",
              flexDirection: "column",
              gap: 20,
            }}
          >
            <div
              style={{
                fontSize: 160,
                letterSpacing: -6,
                lineHeight: 1,
                fontWeight: 400,
              }}
            >
              Troves
            </div>
            <div
              style={{
                fontSize: 28,
                color: "#333",
                maxWidth: 780,
                lineHeight: 1.3,
              }}
            >
              An archive of architecture, design, and theory books — sourced
              live from eBay.
            </div>
          </div>
        </div>

        <div
          style={{
            display: "flex",
            justifyContent: "space-between",
            alignItems: "baseline",
            fontSize: 20,
            letterSpacing: 5,
            textTransform: "uppercase",
            color: "#555",
            borderTop: "1px solid #111",
            paddingTop: 20,
          }}
        >
          <span>{cache.length.toLocaleString()} titles indexed</span>
          <span>troves-five.vercel.app</span>
        </div>
      </div>
    ),
    size,
  );
}
