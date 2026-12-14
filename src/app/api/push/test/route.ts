import { NextResponse } from "next/server";
import {
  getServerVapidKeys,
  readPushSubscriptions,
  removePushSubscription,
} from "@/lib/push/docker-push-store";
import { sendWebPushMessage } from "@/lib/push/web-push-crypto";

export async function POST(request: Request) {
  try {
    const body = (await request.json().catch(() => ({}))) as {
      endpoint?: string;
      userId?: string;
      userEmail?: string;
      title?: string;
      body?: string;
    };

    const subs = readPushSubscriptions();
    const targets = body.endpoint
      ? subs.filter((s) => s.endpoint === body.endpoint)
      : subs.filter(
          (s) =>
            (body.userId && s.userId === body.userId) ||
            (body.userEmail &&
              s.userEmail.toLowerCase() === body.userEmail.toLowerCase())
        );

    if (targets.length === 0) {
      return NextResponse.json({ ok: false, sent: 0 });
    }

    const { publicKey, privateJwk } = await getServerVapidKeys();
    let sent = 0;
    for (const sub of targets) {
      const res = await sendWebPushMessage(
        sub,
        {
          title: body.title || "🔔 เปิดแจ้งเตือน PuffyTrip บนอุปกรณ์แล้ว!",
          body:
            body.body ||
            "เมื่อมีบิลใหม่ เพื่อนกดจ่าย หรือขอเข้าทริป ระบบจะแจ้งเตือนขึ้นอุปกรณ์นี้ทันที",
          tag: "puffytrip-welcome",
          url: "/",
        },
        publicKey,
        privateJwk
      );
      if (res.ok) sent++;
      if (res.gone) removePushSubscription(sub.endpoint);
    }

    return NextResponse.json({ ok: sent > 0, sent });
  } catch {
    return NextResponse.json({ ok: false, sent: 0 }, { status: 500 });
  }
}
