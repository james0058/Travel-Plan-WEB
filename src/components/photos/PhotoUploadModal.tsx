"use client";

import React, { useMemo, useRef, useState } from "react";
import {
  CheckCircle2,
  CloudUpload,
  HardDrive,
  ImagePlus,
  Loader2,
  MapPin,
  Sparkles,
  Trash2,
  X,
} from "lucide-react";
import {
  extractPhotoExif,
  matchPhotoToPlace,
} from "@/lib/utils/photo-matcher";
import type {
  DriveConnectionStatus,
  PhotoMatchSource,
  Place,
  Trip,
  TripPhoto,
  UserProfile,
} from "@/types/trip";

interface PendingUploadItem {
  localId: string;
  file: File;
  previewUrl: string;
  takenAt: string | null;
  exifLat: number | null;
  exifLng: number | null;
  cameraModel: string;
  width?: number;
  height?: number;
  placeId: string | null;
  matchSource: PhotoMatchSource;
  distanceMeters?: number;
  caption: string;
  progress: number;
  status: "ready" | "uploading" | "done" | "error";
  error?: string;
}

interface GoogleCodeClient {
  requestCode: () => void;
}

interface PhotoUploadModalProps {
  trip: Trip;
  places: Place[];
  currentUser: UserProfile;
  googleClientId: string;
  driveStatus: DriveConnectionStatus;
  onDriveConnected: (next: DriveConnectionStatus) => void;
  onUploaded: (created: TripPhoto[]) => void;
  onClose: () => void;
}

function uploadFileToDriveResumable(params: {
  file: File;
  accessToken: string;
  folderId: string;
  onProgress: (pct: number) => void;
}): Promise<{ id: string }> {
  return new Promise(async (resolve, reject) => {
    try {
      const initRes = await fetch(
        "https://www.googleapis.com/upload/drive/v3/files?uploadType=resumable&fields=id",
        {
          method: "POST",
          headers: {
            Authorization: `Bearer ${params.accessToken}`,
            "Content-Type": "application/json; charset=UTF-8",
            "X-Upload-Content-Type":
              params.file.type || "application/octet-stream",
            "X-Upload-Content-Length": String(params.file.size),
          },
          body: JSON.stringify({
            name: params.file.name,
            parents: [params.folderId],
          }),
        }
      );

      if (!initRes.ok) {
        const errText = await initRes.text().catch(() => "");
        reject(new Error(`Google Drive init failed (${initRes.status}): ${errText}`));
        return;
      }

      const uploadUrl = initRes.headers.get("Location");
      if (!uploadUrl) {
        reject(new Error("Missing resumable upload Location header"));
        return;
      }

      const xhr = new XMLHttpRequest();
      xhr.open("PUT", uploadUrl, true);
      xhr.setRequestHeader(
        "Content-Type",
        params.file.type || "application/octet-stream"
      );
      xhr.upload.onprogress = (ev) => {
        if (ev.lengthComputable && ev.total > 0) {
          params.onProgress(Math.round((ev.loaded / ev.total) * 100));
        }
      };
      xhr.onload = () => {
        if (xhr.status >= 200 && xhr.status < 300) {
          try {
            const parsed = JSON.parse(xhr.responseText) as { id?: string };
            if (parsed.id) {
              params.onProgress(100);
              resolve({ id: parsed.id });
              return;
            }
          } catch {
            // Fall through
          }
          reject(new Error("Missing Drive file ID in response"));
        } else {
          reject(new Error(`Upload failed (${xhr.status})`));
        }
      };
      xhr.onerror = () => reject(new Error("Network error during Drive upload"));
      xhr.send(params.file);
    } catch (err) {
      reject(err instanceof Error ? err : new Error("Upload error"));
    }
  });
}

