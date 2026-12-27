import { ImageResponse } from "next/og";
import { getPublicJamming } from "@/lib/jamming/server";
import { formatClock, formatDay } from "@/lib/jamming/shared";

export const alt = "Bhajan Jamming with Sharath Kancherla";
export const size = { width: 1200, height: 630 };
export const contentType = "image/png";
export const dynamic = "force-dynamic";

/** The picture WhatsApp and others show when the link is shared. */
export default async function Image({ params }: { params: Promise<{ slug: string }> }) {
  // Drafts are not public, so they get the plain picture
  const jamming = await getPublicJamming((await params).slug, false);

  return new ImageResponse(
    (
      <div style={{ width: "100%", height: "100%", display: "flex", background: "#1c1f4a", padding: 36 }}>
        <div
          style={{
            flex: 1,
            display: "flex",
            flexDirection: "column",
            alignItems: "center",
            justifyContent: "center",
            background: "#faf7f2",
            borderRadius: 32,
            border: "6px solid #e8962e",
            padding: 60,
            textAlign: "center",
            color: "#1c1f4a",
          }}
        >
          <div style={{ fontSize: 30, letterSpacing: 8, color: "#b86a16" }}>SHARATH KANCHERLA</div>
          <div style={{ fontSize: 76, fontWeight: 700, lineHeight: 1.15, marginTop: 28 }}>
            {jamming ? jamming.title.slice(0, 80) : "Bhajan Jamming"}
          </div>
          {jamming && (
            <div style={{ fontSize: 36, marginTop: 34 }}>
              {`${formatDay(jamming.eventStartsAt)} · ${formatClock(jamming.eventStartsAt)} IST`}
            </div>
          )}
          {jamming?.venue && <div style={{ fontSize: 30, marginTop: 14, color: "#5a5e7a" }}>{jamming.venue.slice(0, 80)}</div>}
        </div>
      </div>
    ),
    size,
  );
}
