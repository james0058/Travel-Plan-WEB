import { NextResponse } from "next/server";
import { getVerifiedSessionFromRequest } from "@/lib/auth/session";
import { d1Query, isD1Configured } from "@/lib/cloudflare/d1-client";
import {
  removePushSubscription,
  upsertPushSubscription,
} from "@/lib/push/docker-push-store";
import {
  logBlockedRequest,
  recordRequestTrace,
} from "@/lib/security/access-logger";

export async function POST(request: Request) {
  const session = getVerifiedSessionFromRequest(request);
  if (!session) {
    await logBlockedRequest(request, 401, "Unauthenticated push subscribe");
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
    const body = (await request.json()) as {
      endpoint?: string;
      keys?: { p256dh?: string; auth?: string };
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

    if (isD1Configured()) {
      await d1Query(
        "INSERT OR REPLACE INTO push_subscriptions (endpoint, p256dh, auth, user_id, user_email, platform, updated_at) VALUES (?, ?, ?, ?, ?, ?, ?)",
        [
          endpoint,
          p256dh,
          auth,
          session.uid,
          session.email,
          String(body.platform || "web"),
          new Date().toISOString(),
        ]
      );
      return NextResponse.json({ ok: true });
    }

    upsertPushSubscription({
      endpoint,
      p256dh,
      auth,
      userId: session.uid,
      userEmail: session.email,
      platform: String(body.platform || "web"),
      updatedAt: new Date().toISOString(),
    });
    return NextResponse.json({ ok: true });
  } catch {
    return NextResponse.json(
      { error: "Invalid subscription payload" },
      { status: 400 }
    );
  }
}

export async function DELETE(request: Request) {
  const session = getVerifiedSessionFromRequest(request);
  if (!session) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }
  try {
    const body = (await request.json()) as { endpoint?: string };
    const endpoint = String(body.endpoint || "").trim();
    if (endpoint) {
      if (isD1Configured()) {
        await d1Query(
          "DELETE FROM push_subscriptions WHERE endpoint = ? AND (user_id = ? OR LOWER(user_email) = ?)",
          [endpoint, session.uid, session.email]
        );
      } else {
        removePushSubscription(endpoint);
      }
    }
    return NextResponse.json({ ok: true });
  } catch {
    return NextResponse.json({ ok: true });
  }
}
