"use client";

import React, { useRef, useState } from "react";
import { ImagePlus, Loader2, X } from "lucide-react";
import {
  compressCoverImage,
  MAX_COVER_IMAGE_BYTES,
} from "@/lib/utils/image-compress";

interface CoverImagePickerProps {
  value: string;
  onChange: (nextUrl: string) => void;
  disabled?: boolean;
}

export default function CoverImagePicker({
  value,
  onChange,
  disabled = false,
}: CoverImagePickerProps) {
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const [uploading, setUploading] = useState(false);
  const [sizeInfo, setSizeInfo] = useState("");
  const [error, setError] = useState("");

  const handleFileSelected = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = "";
    if (!file) return;

    setError("");
    setSizeInfo("");
    setUploading(true);
    try {
      const compressed = await compressCoverImage(file, MAX_COVER_IMAGE_BYTES);
      const res = await fetch("/api/media", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          filename: compressed.filename,
          mimeType: compressed.mimeType,
          dataBase64: compressed.dataBase64,
        }),
      });
      const data = (await res.json()) as {
        ok?: boolean;
        url?: string;
        error?: string;
      };
      if (!res.ok || !data.url) {
        throw new Error(data.error || "อัปโหลดรูปไม่สำเร็จ");
      }

      onChange(data.url);
      const origKb = Math.round(compressed.originalBytes / 1024);
      const nextKb = Math.max(1, Math.round(compressed.compressedBytes / 1024));
      setSizeInfo(`${origKb} KB → ${nextKb} KB`);
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "ไม่สามารถอัปโหลดรูปภาพได้"
      );
    } finally {
      setUploading(false);
    }
  };

  return (
    <div className="space-y-2">
      <input
        ref={fileInputRef}
        type="file"
        accept="image/*"
        className="hidden"
        disabled={disabled || uploading}
        onChange={handleFileSelected}
      />

      <div className="flex items-center gap-2.5">
        <div className="w-12 h-12 rounded-xl border-2 border-[#FFD6E8] bg-[#FFF9F0] overflow-hidden shrink-0 flex items-center justify-center">
          {value ? (
            // eslint-disable-next-line @next/next/no-img-element
            <img
              src={value}
              alt="Cover preview"
              className="w-full h-full object-cover"
            />
          ) : (
            <span className="text-lg">🖼️</span>
          )}
        </div>

        <div className="flex-1 min-w-0 space-y-1.5">
          <div className="flex flex-wrap items-center gap-1.5">
            <button
              type="button"
              disabled={disabled || uploading}
              onClick={() => fileInputRef.current?.click()}
              className="cartoon-btn px-3 py-1.5 rounded-xl bg-[#EDE2FF] text-[#5B328A] border-2 border-[#B185DB] text-xs font-bold flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
            >
              {uploading ? (
                <Loader2 className="w-3.5 h-3.5 animate-spin" />
              ) : (
                <ImagePlus className="w-3.5 h-3.5" />
              )}
              <span>{uploading ? "กำลังย่อรูป..." : "อัพโหลดรูปปก"}</span>
            </button>

            {value && !disabled && (
              <button
                type="button"
                data-ui-sound="cancel"
                onClick={() => {
                  onChange("");
                  setSizeInfo("");
                  setError("");
                }}
                className="p-1.5 rounded-xl bg-[#FFE3EC] text-[#9D2B54] cursor-pointer"
                title="ลบรูปปก"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            )}

            {sizeInfo && (
              <span className="px-2 py-0.5 rounded-full bg-[#D8F8E8] text-[#166534] text-[10px] font-bold">
                {sizeInfo}
              </span>
            )}
          </div>

          <input
            type="text"
            disabled={disabled}
            value={value}
            onChange={(e) => {
              onChange(e.target.value);
              setSizeInfo("");
            }}
            placeholder="หรือวางลิงก์รูป / GIF (https://...)"
            className="w-full px-3 py-1.5 rounded-xl border-2 border-[#F0D9E8] bg-white text-xs"
          />
        </div>
      </div>

      {error && <p className="text-[11px] font-bold text-[#D6336C]">{error}</p>}
    </div>
  );
}
