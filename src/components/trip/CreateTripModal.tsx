"use client";

import React, { useState } from "react";
import confetti from "canvas-confetti";
import { X } from "lucide-react";
import { CUTE_GIF_PRESETS } from "@/lib/constants/categories";

interface CreateTripModalProps {
  onClose: () => void;
  onCreate: (input: {
    title: string;
    description: string;
    startDate: string;
    endDate: string;
    countries: string[];
    coverGifUrl?: string;
    currency?: string;
  }) => void;
}

export default function CreateTripModal({
  onClose,
  onCreate,
}: CreateTripModalProps) {
  const [title, setTitle] = useState("");
  const [description, setDescription] = useState("");
  const [startDate, setStartDate] = useState("2027-02-10");
  const [endDate, setEndDate] = useState("2027-02-13");
  const [countries, setCountries] = useState<string[]>(["TH"]);
  const [coverGifUrl, setCoverGifUrl] = useState(CUTE_GIF_PRESETS[0].url);
  const [currency, setCurrency] = useState("THB");

  const toggleCountry = (code: string) => {
    setCountries((prev) =>
      prev.includes(code)
        ? prev.length > 1
          ? prev.filter((c) => c !== code)
          : prev
        : [...prev, code]
    );
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!title.trim()) return;
    onCreate({
      title: title.trim(),
      description: description.trim(),
      startDate,
      endDate,
      countries,
      coverGifUrl: coverGifUrl.trim() || undefined,
      currency,
    });
    confetti({
      particleCount: 70,
      spread: 65,
      origin: { y: 0.6 },
      colors: ["#FF8FAB", "#7CC6FE", "#FFD166", "#B185DB"],
    });
    onClose();
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-[#4A3B52]/40 backdrop-blur-sm p-4 overflow-y-auto">
      <div className="cartoon-card w-full max-w-lg bg-[#FFFDF9] p-5 sm:p-6 my-auto animate-pop-in">
        <div className="flex items-center justify-between mb-4">
          <div className="flex items-center gap-2">
            <span className="text-2xl animate-bounce-soft">🧳</span>
            <h2 className="text-lg sm:text-xl font-bold text-[#4A3B52]">
              สร้างแพลนเที่ยวใหม่
            </h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-2 rounded-full bg-[#FFE3EC] text-[#9D2B54] cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="space-y-3.5">
          <div>
            <label className="block text-xs font-bold text-[#5C4B66] mb-1">
              ชื่อทริปสุดคิวท์ *
            </label>
            <input
              type="text"
              required
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder="เช่น ตะลุยคาเฟ่เชียงใหม่ หรือ ทัวร์โตเกียว-ฟูจิ 🌸"
              className="w-full px-3.5 py-2 rounded-xl border-2 border-[#F0D9E8] bg-white text-sm focus:outline-none focus:border-[#FF8FAB]"
            />
          </div>

          <div className="grid grid-cols-2 gap-2.5">
            <div>
              <label className="block text-xs font-bold text-[#5C4B66] mb-1">
                วันออกเดินทาง
              </label>
              <input
                type="date"
                required
                value={startDate}
                onChange={(e) => setStartDate(e.target.value)}
                className="w-full px-3 py-2 rounded-xl border-2 border-[#F0D9E8] bg-white text-xs"
              />
            </div>
            <div>
              <label className="block text-xs font-bold text-[#5C4B66] mb-1">
                วันกลับ
              </label>
              <input
                type="date"
                required
                value={endDate}
                min={startDate}
                onChange={(e) => setEndDate(e.target.value)}
                className="w-full px-3 py-2 rounded-xl border-2 border-[#F0D9E8] bg-white text-xs"
              />
            </div>
          </div>

          <div>
            <label className="block text-xs font-bold text-[#5C4B66] mb-1.5">
              ประเทศที่จะไป (แสดงบนแผนที่การ์ตูน)
            </label>
            <div className="flex flex-wrap gap-2">
              {[
                { code: "TH", label: "🇹🇭 ไทย" },
                { code: "JP", label: "🇯🇵 ญี่ปุ่น" },
                { code: "OTHER", label: "🌍 ประเทศอื่นๆ" },
              ].map((c) => {
                const active = countries.includes(c.code);
                return (
                  <button
                    key={c.code}
                    type="button"
                    onClick={() => toggleCountry(c.code)}
                    className={`cartoon-btn px-3 py-1.5 rounded-full text-xs font-bold border-2 cursor-pointer ${
                      active
                        ? "bg-[#7CC6FE] text-white border-[#3B9AE1] shadow-[0_2px_0_#3B9AE1]"
                        : "bg-white text-[#5C4B66] border-[#E8D5E5]"
                    }`}
                  >
                    {c.label}
                  </button>
                );
              })}
            </div>
          </div>

          <div>
            <label className="block text-xs font-bold text-[#5C4B66] mb-1">
              รายละเอียดทริป
            </label>
            <textarea
              rows={2}
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              placeholder="คอนเซปต์ทริป โทนสีแต่งตัว หรือโน้ตสำคัญ..."
              className="w-full px-3.5 py-2 rounded-xl border-2 border-[#F0D9E8] bg-white text-xs focus:outline-none focus:border-[#FF8FAB]"
            />
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
            <div className="sm:col-span-2">
              <label className="block text-xs font-bold text-[#5C4B66] mb-1">
                ลิงก์ GIF ตกแต่งหน้าปกทริป (ไม่บังคับ)
              </label>
              <input
                type="url"
                value={coverGifUrl}
                onChange={(e) => setCoverGifUrl(e.target.value)}
                placeholder="https://media.giphy.com/..."
                className="w-full px-3 py-2 rounded-xl border-2 border-[#F0D9E8] bg-white text-xs"
              />
            </div>
            <div>
              <label className="block text-xs font-bold text-[#5C4B66] mb-1">
                สกุลเงิน
              </label>
              <select
                value={currency}
                onChange={(e) => setCurrency(e.target.value)}
                className="w-full px-3 py-2 rounded-xl border-2 border-[#F0D9E8] bg-white text-xs font-bold"
              >
                <option value="THB">THB (฿)</option>
                <option value="JPY">JPY (¥)</option>
                <option value="USD">USD ($)</option>
              </select>
            </div>
          </div>

          <div className="flex justify-end gap-2 pt-2">
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2 rounded-xl border-2 border-[#E5D4FF] bg-white text-xs font-bold text-[#6E5A78] cursor-pointer"
            >
              ยกเลิก
            </button>
            <button
              type="submit"
              className="cartoon-btn px-5 py-2 rounded-xl bg-[#FF8FAB] text-white font-bold text-sm border-2 border-[#E05780] shadow-[0_3px_0_#E05780] cursor-pointer"
            >
              สร้างทริปเลย! 🎉
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