export default function PhotoUploadModal({
  trip,
  places,
  currentUser,
  googleClientId,
  driveStatus,
  onDriveConnected,
  onUploaded,
  onClose,
}: PhotoUploadModalProps) {
  const inputRef = useRef<HTMLInputElement | null>(null);
  const [items, setItems] = useState<PendingUploadItem[]>([]);
  const [parsing, setParsing] = useState(false);
  const [connectingDrive, setConnectingDrive] = useState(false);
  const [uploadingAll, setUploadingAll] = useState(false);
  const [errorMsg, setErrorMsg] = useState("");

  const placeMap = useMemo(
    () => new Map(places.map((p) => [p.id, p])),
    [places]
  );

  const [confirmingCancel, setConfirmingCancel] = useState(false);
  const isDirty = items.some(
    (i) => i.status === "ready" || i.status === "uploading"
  );

  const handleConnectDrive = () => {
    setErrorMsg("");
    const g = (
      window as unknown as {
        google?: {
          accounts?: {
            oauth2?: {
              initCodeClient: (cfg: {
                client_id: string;
                scope: string;
                ux_mode: "popup";
                select_account?: boolean;
                callback: (resp: { code?: string; error?: string }) => void;
              }) => GoogleCodeClient;
            };
          };
        };
      }
    ).google;

    if (!g?.accounts?.oauth2?.initCodeClient) {
      setErrorMsg("กำลังโหลด Google OAuth SDK กรุณารอสักครู่แล้วกดอีกครั้ง");
      return;
    }
    if (!googleClientId) {
      setErrorMsg("ยังไม่ได้ตั้งค่า Google Client ID");
      return;
    }

    setConnectingDrive(true);
    try {
      const client = g.accounts.oauth2.initCodeClient({
        client_id: googleClientId,
        scope: "https://www.googleapis.com/auth/drive.file",
        ux_mode: "popup",
        callback: async (resp) => {
          try {
            if (resp.error || !resp.code) {
              setErrorMsg("ไม่ได้รับอนุญาตเชื่อมต่อ Google Drive");
              return;
            }
            const res = await fetch("/api/drive/connect", {
              method: "POST",
              headers: { "Content-Type": "application/json" },
              body: JSON.stringify({
                code: resp.code,
                userId: currentUser.id,
                userEmail: currentUser.email,
              }),
            });
            const data = (await res.json()) as {
              ok?: boolean;
              connected?: boolean;
              googleEmail?: string;
              rootFolderId?: string;
              error?: string;
            };
            if (!res.ok || !data.connected) {
              setErrorMsg(data.error || "ไม่สามารถเชื่อมต่อ Google Drive ได้");
              return;
            }
            onDriveConnected({
              ...driveStatus,
              connected: true,
              googleEmail: data.googleEmail,
              rootFolderId: data.rootFolderId,
            });
          } catch {
            setErrorMsg("เกิดข้อผิดพลาดขณะเชื่อมต่อ Google Drive");
          } finally {
            setConnectingDrive(false);
          }
        },
      });
      client.requestCode();
    } catch {
      setConnectingDrive(false);
      setErrorMsg("ไม่สามารถเปิดหน้าต่างเชื่อมต่อ Google Drive ได้");
    }
  };

  const handleSelectFiles = async (fileList: FileList | null) => {
    if (!fileList || fileList.length === 0) return;
    setParsing(true);
    setErrorMsg("");
    try {
      const files = Array.from(fileList).slice(0, 50);
      const nextItems: PendingUploadItem[] = [];
      for (const file of files) {
        const exif = await extractPhotoExif(file);
        const match = matchPhotoToPlace({
          takenAt: exif.takenAt,
          exifLat: exif.exifLat,
          exifLng: exif.exifLng,
          trip,
          places,
        });
        nextItems.push({
          localId: `${Date.now()}_${Math.random().toString(36).slice(2, 8)}`,
          file,
          previewUrl: URL.createObjectURL(file),
          takenAt: exif.takenAt,
          exifLat: exif.exifLat,
          exifLng: exif.exifLng,
          cameraModel: exif.cameraModel,
          width: exif.width,
          height: exif.height,
          placeId: match.placeId,
          matchSource: match.matchSource,
          distanceMeters: match.distanceMeters,
          caption: "",
          progress: 0,
          status: "ready",
        });
      }
      setItems((prev) => [...prev, ...nextItems]);
    } finally {
      setParsing(false);
    }
  };

  const removeItem = (localId: string) => {
    setItems((prev) => {
      const target = prev.find((i) => i.localId === localId);
      if (target) URL.revokeObjectURL(target.previewUrl);
      return prev.filter((i) => i.localId !== localId);
    });
  };

  const handleStartUpload = async () => {
    const queue = items.filter((i) => i.status === "ready" || i.status === "error");
    if (queue.length === 0) return;

    setUploadingAll(true);
    setErrorMsg("");
    try {
      const tokenRes = await fetch("/api/drive/upload-token", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          userId: currentUser.id,
          tripId: trip.id,
          tripTitle: trip.title,
        }),
      });
      const tokenData = (await tokenRes.json()) as {
        accessToken?: string;
        folderId?: string;
        error?: string;
      };
      if (!tokenRes.ok || !tokenData.accessToken || !tokenData.folderId) {
        if (tokenData.error === "DRIVE_NOT_CONNECTED") {
          onDriveConnected({ ...driveStatus, connected: false });
        }
        setErrorMsg(
          tokenData.error || "ไม่สามารถเตรียมโฟลเดอร์ Google Drive ได้"
        );
        return;
      }

      const uploadedMetadata: Array<Partial<TripPhoto>> = [];

      for (const item of queue) {
        setItems((prev) =>
          prev.map((x) =>
            x.localId === item.localId
              ? { ...x, status: "uploading", progress: 5, error: undefined }
              : x
          )
        );
        try {
          const uploaded = await uploadFileToDriveResumable({
            file: item.file,
            accessToken: tokenData.accessToken,
            folderId: tokenData.folderId,
            onProgress: (pct) => {
              setItems((prev) =>
                prev.map((x) =>
                  x.localId === item.localId ? { ...x, progress: pct } : x
                )
              );
            },
          });

          setItems((prev) =>
            prev.map((x) =>
              x.localId === item.localId
                ? { ...x, status: "done", progress: 100 }
                : x
            )
          );

          uploadedMetadata.push({
            tripId: trip.id,
            placeId: item.placeId,
            uploaderName: currentUser.displayName,
            uploaderAvatarUrl: currentUser.avatarUrl,
            driveFileId: uploaded.id,
            driveFolderId: tokenData.folderId,
            fileName: item.file.name,
            mimeType: item.file.type || "image/jpeg",
            sizeBytes: item.file.size,
            width: item.width,
            height: item.height,
            takenAt: item.takenAt,
            exifLat: item.exifLat,
            exifLng: item.exifLng,
            cameraModel: item.cameraModel,
            matchSource: item.matchSource,
            caption: item.caption.trim(),
          });
        } catch (err) {
          setItems((prev) =>
            prev.map((x) =>
              x.localId === item.localId
                ? {
                    ...x,
                    status: "error",
                    error:
                      err instanceof Error ? err.message : "อัปโหลดไม่สำเร็จ",
                  }
                : x
            )
          );
        }
      }

      if (uploadedMetadata.length > 0) {
        const saveRes = await fetch("/api/photos", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            tripId: trip.id,
            userId: currentUser.id,
            items: uploadedMetadata,
          }),
        });
        const saveData = (await saveRes.json()) as {
          ok?: boolean;
          photos?: TripPhoto[];
          error?: string;
        };
        if (saveRes.ok && Array.isArray(saveData.photos)) {
          onUploaded(saveData.photos);
          if (uploadedMetadata.length === queue.length) {
            onClose();
          }
        } else {
          setErrorMsg(saveData.error || "บันทึกข้อมูลรูปภาพลงทริปไม่สำเร็จ");
        }
      }
    } finally {
      setUploadingAll(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 bg-[#4A3B52]/40 flex items-center justify-center p-3 sm:p-4 overscroll-contain">
      <div className="cartoon-card w-full max-w-2xl bg-white max-h-[92vh] flex flex-col overflow-hidden animate-pop-in">
        <div className="flex-1 overflow-y-auto overscroll-contain p-5 sm:p-6 space-y-4">
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <span className="text-2xl">📸</span>
              <div>
                <h2 className="text-lg font-extrabold text-[#4A3B52]">
                  อัปโหลดรูปทริปเข้า Google Drive
                </h2>
                <p className="text-[11px] text-[#7D6B88]">
                  Zero Storage: รูปเต็ม 100% เก็บใน Drive ของคุณ • อ่าน EXIF จัดเข้าสถานที่อัตโนมัติ
                </p>
              </div>
            </div>

            {!driveStatus.connected && (
              <button
                type="button"
                data-ui-sound="cancel"
                aria-label="ปิดหน้าต่าง"
                onClick={onClose}
                className="cartoon-btn w-8 h-8 rounded-full bg-[#FFE3EC] hover:bg-[#FFD6E8] border-2 border-[#FFB5CC] shadow-[0_2px_0_#FF8FAB] text-[#9D2B54] flex items-center justify-center cursor-pointer shrink-0"
              >
                <X className="w-4 h-4" />
              </button>
            )}
          </div>

        {errorMsg && (
          <div className="p-3 rounded-2xl bg-[#FFE3EC] border-2 border-[#FF8FAB] text-xs font-bold text-[#9D2B54]">
            {errorMsg}
          </div>
        )}

        {!driveStatus.connected ? (
          <div className="p-5 rounded-3xl bg-gradient-to-br from-[#EEF7FF] via-[#FFF9F0] to-[#FFF0F6] border-2 border-[#BCE0FD] text-center space-y-3">
            <div className="w-14 h-14 mx-auto rounded-2xl bg-white border-2 border-[#7CC6FE] flex items-center justify-center text-[#0284C7]">
              <HardDrive className="w-7 h-7" />
            </div>
            <div className="space-y-1">
              <p className="text-sm font-extrabold text-[#4A3B52]">
                เชื่อมต่อ Google Drive ส่วนตัวก่อนอัปโหลด
              </p>
              <p className="text-xs text-[#6E5A78] max-w-md mx-auto">
                ระบบจะสร้างโฟลเดอร์ <strong>PuffyTrip / {trip.title}</strong> ใน Google Drive ของคุณ เพื่อเก็บไฟล์ต้นฉบับ 100% โดยไม่กินพื้นที่เว็บและแชร์ให้เฉพาะเพื่อนในทริปดูผ่าน Proxy อย่างปลอดภัย
              </p>
            </div>

            {!driveStatus.hasClientSecret ? (
              <div className="p-3 rounded-2xl bg-[#FFF3B0] border border-[#FBBF24] text-xs font-bold text-[#7A4E00]">
                ⚠️ ผู้ดูแลระบบยังไม่ได้ตั้งค่า GOOGLE_CLIENT_SECRET และเปิด Google Drive API ใน Google Cloud Console
              </div>
            ) : (
              <button
                type="button"
                data-ui-sound="add"
                disabled={connectingDrive}
                onClick={handleConnectDrive}
                className="cartoon-btn px-5 py-2.5 rounded-full bg-[#7CC6FE] text-white border-2 border-[#38BDF8] shadow-[0_3px_0_#0284C7] text-xs sm:text-sm font-extrabold inline-flex items-center gap-2 cursor-pointer disabled:opacity-60"
              >
                {connectingDrive ? (
                  <Loader2 className="w-4 h-4 animate-spin" />
                ) : (
                  <CloudUpload className="w-4 h-4" />
                )}
                อนุญาตเชื่อมต่อ Google Drive
              </button>
            )}
          </div>
        ) : (
          <>
            <div
              onClick={() => inputRef.current?.click()}
              className="p-5 rounded-3xl border-2 border-dashed border-[#FF8FAB] bg-[#FFF8FB] hover:bg-[#FFF0F6] transition text-center space-y-2 cursor-pointer"
            >
              <input
                ref={inputRef}
                type="file"
                multiple
                accept="image/*,.heic,.heif,.raw,.dng,.cr2,.nef,.arw"
                className="hidden"
                onChange={(e) => void handleSelectFiles(e.target.files)}
              />
              <div className="w-12 h-12 mx-auto rounded-2xl bg-[#FFE3EC] text-[#D6336C] flex items-center justify-center">
                {parsing ? (
                  <Loader2 className="w-6 h-6 animate-spin" />
                ) : (
                  <ImagePlus className="w-6 h-6" />
                )}
              </div>
              <p className="text-sm font-extrabold text-[#4A3B52]">
                {parsing
                  ? "กำลังอ่าน EXIF เวลา & พิกัด GPS จากรูป..."
                  : "แตะเพื่อเลือกรูปหลายรูป (รองรับ JPEG, PNG, HEIC, RAW)"}
              </p>
              <p className="text-[11px] text-[#7D6B88]">
                เชื่อมต่อ Drive: {driveStatus.googleEmail || currentUser.email} • เลือกได้สูงสุดครั้งละ 50 รูป
              </p>
            </div>

            {items.length > 0 && (
              <div className="space-y-2.5 max-h-[320px] overflow-y-auto pr-1">
                {items.map((item) => {
                  const matchedPlace = item.placeId
                    ? placeMap.get(item.placeId)
                    : null;
                  return (
                    <div
                      key={item.localId}
                      className="p-2.5 rounded-2xl border-2 border-[#F0D9E8] bg-[#FFFDFB] flex gap-3 items-start"
                    >
                      {/* eslint-disable-next-line @next/next/no-img-element */}
                      <img
                        src={item.previewUrl}
                        alt={item.file.name}
                        className="w-16 h-16 rounded-xl object-cover border border-[#FFD6E8] shrink-0 bg-[#FFF3B0]"
                      />
                      <div className="flex-1 min-w-0 space-y-1.5">
                        <div className="flex items-center justify-between gap-2">
                          <p className="text-xs font-extrabold text-[#4A3B52] truncate">
                            {item.file.name}
                          </p>
                          {item.status !== "uploading" && (
                            <button
                              type="button"
                              data-ui-sound="cancel"
                              onClick={() => removeItem(item.localId)}
                              className="p-1 rounded-lg text-[#9D2B54] hover:bg-[#FFE3EC] cursor-pointer"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          )}
                        </div>

                        <div className="flex flex-wrap items-center gap-1.5 text-[10px] font-bold">
                          <span
                            className={`px-2 py-0.5 rounded-full inline-flex items-center gap-1 ${
                              item.matchSource === "exif_gps"
                                ? "bg-[#DCFCE7] text-[#15803D]"
                                : item.matchSource === "exif_time"
                                  ? "bg-[#D6EEFF] text-[#075985]"
                                  : item.matchSource === "manual"
                                    ? "bg-[#EDE2FF] text-[#5B328A]"
                                    : "bg-[#FFF3B0] text-[#7A4E00]"
                            }`}
                          >
                            {item.matchSource === "exif_gps" ? (
                              <>
                                <MapPin className="w-3 h-3" />
                                GPS ~{item.distanceMeters ?? 0}m
                              </>
                            ) : item.matchSource === "exif_time" ? (
                              <>
                                <Sparkles className="w-3 h-3" />
                                จับคู่เวลาในแพลน
                              </>
                            ) : item.matchSource === "manual" ? (
                              "เลือกสถานที่เอง"
                            ) : (
                              "ไม่มี EXIF / ยังไม่ระบุ"
                            )}
                          </span>

                          {item.takenAt && (
                            <span className="text-[#7D6B88]">
                              {new Date(item.takenAt).toLocaleString("th-TH", {
                                month: "short",
                                day: "numeric",
                                hour: "2-digit",
                                minute: "2-digit",
                              })}
                            </span>
                          )}
                        </div>

                        <div className="flex flex-wrap gap-2 items-center">
                          <select
                            value={item.placeId || ""}
                            disabled={item.status === "uploading"}
                            onChange={(e) => {
                              const pid = e.target.value || null;
                              setItems((prev) =>
                                prev.map((x) =>
                                  x.localId === item.localId
                                    ? {
                                        ...x,
                                        placeId: pid,
                                        matchSource: pid ? "manual" : "unassigned",
                                      }
                                    : x
                                )
                              );
                            }}
                            className="px-2 py-1 rounded-xl border border-[#E5D4FF] bg-white text-[11px] font-bold text-[#4A3B52] max-w-[200px]"
                          >
                            <option value="">📌 ยังไม่ระบุสถานที่</option>
                            {places.map((p) => (
                              <option key={p.id} value={p.id}>
                                {p.dayNumber ? `Day ${p.dayNumber}: ` : ""}
                                {p.name}
                              </option>
                            ))}
                          </select>

                          {matchedPlace && (
                            <span className="text-[10px] text-[#7D6B88] truncate">
                              → {matchedPlace.name}
                            </span>
                          )}
                        </div>

                        {item.status === "uploading" && (
                          <div className="h-2 rounded-full bg-[#F1E8F6] overflow-hidden">
                            <div
                              className="h-full bg-gradient-to-r from-[#FF8FAB] to-[#7CC6FE] transition-all"
                              style={{ width: `${item.progress}%` }}
                            />
                          </div>
                        )}
                        {item.status === "done" && (
                          <p className="text-[11px] font-bold text-[#15803D] inline-flex items-center gap-1">
                            <CheckCircle2 className="w-3.5 h-3.5" />
                            อัปโหลดขึ้น Drive แล้ว
                          </p>
                        )}
                        {item.status === "error" && (
                          <p className="text-[11px] font-bold text-[#D6336C]">
                            {item.error}
                          </p>
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </>
        )}

        </div>

        {driveStatus.connected && (
          <div className="shrink-0 px-5 sm:px-6 py-3.5 bg-[#FFF9FC] border-t-2 border-[#F5D6E6]">
            {confirmingCancel ? (
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="text-xs font-extrabold text-[#9D2B54]">
                  ⚠️ มีรูปที่ยังไม่ได้อัปโหลด ต้องการยกเลิกใช่ไหม?
                </span>
                <div className="flex items-center gap-2 ml-auto">
                  <button
                    type="button"
                    onClick={() => setConfirmingCancel(false)}
                    className="cartoon-btn px-3.5 py-1.5 rounded-xl border-2 border-[#BCE0FD] bg-white text-xs font-bold text-[#075985] cursor-pointer"
                  >
                    ทำต่อ
                  </button>
                  <button
                    type="button"
                    data-ui-sound="cancel"
                    onClick={onClose}
                    className="cartoon-btn px-3.5 py-1.5 rounded-xl border-2 border-[#FF8FAB] bg-[#FFE3EC] text-xs font-extrabold text-[#9D2B54] cursor-pointer"
                  >
                    ยืนยันยกเลิก
                  </button>
                </div>
              </div>
            ) : (
              <div className="flex justify-end gap-2">
                <button
                  type="button"
                  data-ui-sound="cancel"
                  onClick={() => {
                    if (!isDirty) {
                      onClose();
                      return;
                    }
                    setConfirmingCancel(true);
                  }}
                  className="cartoon-btn px-4 py-2 rounded-xl border-2 border-[#E5D4FF] bg-white hover:bg-[#F8EDFF] shadow-[0_3px_0_#D8B4FE] text-xs font-bold text-[#6E5A78] cursor-pointer"
                >
                  ยกเลิก
                </button>
                <button
                  type="button"
                  data-ui-sound="add"
                  disabled={
                    uploadingAll ||
                    items.filter((i) => i.status === "ready" || i.status === "error")
                      .length === 0
                  }
                  onClick={handleStartUpload}
                  className="cartoon-btn px-5 py-2 rounded-xl bg-[#FF8FAB] text-white border-2 border-[#E05780] shadow-[0_3px_0_#E05780] text-xs sm:text-sm font-extrabold inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
                >
                  {uploadingAll ? (
                    <>
                      <Loader2 className="w-4 h-4 animate-spin" />
                      กำลังส่งขึ้น Drive...
                    </>
                  ) : (
                    <>
                      <CloudUpload className="w-4 h-4" />
                      อัปโหลด ({items.filter((i) => i.status !== "done").length})
                    </>
                  )}
                </button>
              </div>
            )}
          </div>
        )}
      </div>
    </div>
  );
}
