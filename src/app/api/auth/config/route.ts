import { NextResponse } from "next/server";

export async function GET() {
  const clientId = process.env.NEXT_PUBLIC_GOOGLE_CLIENT_ID || "";
  return NextResponse.json({
    hasClientId: !!clientId && clientId.includes(".apps.googleusercontent.com"),
    clientId,
  });
}

export async function POST(request: Request) {
  try {
    const { clientId } = (await request.json()) as { clientId?: string };
    const cleanId = (clientId || "").trim();

    if (!cleanId || !cleanId.includes(".apps.googleusercontent.com")) {
      return NextResponse.json(
        {
          success: false,
          error: "Google Client ID ต้องลงท้ายด้วย .apps.googleusercontent.com",
        },
        { status: 400 }
      );
    }

    return NextResponse.json({
      success: true,
      message: "เปิดใช้งาน Google Client ID สำเร็จ!",
      clientId: cleanId,
    });
  } catch (err) {
    return NextResponse.json(
      {
        success: false,
        error: err instanceof Error ? err.message : "Failed to save Client ID",
      },
      { status: 500 }
    );
  }
}
