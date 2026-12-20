import { NextResponse } from "next/server";
import { getVerifiedSessionFromRequest } from "@/lib/auth/session";
import { logBlockedRequest } from "@/lib/security/access-logger";

export async function POST(request: Request) {
  const session = getVerifiedSessionFromRequest(request);
  if (!session) {
    await logBlockedRequest(request, 401, "Unauthenticated verify-slip");
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const apiKey = process.env.SLIPOK_API_KEY?.trim() || "";
  const branchId = process.env.SLIPOK_BRANCH_ID?.trim() || "";
  if (!apiKey || !branchId) {
    return NextResponse.json({ ok: true, configured: false });
  }

  try {
    const body = (await request.json().catch(() => ({}))) as {
      qrPayload?: string;
      expectedAmount?: number;
    };
    const qrPayload = String(body.qrPayload || "").trim();
    if (!qrPayload) {
      return NextResponse.json(
        { ok: false, error: "Missing qrPayload" },
        { status: 400 }
      );
    }

    const res = await fetch(
      `https://api.slipok.com/api/line/apikey/${encodeURIComponent(branchId)}`,
      {
        method: "POST",
        headers: {
          "x-authorization": apiKey,
          "Content-Type": "application/json",
        },
        signal: AbortSignal.timeout(7000),
        body: JSON.stringify({
          data: qrPayload,
          amount:
            typeof body.expectedAmount === "number" && body.expectedAmount > 0
              ? body.expectedAmount
              : undefined,
          log: true,
        }),
      }
    );

    const json = (await res.json().catch(() => null)) as {
      success?: boolean;
      code?: number;
      message?: string;
      data?: {
        transRef?: string;
        sendingBank?: string;
        amount?: number;
        transDate?: string;
        transTime?: string;
        sender?: {
          displayName?: string;
          name?: string;
          account?: { value?: string };
        };
        receiver?: {
          displayName?: string;
          name?: string;
        };
      };
    } | null;

    if (res.ok && json?.success && json.data) {
      const d = json.data;
      return NextResponse.json({
        ok: true,
        configured: true,
        verified: true,
        data: {
          transRef: d.transRef,
          sendingBankCode: d.sendingBank,
          senderName: d.sender?.displayName || d.sender?.name,
          receiverName: d.receiver?.displayName || d.receiver?.name,
          senderAccount: d.sender?.account?.value,
          detectedAmount: typeof d.amount === "number" ? d.amount : undefined,
          transferTimeText: [d.transDate, d.transTime]
            .filter(Boolean)
            .join(" "),
        },
      });
    }

    const code = Number(json?.code || 0);
    if (code === 1014 && json?.data) {
      const d = json.data;
      const expected =
        typeof body.expectedAmount === "number" ? body.expectedAmount : 0;
      const amountMatches =
        expected <= 0 ||
        (typeof d.amount === "number" && Math.abs(d.amount - expected) <= 1);
      if (amountMatches) {
        return NextResponse.json({
          ok: true,
          configured: true,
          verified: true,
          data: {
            transRef: d.transRef,
            sendingBankCode: d.sendingBank,
            senderName: d.sender?.displayName || d.sender?.name,
            receiverName: d.receiver?.displayName || d.receiver?.name,
            senderAccount: d.sender?.account?.value,
            detectedAmount: typeof d.amount === "number" ? d.amount : undefined,
            transferTimeText: [d.transDate, d.transTime]
              .filter(Boolean)
              .join(" "),
          },
        });
      }
    }

    // Validation errors from SlipOK (1012 duplicate, 1013 amount mismatch, 1014 receiver/amount mismatch)
    if (code === 1012 || code === 1013 || code === 1014) {
      return NextResponse.json({
        ok: true,
        configured: true,
        verified: false,
        code,
        message: json?.message || "สลิปไม่ผ่านเงื่อนไขการตรวจสอบ",
      });
    }

    // Quota exceeded / rate limit / server error -> let client fall back to local Mini-QR + OCR
    return NextResponse.json({
      ok: true,
      configured: true,
      verified: false,
      fallback: true,
      code,
      message: json?.message || "SlipOK ไม่พร้อมใช้งานชั่วคราว",
    });
  } catch {
    return NextResponse.json({
      ok: true,
      configured: true,
      verified: false,
      fallback: true,
      message: "ไม่สามารถเชื่อมต่อ SlipOK ได้ชั่วคราว",
    });
  }
}
