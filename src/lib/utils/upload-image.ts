export interface UploadImageResult {
  url: string | null;
  error?: string;
  driveNotConnected?: boolean;
}

interface GoogleCodeClient {
  requestCode: () => void;
}

async function compressImageToJpegBlob(file: File): Promise<Blob> {
  const objectUrl = URL.createObjectURL(file);
  try {
    const img = await new Promise<HTMLImageElement>((resolve, reject) => {
      const el = new Image();
      el.onload = () => resolve(el);
      el.onerror = reject;
      el.src = objectUrl;
    });

    const maxDim = 1200;
    const scale = Math.min(1, maxDim / Math.max(img.width, img.height));
    const canvas = document.createElement("canvas");
    canvas.width = Math.max(1, Math.round(img.width * scale));
    canvas.height = Math.max(1, Math.round(img.height * scale));
    const ctx = canvas.getContext("2d");
    if (ctx) {
      ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
    }

    const blob = await new Promise<Blob | null>((resolve) =>
      canvas.toBlob((b) => resolve(b), "image/jpeg", 0.85)
    );
    return blob || file;
  } finally {
    URL.revokeObjectURL(objectUrl);
  }
}

/**
 * Compress an image client-side, upload to the user's Google Drive,
 * register in /api/photos (isHidden: true so it doesn't clutter the main album),
 * and return /api/drive-photo/{photoId}?size=w1000.
 */
export async function uploadImageToGoogleDrive(params: {
  file: File;
  tripId: string;
  tripTitle: string;
  placeId?: string | null;
  uploaderName?: string;
  uploaderAvatarUrl?: string;
  prefix?: string;
  caption?: string;
}): Promise<UploadImageResult> {
  try {
    const blob = await compressImageToJpegBlob(params.file);
    const fileName = `${params.prefix || "extra"}_${Date.now()}.jpg`;

    const tokenRes = await fetch("/api/drive/upload-token", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        tripId: params.tripId,
        tripTitle: params.tripTitle,
      }),
    });
    const tokenData = (await tokenRes.json().catch(() => null)) as {
      accessToken?: string;
      folderId?: string;
      error?: string;
    } | null;

    if (!tokenRes.ok || !tokenData?.accessToken || !tokenData?.folderId) {
      if (tokenData?.error === "DRIVE_NOT_CONNECTED" || tokenRes.status === 401) {
        return {
          url: null,
          driveNotConnected: true,
          error: "กรุณาเชื่อมต่อ Google Drive ก่อนอัปโหลดรูป",
        };
      }
      return {
        url: null,
        error: tokenData?.error || "ไม่สามารถเตรียมโฟลเดอร์ Google Drive ได้",
      };
    }

    const initRes = await fetch(
      "https://www.googleapis.com/upload/drive/v3/files?uploadType=resumable&fields=id",
      {
        method: "POST",
        headers: {
          Authorization: `Bearer ${tokenData.accessToken}`,
          "Content-Type": "application/json; charset=UTF-8",
          "X-Upload-Content-Type": "image/jpeg",
          "X-Upload-Content-Length": String(blob.size),
        },
        body: JSON.stringify({
          name: fileName,
          parents: [tokenData.folderId],
        }),
      }
    );

    if (!initRes.ok) {
      return {
        url: null,
        error: `Google Drive init ไม่สำเร็จ (${initRes.status})`,
      };
    }

    const uploadUrl = initRes.headers.get("Location");
    if (!uploadUrl) {
      return { url: null, error: "ไม่พบ Location URL สำหรับอัปโหลด Drive" };
    }

    const putRes = await fetch(uploadUrl, {
      method: "PUT",
      headers: { "Content-Type": "image/jpeg" },
      body: blob,
    });
    const putData = (await putRes.json().catch(() => null)) as {
      id?: string;
    } | null;
    if (!putRes.ok || !putData?.id) {
      return {
        url: null,
        error: `อัปโหลดไป Google Drive ไม่สำเร็จ (${putRes.status})`,
      };
    }

    const metaRes = await fetch("/api/photos", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        tripId: params.tripId,
        items: [
          {
            tripId: params.tripId,
            placeId: params.placeId || null,
            uploaderName: params.uploaderName || "",
            uploaderAvatarUrl: params.uploaderAvatarUrl || "",
            driveFileId: putData.id,
            driveFolderId: tokenData.folderId,
            fileName,
            mimeType: "image/jpeg",
            sizeBytes: blob.size,
            matchSource: params.placeId ? "manual" : "unassigned",
            isHidden: true,
            caption: params.caption || "",
          },
        ],
      }),
    });
    const metaData = (await metaRes.json().catch(() => null)) as {
      photos?: Array<{ id?: string }>;
      photo?: { id?: string };
      error?: string;
    } | null;

    const photoId = metaData?.photos?.[0]?.id || metaData?.photo?.id;
    if (!metaRes.ok || !photoId) {
      return {
        url: null,
        error: metaData?.error || "บันทึกรายการรูปภาพไม่สำเร็จ",
      };
    }

    return {
      url: `/api/drive-photo/${encodeURIComponent(photoId)}?size=w1000`,
    };
  } catch {
    return {
      url: null,
      error: "ไม่สามารถประมวลผลหรืออัปโหลดรูปได้",
    };
  }
}

export function connectGoogleDrivePopup(params: {
  googleClientId: string;
  userId: string;
  userEmail: string;
}): Promise<{ ok: boolean; error?: string }> {
  return new Promise((resolve) => {
    const g = (
      window as unknown as {
        google?: {
          accounts?: {
            oauth2?: {
              initCodeClient: (cfg: {
                client_id: string;
                scope: string;
                ux_mode: "popup";
                callback: (resp: { code?: string; error?: string }) => void;
              }) => GoogleCodeClient;
            };
          };
        };
      }
    ).google;

    if (!g?.accounts?.oauth2?.initCodeClient) {
      resolve({
        ok: false,
        error: "กำลังโหลด Google OAuth SDK กรุณารอสักครู่แล้วกดอีกครั้ง",
      });
      return;
    }
    if (!params.googleClientId) {
      resolve({ ok: false, error: "ยังไม่ได้ตั้งค่า Google Client ID" });
      return;
    }

    try {
      const client = g.accounts.oauth2.initCodeClient({
        client_id: params.googleClientId,
        scope: "https://www.googleapis.com/auth/drive.file",
        ux_mode: "popup",
        callback: async (resp) => {
          try {
            if (resp.error || !resp.code) {
              resolve({ ok: false, error: "ไม่ได้รับอนุญาตเชื่อมต่อ Google Drive" });
              return;
            }
            const res = await fetch("/api/drive/connect", {
              method: "POST",
              headers: { "Content-Type": "application/json" },
              body: JSON.stringify({
                code: resp.code,
                userId: params.userId,
                userEmail: params.userEmail,
              }),
            });
            const data = (await res.json().catch(() => null)) as {
              connected?: boolean;
              error?: string;
            } | null;
            if (!res.ok || !data?.connected) {
              resolve({
                ok: false,
                error: data?.error || "ไม่สามารถเชื่อมต่อ Google Drive ได้",
              });
              return;
            }
            resolve({ ok: true });
          } catch {
            resolve({ ok: false, error: "เกิดข้อผิดพลาดขณะเชื่อมต่อ Google Drive" });
          }
        },
      });
      client.requestCode();
    } catch {
      resolve({ ok: false, error: "ไม่สามารถเปิดหน้าต่างเชื่อมต่อ Google Drive ได้" });
    }
  });
}
