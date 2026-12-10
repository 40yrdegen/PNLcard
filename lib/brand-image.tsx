import { ImageResponse } from "next/og";
import { BRAND, COLOR, HANDLE, SITE_HOST } from "@/lib/brand";

export const imageSize = { width: 1200, height: 630 };
export const imageContentType = "image/png";
export const imageAlt = "40yrdegen PnL, a shareable OpenSea collection card";

export function brandImage() {
  return new ImageResponse(
    (
      <div
        style={{
          width: "100%",
          height: "100%",
          display: "flex",
          flexDirection: "column",
          justifyContent: "space-between",
          background: COLOR.ink,
          color: COLOR.text,
          padding: 64,
        }}
      >
        <div style={{ display: "flex", alignItems: "center", gap: 18 }}>
          <div
            style={{
              width: 72,
              height: 72,
              background: COLOR.lime,
              color: COLOR.ink,
              display: "flex",
              alignItems: "center",
              justifyContent: "center",
              fontSize: 32,
              fontWeight: 800,
            }}
          >
            40
          </div>
          <div style={{ display: "flex", fontSize: 42, fontWeight: 800 }}>{BRAND}</div>
        </div>
        <div style={{ display: "flex", flexDirection: "column", gap: 12 }}>
          <div style={{ display: "flex", fontSize: 68, fontWeight: 800, letterSpacing: -2 }}>
            One wallet. One collection.
          </div>
          <div style={{ display: "flex", gap: 28, fontSize: 28 }}>
            <span style={{ color: COLOR.profit }}>Profit in green</span>
            <span style={{ color: COLOR.loss }}>Loss in red</span>
          </div>
        </div>
        <div style={{ display: "flex", justifyContent: "space-between", fontSize: 24, color: COLOR.muted }}>
          <span>{HANDLE}</span>
          <span>{SITE_HOST}</span>
        </div>
      </div>
    ),
    { ...imageSize },
  );
}
