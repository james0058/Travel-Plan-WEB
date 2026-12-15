import { NextResponse } from "next/server";
import {
  SESSION_COOKIE_NAME,
  SESSION_MAX_AGE_SEC,
  getVerifiedSessionFromRequest,
  signSessionToken,
} from "@/lib/auth/session";
import {
  logBlockedRequest,
  recordRequestTrace,
} from "@/lib/security/access-logger";
import type { UserProfile } from "@/types/trip";

function isHttpsRequest(request: Request): boolean {
  const xfProto = request.headers
    .get("x-forwarded-proto")
    ?.split(",")[0]
    ?.trim()
    .toLowerCase();
  if (xfProto === "https") return true;
  try {
    return new URL(request.url).protocol === "https:";
  } catch {
    return false;
  }
}

export async function GET(request: Request) {
  const session = getVerifiedSessionFromRequest(request);
  return NextResponse.json({
    authenticated: Boolean(session),
    user: session
      ? { id: session.uid, email: session.email, displayName: session.name }
      : null,
  });
}

export async function POST(request: Request) {
  try {
    const body = (await request.json().catch(() => ({}))) as {
      accessToken?: string;
    };
    const accessToken = String(body.accessToken || "").trim();
    if (!accessToken) {
      return NextResponse.json(
        { error: "Missing Google access token" },
        { status: 400 }
      );
    }

    const gRes = await fetch("https://www.googleapis.com/oauth2/v3/userinfo", {
      headers: { Authorization: `Bearer ${accessToken}` },
    });
    if (!gRes.ok) {
      await logBlockedRequest(request, 401, "Invalid Google OAuth token");
      return NextResponse.json(
        { error: "ไม่สามารถตรวจสอบตัวตนกับ Google ได้" },
        { status: 401 }
      );
    }

    const profile = (await gRes.json()) as {
      sub?: string;
      email?: string;
      name?: string;
      picture?: string;
    };
    const email = String(profile.email || "").trim().toLowerCase();
    const sub = String(profile.sub || "").trim();
    if (!email || !sub) {
      return NextResponse.json(
        { error: "ข้อมูลบัญชี Google ไม่สมบูรณ์" },
        { status: 401 }
      );
    }

    const userProfile: UserProfile = {
      id: `google_${sub}`,
      email,
      displayName: String(profile.name || email.split("@")[0] || "Traveler"),
      avatarUrl:
        String(profile.picture || "") ||
        `https://api.dicebear.com/9.x/adventurer/svg?seed=${encodeURIComponent(email)}`,
    };

    const sessionPayload = {
      uid: userProfile.id,
      email: userProfile.email,
      name: userProfile.displayName,
      exp: Date.now() + SESSION_MAX_AGE_SEC * 1000,
    };
    const token = signSessionToken(sessionPayload);

    await recordRequestTrace({
      request,
      session: sessionPayload,
      action: "login",
      statusCode: 200,
      urlOverride: "/login",
      detail: `เข้าสู่ระบบด้วย Google (${userProfile.email})`,
      writeActivityRow: false,
    });

    const isHttps = isHttpsRequest(request);
    const response = NextResponse.json({ ok: true, user: userProfile });
    response.cookies.set(SESSION_COOKIE_NAME, token, {
      path: "/",
      httpOnly: true,
      sameSite: "lax",
      secure: isHttps,
      maxAge: SESSION_MAX_AGE_SEC,
    });
    response.cookies.set("puffytrip_session", "true", {
      path: "/",
      httpOnly: false,
      sameSite: "lax",
      secure: isHttps,
      maxAge: SESSION_MAX_AGE_SEC,
    });
    return response;
  } catch {
    return NextResponse.json(
      { error: "สร้าง Session ไม่สำเร็จ" },
      { status: 500 }
    );
  }
}

export async function DELETE(request: Request) {
  const isHttps = new URL(request.url).protocol === "https:";
  const response = NextResponse.json({ ok: true });
  response.cookies.set(SESSION_COOKIE_NAME, "", {
    path: "/",
    httpOnly: true,
    sameSite: "lax",
    secure: isHttps,
    maxAge: 0,
  });
  response.cookies.set("puffytrip_session", "", {
    path: "/",
    httpOnly: false,
    sameSite: "lax",
    secure: isHttps,
    maxAge: 0,
  });
  return response;
}
