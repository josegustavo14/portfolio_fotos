import { NextResponse } from "next/server";
import { recordAnalyticsEvent, TrackPayloadSchema } from "@/lib/analytics";

export async function POST(req: Request) {
  try {
    const raw = await req.json();
    const parsed = TrackPayloadSchema.safeParse(raw);
    if (!parsed.success) {
      return NextResponse.json({ ok: false }, { status: 400 });
    }

    await recordAnalyticsEvent(req, parsed.data);
    return NextResponse.json({ ok: true });
  } catch {
    return NextResponse.json({ ok: false }, { status: 400 });
  }
}
