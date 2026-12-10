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
          background: COLOR.lime,
          color: COLOR.ink,
          display: "flex",
          alignItems: "center",
          justifyContent: "center",
          fontSize: 15,
          fontWeight: 800,
          letterSpacing: -1,
        }}
      >
        40
      </div>
    ),
    { ...size },
  );
}
