import { readFile } from "node:fs/promises";
import { join } from "node:path";
import { ImageResponse } from "next/og";

export const alt =
  "Bin Day at binday.org. A text the night before, no app needed.";
export const size = { width: 1200, height: 630 };
export const contentType = "image/png";

const loadFont = (weight: 500 | 700) =>
  readFile(
    join(process.cwd(), `assets/fonts/inter-latin-${weight}-normal.woff`),
  );

export default async function OpengraphImage() {
  const [medium, bold] = await Promise.all([loadFont(500), loadFont(700)]);

  return new ImageResponse(
    (
      <div
        style={{
          width: "100%",
          height: "100%",
          display: "flex",
          flexDirection: "column",
          justifyContent: "space-between",
          padding: "64px 72px",
          background: "#050A14",
          color: "#F8FAFC",
          fontFamily: "Inter",
        }}
      >
        <div
          style={{
            display: "flex",
            alignItems: "center",
            justifyContent: "space-between",
          }}
        >
          <div style={{ display: "flex", alignItems: "center", gap: 24 }}>
            <div
              style={{
                display: "flex",
                alignItems: "center",
                justifyContent: "center",
                width: 84,
                height: 84,
                borderRadius: 24,
                background: "#13264B",
              }}
            >
              <svg
                width="48"
                height="48"
                viewBox="0 0 24 24"
                fill="none"
                stroke="#60A5FA"
                strokeWidth="1.9"
                strokeLinecap="round"
                strokeLinejoin="round"
              >
                <path d="M5 7h14" />
                <path d="M9 4h6a1 1 0 0 1 1 1v2H8V5a1 1 0 0 1 1-1Z" />
                <path d="M7 7l1 12a1 1 0 0 0 1 .9h6a1 1 0 0 0 1-.9L17 7" />
                <path d="M10.5 11v5" />
                <path d="M13.5 11v5" />
                <circle cx="8" cy="20" r="1.3" />
                <circle cx="16" cy="20" r="1.3" />
              </svg>
            </div>
            <div style={{ display: "flex", fontSize: 56, fontWeight: 700 }}>
              Bin Day
            </div>
          </div>
          <div
            style={{
              display: "flex",
              fontSize: 48,
              fontWeight: 700,
              color: "#60A5FA",
            }}
          >
            binday.org
          </div>
        </div>

        <div
          style={{
            display: "flex",
            flexDirection: "column",
            fontSize: 84,
            fontWeight: 700,
            lineHeight: 1.1,
            letterSpacing: -2.5,
          }}
        >
          <div style={{ display: "flex" }}>A text the night before,</div>
          <div style={{ display: "flex" }}>no app needed.</div>
        </div>

        <div
          style={{
            display: "flex",
            alignSelf: "flex-start",
            padding: "24px 34px",
            borderRadius: "36px 36px 36px 10px",
            background: "#334155",
            fontSize: 34,
            fontWeight: 500,
          }}
        >
          Tomorrow: Green Refuse Bin & Food Waste Caddy
        </div>
      </div>
    ),
    {
      ...size,
      fonts: [
        { name: "Inter", data: medium, weight: 500, style: "normal" },
        { name: "Inter", data: bold, weight: 700, style: "normal" },
      ],
    },
  );
}
