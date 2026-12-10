import { ImageResponse } from "next/og";
import { COLOR } from "@/lib/brand";

export const size = { width: 32, height: 32 };
export const contentType = "image/png";

export default function Icon() {
  return new ImageResponse(
    (
      <div
        style={{
          width: "100%",
          height: "100%",
          background: COLOR.ink,
          color: COLOR.lime,
          display: "flex",
          alignItems: "center",
          justifyContent: "center",
          fontSize: 11,
          fontWeight: 600,
          letterSpacing: 0,
        }}
      >
        40y
      </div>
    ),
    { ...size },
  );
}
