import { NextResponse } from "next/server";

export async function GET() {
  return NextResponse.json({
    ok: true,
    service: "jose-alencar-portfolio-web",
    timestamp: new Date().toISOString(),
  });
}
