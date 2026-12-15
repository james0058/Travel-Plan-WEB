import { NextResponse } from "next/server";
import { getVerifiedSessionFromRequest } from "@/lib/auth/session";
import { d1Query, isD1Configured } from "@/lib/cloudflare/d1-client";
import {
  getServerVapidKeys,
  readPushSubscriptions,
  removePushSubscription,
} from "@/lib/push/docker-push-store";
import { sendWebPushMessage } from "@/lib/push/web-push-crypto";
import {
  logBlockedRequest,
  recordRequestTrace,
} from "@/lib/security/access-logger";

export async function POST(request: Request) {
  const session = getVerifiedSessionFromRequest(request);
  if (!session) {
    await logBlockedRequest(request, 401, "Unauthenticated push test");
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }
  void recordRequestTrace({
    request,
    session,
    action: "api_access",
    statusCode: 200,
    writeActivityRow: false,
    traceMinIntervalMs: 30_000,
  });
  try {
    const body = (await request.json().catch(() => ({}))) as {
      endpoint?: string;
      title?: string;
      body?: string;
    };

    const { publicKey, privateJwk } = await getServerVapidKeys();
    if (!publicKey || !privateJwk) {
      return NextResponse.json({ ok: false, sent: 0 });
    }

    if (isD1Configured()) {
      const ep = String(body.endpoint || "").trim();
      const rowsRes = ep
        ? await d1Query<{ endpoint: string; p256dh: string; auth: string }>(
            "SELECT endpoint, p256dh, auth FROM push_subscriptions WHERE endpoint = ? AND (user_id = ? OR LOWER(user_email) = ?)",
            [ep, session.uid, session.email]
          )
        : await d1Query<{ endpoint: string; p256dh: string; auth: string }>(
            "SELECT endpoint, p256dh, auth FROM push_subscriptions WHERE user_id = ? OR LOWER(user_email) = ?",
            [session.uid, session.email]
          );
      const targets = rowsRes.results || [];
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
        if (res.gone) {
          await d1Query("DELETE FROM push_subscriptions WHERE endpoint = ?", [
            sub.endpoint,
          ]);
        }
      }
      return NextResponse.json({ ok: sent > 0, sent });
    }

    const subs = readPushSubscriptions();
    const targets = body.endpoint
      ? subs.filter(
          (s) =>
            s.endpoint === body.endpoint &&
            (s.userId === session.uid ||
              s.userEmail.toLowerCase() === session.email)
        )
      : subs.filter(
          (s) =>
            s.userId === session.uid ||
            s.userEmail.toLowerCase() === session.email
        );

    if (targets.length === 0) {
      return NextResponse.json({ ok: false, sent: 0 });
    }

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
