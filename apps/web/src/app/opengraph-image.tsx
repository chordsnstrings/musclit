import { ImageResponse } from "next/og";

export const alt = "Musclit: film a set, post a Reel with the muscles lit up";
export const size = { width: 1200, height: 630 };
export const contentType = "image/png";

// Default share image for every page (pages can add their own later).
export default function OgImage() {
  return new ImageResponse(
    (
      <div style={{ width: "100%", height: "100%", display: "flex", flexDirection: "column", justifyContent: "space-between", padding: 72, background: "#f7f6f2", color: "#141414" }}>
        <div style={{ display: "flex", alignItems: "center", gap: 14, fontSize: 34, fontWeight: 600, letterSpacing: -1 }}>
          <div style={{ width: 22, height: 22, borderRadius: 11, background: "#ff2d2d" }} />Musclit
        </div>
        <div style={{ display: "flex", flexDirection: "column" }}>
          <div style={{ fontSize: 84, fontWeight: 700, lineHeight: 1, letterSpacing: -4, maxWidth: 940 }}>Film a set. Post a Reel with the muscles lit up.</div>
          <div style={{ marginTop: 28, fontSize: 30, color: "#625f59" }}>Free check first · $2 a Reel · No watermark</div>
        </div>
      </div>
    ),
    size,
  );
}
