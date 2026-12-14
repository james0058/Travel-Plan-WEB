import { NextResponse } from "next/server";
import {
  removePushSubscription,
  upsertPushSubscription,
} from "@/lib/push/docker-push-store";

export async function POST(request: Request) {
  try {
    const body = (await request.json()) as {
      endpoint?: string;
      keys?: { p256dh?: string; auth?: string };
      userId?: string;
      userEmail?: string;
      platform?: string;
    };
    const endpoint = String(body.endpoint || "").trim();
    const p256dh = String(body.keys?.p256dh || "").trim();
    const auth = String(body.keys?.auth || "").trim();
    if (!endpoint || !p256dh || !auth) {
      return NextResponse.json(
        { error: "Missing push subscription keys" },
        { status: 400 }
      );
    }

    upsertPushSubscription({
      endpoint,
      p256dh,
      auth,
      userId: String(body.userId || ""),
      userEmail: String(body.userEmail || "").toLowerCase(),
      platform: String(body.platform || "web"),
      updatedAt: new Date().toISOString(),
    });
    return NextResponse.json({ ok: true });
  } catch {
    return NextResponse.json({ error: "Invalid subscription payload" }, { status: 400 });
  }
}

export async function DELETE(request: Request) {
  try {
    const body = (await request.json()) as { endpoint?: string };
    const endpoint = String(body.endpoint || "").trim();
    if (endpoint) removePushSubscription(endpoint);
    return NextResponse.json({ ok: true });
  } catch {
    return NextResponse.json({ ok: true });
  }
}
