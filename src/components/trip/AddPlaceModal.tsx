"use client";

import React, { useEffect, useMemo, useRef, useState } from "react";
import { Check, ImagePlus, Loader2, MapPin, Palette, RefreshCw, Search, Smile, Sparkles, X } from "lucide-react";
import FormModalShell from "@/components/ui/FormModalShell";
import {
  PLACE_CUSTOM_ICONS,
  PlaceIcon,
  resolvePlaceIconId,
} from "@/components/ui/PlaceIcon";
import { CATEGORY_LIST, PLACE_CATEGORIES } from "@/lib/constants/categories";
import {
  PLACE_EXTRA_TOPICS,
  getCanonicalTopicLabel,
  getPlaceExtraEntries,
  isValidHttpUrl,
  looksLikeUrl,
} from "@/lib/constants/place-extra-topics";
import {
  JP_DISTRICTS,
  JP_PREFECTURES,
  TH_DISTRICTS,
  TH_PROVINCES,
} from "@/lib/maps/catalog-helpers";
import {
  cartoonizeAndUploadIcon,
  compressRealPhotoAndUpload,
} from "@/lib/utils/cartoonize-icon";
import { safeDecodeText } from "@/lib/utils/decode-text";
import {
  connectGoogleDrivePopup,
  uploadImageToGoogleDrive,
} from "@/lib/utils/upload-image";
import { buildGoogleMapsPinUrl } from "@/lib/utils/maps-url";
import { formatTripDayDate } from "@/lib/utils/trip-dates";
import type {
  Place,
  PlaceCategory,
  PlaceExtraInfoItem,
  PlaceSearchCandidate,
  ResolvedMapLocation,
  Trip,
  UserProfile,
} from "@/types/trip";

function isLinkOrCoordsInput(raw: string): boolean {
  const s = raw.trim();
  if (!s) return false;
  if (/https?:\/\//i.test(s)) return true;
  return /^-?\d{1,2}\.\d+\s*[,\s]\s*-?\d{1,3}\.\d+$/.test(s);
}

interface AddPlaceModalProps {
  trip: Trip;
  dayCount: number;
  initialPlace?: Place | null;
  currentUser?: UserProfile | null;
  googleClientId?: string;
  onClose: () => void;
  onSave: (data: Omit<Place, "id" | "addedBy" | "voterIds" | "createdAt">) => void;
}

interface PendingMapSuggestion {
  name?: string;
  category?: PlaceCategory;
  photoDataUrl?: string;
  countryCode?: string;
  countryName?: string;
  provinceId?: string;
  provinceName?: string;
  districtId?: string;
  districtName?: string;
  lat: number;
  lng: number;
}

type SuggestionSectionKey = "name" | "category" | "photo" | "location" | "coords";

export default function AddPlaceModal({
  trip,
  dayCount,
  initialPlace,
  currentUser,
  googleClientId = "",
  onClose,
  onSave,
}: AddPlaceModalProps) {
  const [uploadingExtraTopicId, setUploadingExtraTopicId] = useState<string | null>(null);
  const [extraUploadError, setExtraUploadError] = useState("");
  const [needsDriveConnect, setNeedsDriveConnect] = useState(false);
  const [connectingDrive, setConnectingDrive] = useState(false);
  const [mapsInput, setMapsInput] = useState(initialPlace?.mapsUrl || "");
  const [resolving, setResolving] = useState(false);
  const [resolveError, setResolveError] = useState("");
  const [resolveSuccess, setResolveSuccess] = useState("");
  const [searching, setSearching] = useState(false);
  const [searchResults, setSearchResults] = useState<PlaceSearchCandidate[]>([]);
  const [searchEmpty, setSearchEmpty] = useState(false);
  const [searchListOpen, setSearchListOpen] = useState(false);
  const skipNextAutoSearchRef = useRef(Boolean(initialPlace?.mapsUrl));
  const searchAbortRef = useRef<AbortController | null>(null);
  const isEditMode = Boolean(initialPlace);
  const [pendingSuggestion, setPendingSuggestion] =
    useState<PendingMapSuggestion | null>(null);
  const [appliedSuggestionFields, setAppliedSuggestionFields] = useState<
    Partial<Record<SuggestionSectionKey, boolean>>
  >({});

  const [name, setName] = useState(
    initialPlace?.name ? safeDecodeText(initialPlace.name) : ""
  );
  const lastAutoNameRef = useRef<string>("");
  const [category, setCategory] = useState<PlaceCategory>(
    initialPlace?.category || "cafe"
  );
  const [lat, setLat] = useState(initialPlace?.lat?.toString() || "18.7883");
  const [lng, setLng] = useState(initialPlace?.lng?.toString() || "98.9853");
  const [countryCode, setCountryCode] = useState(
    initialPlace?.countryCode || trip.countries[0] || "TH"
  );
  const [provinceId, setProvinceId] = useState(initialPlace?.provinceId || "50");
  const [provinceName, setProvinceName] = useState(
    initialPlace?.provinceName || "เชียงใหม่"
  );
  const [districtId, setDistrictId] = useState(initialPlace?.districtId || "5001");
  const [districtName, setDistrictName] = useState(
    initialPlace?.districtName || "เมืองเชียงใหม่"
  );
  const [dayNumber, setDayNumber] = useState<string>(
    initialPlace?.dayNumber ? String(initialPlace.dayNumber) : "wishlist"
  );
  const [startTime, setStartTime] = useState(initialPlace?.startTime || "10:00");
  const [endTime, setEndTime] = useState(initialPlace?.endTime || "12:00");
  const [description, setDescription] = useState(initialPlace?.description || "");
  const [extraInfoError, setExtraInfoError] = useState("");
  const [extraInfo, setExtraInfo] = useState<PlaceExtraInfoItem[]>(() => {
    if (initialPlace?.extraInfo && initialPlace.extraInfo.length > 0) {
      return initialPlace.extraInfo.map((item, idx) => {
        const entries = getPlaceExtraEntries(item);
        return {
          ...item,
          label: getCanonicalTopicLabel(item.topicKey, item.label),
          entries:
            entries.length > 0
              ? entries
              : [{ id: `en_${Date.now()}_${idx}`, text: "", url: "" }],
        };
      });
    }
    if (initialPlace?.attachmentUrls?.[0]) {
      return [
        {
          id: `ex_${Date.now()}`,
          topicKey: "eticket_link",
          label: "ตั๋วออนไลน์",
          value: "",
          url: initialPlace.attachmentUrls[0],
          entries: [
            {
              id: `en_${Date.now()}`,
              text: "",
              url: initialPlace.attachmentUrls[0],
            },
          ],
        },
      ];
    }
    return [];
  });
  const [iconUrl, setIconUrl] = useState(initialPlace?.iconUrl || "");
  const [customEmoji, setCustomEmoji] = useState(initialPlace?.customEmoji || "");
  const [lastPhotoDataUrl, setLastPhotoDataUrl] = useState("");
  const [iconLoading, setIconLoading] = useState(false);
  const [iconError, setIconError] = useState("");
  const [showEmojiPicker, setShowEmojiPicker] = useState(false);
  const iconFileRef = useRef<HTMLInputElement | null>(null);

  const districtOptions = useMemo(() => {
    if (countryCode === "TH") {
      return TH_DISTRICTS.filter((d) => d.proCode === provinceId).map((d) => ({
        id: d.code,
        label: d.th,
      }));
    }
    if (countryCode === "JP") {
      return JP_DISTRICTS.filter((d) => d.prefCode === provinceId).map((d) => ({
        id: d.code,
        label: d.ja,
      }));
    }
    return [];
  }, [countryCode, provinceId]);

  const applySuggestedPhoto = async (
    photoDataUrl: string,
    labelName: string
  ): Promise<boolean> => {
    setLastPhotoDataUrl(photoDataUrl);
    setIconLoading(true);
    setIconError("");
    try {
      const uploadedPhoto = await compressRealPhotoAndUpload(
        photoDataUrl,
        labelName || "map"
      );
      setIconUrl(uploadedPhoto);
      setCustomEmoji("");
      return true;
    } catch (iconErr) {
      setIconError(
        iconErr instanceof Error ? iconErr.message : "บันทึกรูปไม่สำเร็จ"
      );
      return false;
    } finally {
      setIconLoading(false);
    }
  };

  const applyResolvedLocation = async (
    data: ResolvedMapLocation,
    explicitName?: string,
    suggestedCat?: PlaceCategory
  ) => {
    const chosenName = explicitName || data.suggestedName || "";
    const cleanName = chosenName ? safeDecodeText(chosenName) : undefined;

    if (isEditMode) {
      setPendingSuggestion({
        name: cleanName,
        category: suggestedCat,
        photoDataUrl: data.suggestedPhotoDataUrl,
        countryCode: data.countryCode || "OTHER",
        countryName: data.countryName,
        provinceId: data.provinceId || "",
        provinceName: data.provinceName || "",
        districtId: data.districtId || "",
        districtName: data.districtName || "",
        lat: data.lat,
        lng: data.lng,
      });
      setAppliedSuggestionFields({});
      setResolveSuccess(
        `พบพิกัด ${data.lat.toFixed(4)}, ${data.lng.toFixed(4)} → ${data.provinceName || data.countryName}${data.districtName ? ` (${data.districtName})` : ""}`
      );
      return;
    }

    setLat(String(data.lat));
    setLng(String(data.lng));
    if (cleanName) {
      if (
        explicitName ||
        !name.trim() ||
        name === lastAutoNameRef.current ||
        /%[0-9A-Fa-f]{2}/.test(name)
      ) {
        setName(cleanName);
        lastAutoNameRef.current = cleanName;
      }
    }
    if (suggestedCat) {
      setCategory(suggestedCat);
    }
    setCountryCode(data.countryCode || "OTHER");
    setProvinceId(data.provinceId || "");
    setProvinceName(data.provinceName || "");
    setDistrictId(data.districtId || "");
    setDistrictName(data.districtName || "");
    setResolveSuccess(
      `พบพิกัด ${data.lat.toFixed(4)}, ${data.lng.toFixed(4)} → ${data.provinceName || data.countryName}${data.districtName ? ` (${data.districtName})` : ""}`
    );

    if (data.suggestedPhotoDataUrl) {
      setLastPhotoDataUrl(data.suggestedPhotoDataUrl);
      if (!customEmoji) {
        setIconLoading(true);
        setIconError("");
        try {
          const uploadedPhoto = await compressRealPhotoAndUpload(
            data.suggestedPhotoDataUrl,
            chosenName || name || "map"
          );
          setIconUrl(uploadedPhoto);
        } catch (iconErr) {
          setIconError(
            iconErr instanceof Error ? iconErr.message : "บันทึกรูปไม่สำเร็จ"
          );
        } finally {
          setIconLoading(false);
        }
      }
    }
  };

  const runPlaceNameSearch = async (queryText: string) => {
    const q = queryText.trim();
    if (q.length < 2) {
      setSearchResults([]);
      setSearchEmpty(false);
      setSearchListOpen(false);
      return;
    }
    if (searchAbortRef.current) searchAbortRef.current.abort();
    const ctrl = new AbortController();
    searchAbortRef.current = ctrl;

    setSearching(true);
    setResolveError("");
    setSearchEmpty(false);
    setSearchListOpen(true);

    try {
      const res = await fetch("/api/search-places", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        signal: ctrl.signal,
        body: JSON.stringify({ query: q }),
      });
      const data = (await res.json()) as {
        results?: PlaceSearchCandidate[];
        error?: string;
      };
      if (ctrl.signal.aborted) return;
      const list = Array.isArray(data.results) ? data.results : [];
      setSearchResults(list);
      setSearchEmpty(list.length === 0);
    } catch (err) {
      if ((err as { name?: string })?.name === "AbortError") return;
      setSearchResults([]);
      setSearchEmpty(true);
    } finally {
      if (!ctrl.signal.aborted) setSearching(false);
    }
  };

  useEffect(() => {
    const trimmed = mapsInput.trim();
    if (skipNextAutoSearchRef.current) {
      skipNextAutoSearchRef.current = false;
      return;
    }
    if (!trimmed || isLinkOrCoordsInput(trimmed) || trimmed.length < 2) {
      return;
    }
    const timer = window.setTimeout(() => {
      void runPlaceNameSearch(trimmed);
    }, 480);
    return () => window.clearTimeout(timer);
  }, [mapsInput]);

  const handleSelectSearchCandidate = async (item: PlaceSearchCandidate) => {
    skipNextAutoSearchRef.current = true;
    setMapsInput(item.mapsUrl);
    setSearchListOpen(false);
    setSearchResults([]);
    setSearchEmpty(false);
    setResolving(true);
    setResolveError("");
    setResolveSuccess("");

    try {
      const res = await fetch("/api/resolve-map-link", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          input: `${item.lat}, ${item.lng}`,
          preferredName: item.name,
          previewSourceUrl: item.mapsUrl,
          previewPhotoUrl: item.photoUrl,
        }),
      });
      const data = (await res.json()) as ResolvedMapLocation & { error?: string };
      if (!res.ok) {
        if (isEditMode) {
          setPendingSuggestion({
            name: safeDecodeText(item.name),
            category: item.category,
            lat: item.lat,
            lng: item.lng,
          });
          setAppliedSuggestionFields({});
          setResolveSuccess(`เลือก "${item.name}" (${item.lat.toFixed(4)}, ${item.lng.toFixed(4)})`);
          return;
        }
        setLat(String(item.lat));
        setLng(String(item.lng));
        setName(item.name);
        lastAutoNameRef.current = item.name;
        if (item.category) setCategory(item.category);
        setResolveSuccess(`เลือก "${item.name}" (${item.lat.toFixed(4)}, ${item.lng.toFixed(4)})`);
        return;
      }
      await applyResolvedLocation(data, item.name, item.category);
    } catch {
      if (isEditMode) {
        setPendingSuggestion({
          name: safeDecodeText(item.name),
          category: item.category,
          lat: item.lat,
          lng: item.lng,
        });
        setAppliedSuggestionFields({});
        setResolveSuccess(`เลือก "${item.name}" (${item.lat.toFixed(4)}, ${item.lng.toFixed(4)})`);
        return;
      }
      setLat(String(item.lat));
      setLng(String(item.lng));
      setName(item.name);
      lastAutoNameRef.current = item.name;
      if (item.category) setCategory(item.category);
      setResolveSuccess(`เลือก "${item.name}" (${item.lat.toFixed(4)}, ${item.lng.toFixed(4)})`);
    } finally {
      setResolving(false);
    }
  };

  const handleResolveLink = async () => {
    const trimmed = mapsInput.trim();
    if (!trimmed) {
      setResolveError("กรุณาพิมพ์ชื่อสถานที่ วางลิงก์ Google Maps หรือพิกัดก่อนนะครับ");
      return;
    }
    if (!isLinkOrCoordsInput(trimmed)) {
      await runPlaceNameSearch(trimmed);
      return;
    }

    setSearchListOpen(false);
    setResolving(true);
    setResolveError("");
    setResolveSuccess("");

    try {
      const res = await fetch("/api/resolve-map-link", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ input: trimmed }),
      });
      const data = (await res.json()) as ResolvedMapLocation & { error?: string };
      if (!res.ok) {
        setResolveError(data.error || "ไม่สามารถดึงพิกัดได้");
        return;
      }
      await applyResolvedLocation(data);
    } catch {
      setResolveError("เชื่อมต่อระบบแปลงพิกัดไม่สำเร็จ ลองกรอกข้อมูลด้านล่างเองได้ครับ");
    } finally {
      setResolving(false);
    }
  };

  const handleCountryChange = (code: string) => {
    setCountryCode(code);
    if (code === "TH") {
      const p = TH_PROVINCES[0];
      setProvinceId(p.code);
      setProvinceName(p.th);
      const d = TH_DISTRICTS.find((x) => x.proCode === p.code);
      setDistrictId(d?.code || "");
      setDistrictName(d?.th || "");
    } else if (code === "JP") {
      const p = JP_PREFECTURES.find((x) => x.code === "13") || JP_PREFECTURES[0];
      setProvinceId(p.code);
      setProvinceName(`${p.en} (${p.ja})`);
      const d = JP_DISTRICTS.find((x) => x.prefCode === p.code);
      setDistrictId(d?.code || "");
      setDistrictName(d?.ja || "");
    } else {
      setProvinceId("");
      setProvinceName("");
      setDistrictId("");
      setDistrictName("");
    }
  };

  const handleProvinceChange = (newId: string) => {
    setProvinceId(newId);
    if (countryCode === "TH") {
      const p = TH_PROVINCES.find((x) => x.code === newId);
      setProvinceName(p?.th || "");
      const d = TH_DISTRICTS.find((x) => x.proCode === newId);
      setDistrictId(d?.code || "");
      setDistrictName(d?.th || "");
    } else if (countryCode === "JP") {
      const p = JP_PREFECTURES.find((x) => x.code === newId);
      setProvinceName(p ? `${p.en} (${p.ja})` : "");
      const d = JP_DISTRICTS.find((x) => x.prefCode === newId);
      setDistrictId(d?.code || "");
      setDistrictName(d?.ja || "");
    }
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!name.trim()) return;
    const parsedLat = parseFloat(lat) || 18.7883;
    const parsedLng = parseFloat(lng) || 98.9853;

    setExtraInfoError("");
    for (const item of extraInfo) {
      const entries = item.entries || [];
      for (const entry of entries) {
        if (looksLikeUrl(entry.text)) {
          setExtraInfoError(
            `หัวข้อ "${getCanonicalTopicLabel(item.topicKey, item.label)}" มีลิงก์อยู่ในช่องข้อความ กรุณากดย้ายไปช่อง 2 (ลิงก์)`
          );
          return;
        }
        if (entry.url && !isValidHttpUrl(entry.url)) {
          setExtraInfoError(
            `หัวข้อ "${getCanonicalTopicLabel(item.topicKey, item.label)}" ช่องลิงก์ต้องขึ้นต้นด้วย https:// หรือ http://`
          );
          return;
        }
      }
    }

    const cleanedExtraInfo: PlaceExtraInfoItem[] = extraInfo
      .map((item) => {
        const cleanedEntries = (item.entries || [])
          .map((e) => ({
            id: e.id,
            text: e.text.trim(),
            url: e.url?.trim() || undefined,
          }))
          .filter((e) => e.text.length > 0 || Boolean(e.url));
        const first = cleanedEntries[0];
        const cleanedImages = (item.imageUrls || [])
          .map((u) => u.trim())
          .filter(Boolean)
          .slice(0, 4);
        return {
          ...item,
          label: getCanonicalTopicLabel(item.topicKey, item.label),
          value: first?.text || "",
          url: first?.url,
          entries: cleanedEntries,
          imageUrls: cleanedImages.length > 0 ? cleanedImages : undefined,
        };
      })
      .filter(
        (item) =>
          (item.entries?.length || 0) > 0 || (item.imageUrls?.length || 0) > 0
      );

    onSave({
      tripId: trip.id,
      name: name.trim(),
      category,
      mapsUrl: buildGoogleMapsPinUrl({
        mapsUrl: mapsInput,
        lat: parsedLat,
        lng: parsedLng,
        name: name.trim(),
        provinceName,
      }),
      lat: parsedLat,
      lng: parsedLng,
      countryCode,
      countryName:
        countryCode === "TH"
          ? "Thailand"
          : countryCode === "JP"
            ? "Japan"
            : countryCode,
      provinceId,
      provinceName,
      districtId,
      districtName,
      dayNumber: dayNumber === "wishlist" ? null : Number(dayNumber),
      startTime: dayNumber === "wishlist" ? undefined : startTime,
      endTime: dayNumber === "wishlist" ? undefined : endTime,
      description: description.trim(),
      extraInfo: cleanedExtraInfo,
      attachmentUrls: [],
      iconUrl: iconUrl || undefined,
      customEmoji: customEmoji || undefined,
    });
    onClose();
  };

  const handleUploadCustomIcon = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = "";
    if (!file) return;
    setIconError("");
    setIconLoading(true);
    try {
      const uploaded = await cartoonizeAndUploadIcon(file, name || "custom");
      setIconUrl(uploaded);
      setCustomEmoji("");
      setShowEmojiPicker(false);
    } catch (err) {
      setIconError(err instanceof Error ? err.message : "อัปโหลดไอคอนไม่สำเร็จ");
    } finally {
      setIconLoading(false);
    }
  };

  const activeCategoryMeta =
    CATEGORY_LIST.find((c) => c.id === category) || CATEGORY_LIST[0];

  const nameDiffers = Boolean(
    isEditMode &&
      pendingSuggestion?.name &&
      pendingSuggestion.name.trim() !== name.trim()
  );
  const categoryDiffers = Boolean(
    isEditMode &&
      pendingSuggestion?.category &&
      pendingSuggestion.category !== category
  );
  const photoAvailable = Boolean(
    isEditMode && pendingSuggestion?.photoDataUrl
  );
  const locationDiffers = Boolean(
    isEditMode &&
      pendingSuggestion?.countryCode &&
      (pendingSuggestion.countryCode !== countryCode ||
        (pendingSuggestion.provinceId || "") !== provinceId ||
        (pendingSuggestion.provinceName || "") !== provinceName ||
        (pendingSuggestion.districtId || "") !== districtId ||
        (pendingSuggestion.districtName || "") !== districtName)
  );
  const coordsDiffers = Boolean(
    isEditMode &&
      pendingSuggestion &&
      (Math.abs(Number(lat) - pendingSuggestion.lat) > 0.00005 ||
        Math.abs(Number(lng) - pendingSuggestion.lng) > 0.00005)
  );
  const hasPendingUpdates =
    (nameDiffers && !appliedSuggestionFields.name) ||
    (categoryDiffers && !appliedSuggestionFields.category) ||
    (photoAvailable && !appliedSuggestionFields.photo) ||
    (locationDiffers && !appliedSuggestionFields.location) ||
    (coordsDiffers && !appliedSuggestionFields.coords);

  const applySuggestedName = () => {
    if (!pendingSuggestion?.name) return;
    setName(pendingSuggestion.name);
    lastAutoNameRef.current = pendingSuggestion.name;
    setAppliedSuggestionFields((prev) => ({ ...prev, name: true }));
  };

  const applySuggestedCategory = () => {
    if (!pendingSuggestion?.category) return;
    setCategory(pendingSuggestion.category);
    setAppliedSuggestionFields((prev) => ({ ...prev, category: true }));
  };

  const applySuggestedPhotoField = async () => {
    if (!pendingSuggestion?.photoDataUrl) return;
    const ok = await applySuggestedPhoto(
      pendingSuggestion.photoDataUrl,
      pendingSuggestion.name || name || "map"
    );
    if (ok) {
      setAppliedSuggestionFields((prev) => ({ ...prev, photo: true }));
    }
  };

  const applySuggestedLocation = () => {
    if (!pendingSuggestion?.countryCode) return;
    setCountryCode(pendingSuggestion.countryCode);
    setProvinceId(pendingSuggestion.provinceId || "");
    setProvinceName(pendingSuggestion.provinceName || "");
    setDistrictId(pendingSuggestion.districtId || "");
    setDistrictName(pendingSuggestion.districtName || "");
    setAppliedSuggestionFields((prev) => ({ ...prev, location: true }));
  };

  const applySuggestedCoords = () => {
    if (!pendingSuggestion) return;
    setLat(String(pendingSuggestion.lat));
    setLng(String(pendingSuggestion.lng));
    setAppliedSuggestionFields((prev) => ({ ...prev, coords: true }));
  };

  const handleApplyAllSuggestions = async () => {
    if (!pendingSuggestion) return;
    const nextApplied: Partial<Record<SuggestionSectionKey, boolean>> = {
      ...appliedSuggestionFields,
    };
    if (nameDiffers && pendingSuggestion.name) {
      setName(pendingSuggestion.name);
      lastAutoNameRef.current = pendingSuggestion.name;
      nextApplied.name = true;
    }
    if (categoryDiffers && pendingSuggestion.category) {
      setCategory(pendingSuggestion.category);
      nextApplied.category = true;
    }
    if (locationDiffers && pendingSuggestion.countryCode) {
      setCountryCode(pendingSuggestion.countryCode);
      setProvinceId(pendingSuggestion.provinceId || "");
      setProvinceName(pendingSuggestion.provinceName || "");
      setDistrictId(pendingSuggestion.districtId || "");
      setDistrictName(pendingSuggestion.districtName || "");
      nextApplied.location = true;
    }
    if (coordsDiffers) {
      setLat(String(pendingSuggestion.lat));
      setLng(String(pendingSuggestion.lng));
      nextApplied.coords = true;
    }
    setAppliedSuggestionFields(nextApplied);
    if (photoAvailable && !appliedSuggestionFields.photo) {
      await applySuggestedPhotoField();
    }
  };

  const pendingLocationPreview = pendingSuggestion
    ? `${pendingSuggestion.provinceName || pendingSuggestion.countryName || ""}${pendingSuggestion.districtName ? ` (${pendingSuggestion.districtName})` : ""}`
    : "";

  const currentSnapshot = JSON.stringify({
    mapsInput,
    name,
    category,
    lat,
    lng,
    countryCode,
    provinceId,
    districtId,
    dayNumber,
    startTime,
    endTime,
    description,
    extraInfo,
    iconUrl,
    customEmoji,
  });
  const [initialSnapshot] = useState<string>(currentSnapshot);
  const isDirty = currentSnapshot !== initialSnapshot;

  return (
    <FormModalShell
      title={initialPlace ? "แก้ไขสถานที่" : "เพิ่มสถานที่ในทริป"}
      icon={<span className="text-2xl">📍</span>}
      formId="add-place-form"
      isDirty={isDirty}
      onClose={onClose}
      submitLabel={initialPlace ? "บันทึกการแก้ไข ✨" : "ปักหมุดลงทริปเลย! 📌"}
      maxWidthClass="max-w-2xl"
    >
      <form id="add-place-form" onSubmit={handleSubmit} className="space-y-4">
          {/* Google Maps Search / Link / Coords Box */}
          <div className="p-3.5 rounded-2xl bg-[#EEF7FF] border-2 border-[#BCE0FD]">
            <label className="block text-xs font-bold text-[#075985] mb-1.5">
              1. ค้นหาชื่อสถานที่ หรือวางลิงก์ Google Maps / พิกัด
            </label>
            <div className="flex flex-col sm:flex-row gap-2">
              <input
                type="text"
                value={mapsInput}
                onChange={(e) => {
                  const nextVal = e.target.value;
                  setMapsInput(nextVal);
                  const t = nextVal.trim();
                  if (!t || isLinkOrCoordsInput(t) || t.length < 2) {
                    setSearchResults([]);
                    setSearchEmpty(false);
                    setSearchListOpen(false);
                  }
                }}
                onKeyDown={(e) => {
                  if (e.key === "Enter" && mapsInput.trim()) {
                    e.preventDefault();
                    void handleResolveLink();
                  }
                }}
                placeholder="พิมพ์ชื่อ เช่น คาเฟ่เขาใหญ่, วัดพระแก้ว หรือวางลิงก์ / พิกัด"
                className="flex-1 px-3.5 py-2 rounded-xl border-2 border-[#BCE0FD] bg-white text-sm text-[#4A3B52] placeholder:text-[#9E8EA6] focus:outline-none focus:border-[#7CC6FE]"
              />
              <button
                type="button"
                data-ui-sound={isLinkOrCoordsInput(mapsInput) ? undefined : "dropdown"}
                onClick={handleResolveLink}
                disabled={resolving || searching}
                className="cartoon-btn px-4 py-2 rounded-xl bg-[#7CC6FE] text-white font-bold text-xs sm:text-sm border-2 border-[#3B9AE1] shadow-[0_3px_0_#3B9AE1] flex items-center justify-center gap-1.5 cursor-pointer disabled:opacity-60 shrink-0"
              >
                {resolving || searching ? (
                  <Loader2 className="w-4 h-4 animate-spin" />
                ) : isLinkOrCoordsInput(mapsInput) ? (
                  <Sparkles className="w-4 h-4" />
                ) : (
                  <Search className="w-4 h-4" />
                )}
                {isLinkOrCoordsInput(mapsInput) ? "ดึงพิกัดอัตโนมัติ" : "ค้นหาสถานที่"}
              </button>
            </div>

            {/* Pastel Cartoon Search Results List */}
            {searchListOpen && (
              <div className="mt-2.5 rounded-2xl bg-[#FFFDF9] border-2 border-[#FFD6E8] shadow-[0_4px_0_#FFB5CC] p-2.5 space-y-2 animate-pop-in">
                <div className="flex items-center justify-between gap-2 px-1">
                  <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full bg-[#FFF3B0] text-[#7A4E00] border border-[#FFD166] text-[11px] font-extrabold">
                    {searching ? (
                      <>
                        <Loader2 className="w-3 h-3 animate-spin" />
                        กำลังค้นหาสถานที่น่ารักๆ ให้...
                      </>
                    ) : searchResults.length > 0 ? (
                      <>
                        <Sparkles className="w-3 h-3 text-[#FF5D8F]" />
                        พบ {searchResults.length} สถานที่ · กดเลือกเพื่อปักหมุด
                      </>
                    ) : (
                      "ไม่พบสถานที่จากคำค้นนี้"
                    )}
                  </span>
                  <button
                    type="button"
                    data-ui-sound="cancel"
                    aria-label="ปิดรายการค้นหา"
                    onClick={() => setSearchListOpen(false)}
                    className="cartoon-btn w-6 h-6 rounded-full bg-[#FFE3EC] hover:bg-[#FFD6E8] border-2 border-[#FFB5CC] shadow-[0_2px_0_#FF8FAB] text-[#9D2B54] flex items-center justify-center cursor-pointer"
                  >
                    <X className="w-3 h-3" />
                  </button>
                </div>

                {searchResults.length > 0 && (
                  <div className="max-h-72 overflow-y-auto space-y-1.5 pr-0.5">
                    {searchResults.map((item) => {
                      const catMeta = item.category
                        ? PLACE_CATEGORIES[item.category]
                        : null;
                      return (
                        <button
                          key={item.id}
                          type="button"
                          data-ui-sound="dropdown-item"
                          onClick={() => void handleSelectSearchCandidate(item)}
                          className="w-full text-left p-2 sm:p-2.5 rounded-xl bg-white hover:bg-[#FFF0F6] border-2 border-[#F4E6F1] hover:border-[#FF8FAB] transition flex items-center gap-2.5 sm:gap-3 cursor-pointer group"
                        >
                          <div
                            className="relative w-12 h-12 sm:w-14 sm:h-14 rounded-2xl flex items-center justify-center text-xl border-2 shrink-0 overflow-hidden shadow-sm"
                            style={{
                              backgroundColor: catMeta?.bgHex || "#FFF3B0",
                              borderColor: catMeta?.borderHex || "#FFD166",
                            }}
                          >
                            {item.photoUrl ? (
                              <>
                                {/* eslint-disable-next-line @next/next/no-img-element */}
                                <img
                                  src={item.photoUrl}
                                  alt={item.name}
                                  referrerPolicy="no-referrer"
                                  loading="lazy"
                                  onError={(e) => {
                                    e.currentTarget.style.display = "none";
                                    const sib = e.currentTarget.nextElementSibling as HTMLElement | null;
                                    if (sib) sib.style.display = "flex";
                                  }}
                                  className="w-full h-full object-cover"
                                />
                                <span
                                  style={{ display: "none" }}
                                  className="w-full h-full items-center justify-center"
                                >
                                  <PlaceIcon category={item.category || "photo"} className="w-6 h-6" />
                                </span>
                                <span className="absolute -bottom-0.5 -right-0.5 w-5 h-5 rounded-full bg-white border border-[#FFD6E8] flex items-center justify-center shadow-xs">
                                  <PlaceIcon category={item.category || "photo"} className="w-3.5 h-3.5" />
                                </span>
                              </>
                            ) : (
                              <PlaceIcon category={item.category || "photo"} className="w-6 h-6" />
                            )}
                          </div>
                          <div className="flex-1 min-w-0">
                            <p className="text-xs sm:text-sm font-extrabold text-[#4A3B52] truncate group-hover:text-[#9D2B54]">
                              {item.name}
                            </p>
                            <p className="text-[11px] text-[#7D6B88] truncate">
                              {item.address
                                ? `${item.address} (${item.lat.toFixed(3)}, ${item.lng.toFixed(3)})`
                                : `${item.lat.toFixed(4)}, ${item.lng.toFixed(4)}`}
                            </p>
                          </div>
                          <span
                            className="px-2.5 py-1 rounded-full border text-[10px] font-extrabold shrink-0"
                            style={{
                              backgroundColor: catMeta?.bgHex || "#FFE3EC",
                              borderColor: catMeta?.borderHex || "#FFB5CC",
                              color: catMeta?.textHex || "#9D2B54",
                            }}
                          >
                            {catMeta ? catMeta.labelTh : "เลือก 📍"}
                          </span>
                        </button>
                      );
                    })}
                  </div>
                )}

                {!searching && searchEmpty && (
                  <p className="text-[11px] text-[#8E7C99] px-1 pb-0.5">
                    ลองเติมชื่อจังหวัด เช่น &quot;{mapsInput.trim()} เชียงใหม่&quot; หรือวางลิงก์ Google Maps โดยตรงได้เลยครับ
                  </p>
                )}
              </div>
            )}

            {resolveError && (
              <p className="text-xs text-[#D6336C] font-semibold mt-1.5">
                {resolveError}
              </p>
            )}
            {resolveSuccess && (
              <p className="text-xs text-[#15803D] font-bold mt-1.5 flex items-center gap-1">
                <MapPin className="w-3.5 h-3.5" />
                {resolveSuccess}
              </p>
            )}
            {isEditMode && pendingSuggestion && (
              <div className="mt-2 pt-2 border-t border-[#BAE6FD] flex flex-wrap items-center justify-between gap-2">
                {hasPendingUpdates ? (
                  <>
                    <span className="text-[11px] font-bold text-[#075985]">
                      พบข้อมูลใหม่ เลือกกดอัปเดตเฉพาะส่วนที่ต้องการได้
                    </span>
                    <button
                      type="button"
                      disabled={iconLoading}
                      onClick={() => void handleApplyAllSuggestions()}
                      className="cartoon-btn px-3 py-1 rounded-full bg-[#38BDF8] hover:bg-[#0EA5E9] text-white text-[11px] font-extrabold border border-[#0284C7] shadow-[0_2px_0_#0284C7] inline-flex items-center gap-1 cursor-pointer disabled:opacity-50"
                    >
                      <Sparkles className="w-3 h-3" />
                      อัปเดตทั้งหมด
                    </button>
                  </>
                ) : (
                  <span className="px-2.5 py-0.5 rounded-full bg-[#DCFCE7] text-[#166534] border border-[#86EFAC] text-[11px] font-extrabold inline-flex items-center gap-1">
                    <Check className="w-3 h-3" />
                    อัปเดตข้อมูลทั้งหมดแล้ว
                  </span>
                )}
              </div>
            )}
          </div>

          {/* Place Name */}
          <div>
            <div className="flex flex-wrap items-center justify-between gap-1.5 mb-1">
              <label className="block text-xs font-bold text-[#5C4B66]">
                2. ชื่อสถานที่ *
              </label>
              {isEditMode &&
                pendingSuggestion?.name &&
                (nameDiffers || appliedSuggestionFields.name) &&
                (appliedSuggestionFields.name && !nameDiffers ? (
                  <span className="px-2 py-0.5 rounded-full bg-[#DCFCE7] text-[#166534] border border-[#86EFAC] text-[11px] font-extrabold inline-flex items-center gap-1 shrink-0">
                    <Check className="w-3 h-3" />
                    อัปเดตแล้ว
                  </span>
                ) : nameDiffers ? (
                  <button
                    type="button"
                    onClick={applySuggestedName}
                    className="cartoon-btn px-2.5 py-0.5 rounded-full bg-[#D6EEFF] hover:bg-[#BCE0FD] text-[#075985] border border-[#7CC6FE] text-[11px] font-extrabold inline-flex items-center gap-1 cursor-pointer max-w-full"
                  >
                    <RefreshCw className="w-3 h-3 shrink-0" />
                    <span className="truncate">
                      อัปเดต: {pendingSuggestion.name}
                    </span>
                  </button>
                ) : null)}
            </div>
            <input
              type="text"
              required
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="เช่น คาเฟ่น้องแมว, น้ำตกแม่สา, Shibuya Sky"
              className="w-full px-3.5 py-2 rounded-xl border-2 border-[#F0D9E8] bg-white text-sm focus:outline-none focus:border-[#FF8FAB]"
            />
          </div>

          {/* 9 Cute Pastel Categories */}
          <div>
            <div className="flex flex-wrap items-center justify-between gap-1.5 mb-1.5">
              <label className="block text-xs font-bold text-[#5C4B66]">
                3. ประเภทสถานที่
              </label>
              {isEditMode &&
                pendingSuggestion?.category &&
                (categoryDiffers || appliedSuggestionFields.category) &&
                (appliedSuggestionFields.category && !categoryDiffers ? (
                  <span className="px-2 py-0.5 rounded-full bg-[#DCFCE7] text-[#166534] border border-[#86EFAC] text-[11px] font-extrabold inline-flex items-center gap-1 shrink-0">
                    <Check className="w-3 h-3" />
                    อัปเดตแล้ว
                  </span>
                ) : categoryDiffers ? (
                  <button
                    type="button"
                    onClick={applySuggestedCategory}
                    className="cartoon-btn px-2.5 py-0.5 rounded-full bg-[#D6EEFF] hover:bg-[#BCE0FD] text-[#075985] border border-[#7CC6FE] text-[11px] font-extrabold inline-flex items-center gap-1 cursor-pointer max-w-full"
                  >
                    <RefreshCw className="w-3 h-3 shrink-0" />
                    <span className="truncate">
                      อัปเดต: {PLACE_CATEGORIES[pendingSuggestion.category].labelTh}
                    </span>
                  </button>
                ) : null)}
            </div>
            <div className="grid grid-cols-3 sm:grid-cols-5 gap-2">
              {CATEGORY_LIST.map((cat) => {
                const active = category === cat.id;
                return (
                  <button
                    key={cat.id}
                    type="button"
                    onClick={() => setCategory(cat.id)}
                    style={{
                      backgroundColor: active ? cat.bgHex : "#FFFFFF",
                      borderColor: active ? cat.borderHex : "#EFE2EC",
                      color: active ? cat.textHex : "#5C4B66",
                    }}
                    className={`cartoon-btn px-2 py-2 rounded-xl border-2 text-xs font-bold flex flex-col items-center gap-0.5 cursor-pointer ${
                      active ? "scale-[1.03] shadow-sm" : "hover:bg-[#FFF5F9]"
                    }`}
                  >
                    <PlaceIcon category={cat.id} className="w-7 h-7" />
                    <span className="truncate w-full text-center text-[11px]">
                      {cat.labelTh}
                    </span>
                  </button>
                );
              })}
            </div>
          </div>

          {/* 4. Cartoon Place Icon (Auto-drawn from Google Maps photo or customizable) */}
          <div className="p-3 rounded-2xl bg-[#FFFDF9] border-2 border-[#F0D9E8] space-y-2.5">
            <input
              ref={iconFileRef}
              type="file"
              accept="image/*"
              className="hidden"
              onChange={handleUploadCustomIcon}
            />
            <div className="flex flex-wrap items-center justify-between gap-2">
              <label className="text-xs font-bold text-[#5C4B66]">
                4. ไอคอนสถานที่
              </label>
              <div className="flex flex-wrap items-center gap-1.5">
                {isEditMode &&
                  pendingSuggestion?.photoDataUrl &&
                  (appliedSuggestionFields.photo ? (
                    <span className="px-2 py-0.5 rounded-full bg-[#DCFCE7] text-[#166534] border border-[#86EFAC] text-[11px] font-extrabold inline-flex items-center gap-1 shrink-0">
                      <Check className="w-3 h-3" />
                      อัปเดตแล้ว
                    </span>
                  ) : (
                    <button
                      type="button"
                      disabled={iconLoading}
                      onClick={() => void applySuggestedPhotoField()}
                      className="cartoon-btn px-2.5 py-0.5 rounded-full bg-[#D6EEFF] hover:bg-[#BCE0FD] text-[#075985] border border-[#7CC6FE] text-[11px] font-extrabold inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
                    >
                      {/* eslint-disable-next-line @next/next/no-img-element */}
                      <img
                        src={pendingSuggestion.photoDataUrl}
                        alt=""
                        className="w-4 h-4 rounded-sm object-cover border border-[#7CC6FE]"
                      />
                      <RefreshCw className="w-3 h-3 shrink-0" />
                      <span>อัปเดตรูปจาก Map</span>
                    </button>
                  ))}
                {(iconUrl || customEmoji) && (
                  <button
                    type="button"
                    data-ui-sound="cancel"
                    onClick={() => {
                      setIconUrl("");
                      setCustomEmoji("");
                      setIconError("");
                    }}
                    className="px-2 py-0.5 rounded-full bg-[#FFE3EC] text-[#9D2B54] text-[11px] font-bold flex items-center gap-1 cursor-pointer"
                  >
                    <X className="w-3 h-3" />
                    รีเซ็ต
                  </button>
                )}
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-3">
              <div
                style={{
                  backgroundColor: activeCategoryMeta.bgHex,
                  borderColor: activeCategoryMeta.borderHex,
                }}
                className="relative w-14 h-14 rounded-2xl border-2 flex items-center justify-center shrink-0 shadow-xs"
              >
                <div className="w-full h-full rounded-[14px] overflow-hidden flex items-center justify-center">
                  {iconLoading ? (
                    <Loader2 className="w-5 h-5 animate-spin text-[#FF5D8F]" />
                  ) : iconUrl ? (
                    // eslint-disable-next-line @next/next/no-img-element
                    <img
                      src={iconUrl}
                      alt="Place photo preview"
                      className="w-full h-full object-cover"
                    />
                  ) : (
                    <PlaceIcon value={customEmoji} category={category} className="w-9 h-9" />
                  )}
                </div>
                {iconUrl && (
                  <span
                    style={{ borderColor: activeCategoryMeta.borderHex }}
                    className="absolute -bottom-1 -right-1 w-5 h-5 rounded-full bg-white border flex items-center justify-center shadow-xs"
                  >
                    <PlaceIcon value={customEmoji} category={category} className="w-3.5 h-3.5" />
                  </span>
                )}
              </div>

              <div className="flex flex-wrap items-center gap-1.5 flex-1">
                {lastPhotoDataUrl && (
                  <button
                    type="button"
                    disabled={iconLoading}
                    onClick={async () => {
                      setIconLoading(true);
                      setIconError("");
                      try {
                        const uploaded = await cartoonizeAndUploadIcon(
                          lastPhotoDataUrl,
                          name || "map"
                        );
                        setIconUrl(uploaded);
                        setCustomEmoji("");
                      } catch (err) {
                        setIconError(
                          err instanceof Error ? err.message : "วาดการ์ตูนไม่สำเร็จ"
                        );
                      } finally {
                        setIconLoading(false);
                      }
                    }}
                    className="cartoon-btn px-2.5 py-1.5 rounded-xl bg-[#FFF3B0] text-[#7A5400] border-2 border-[#FFD166] text-xs font-bold flex items-center gap-1 cursor-pointer disabled:opacity-50"
                  >
                    <Palette className="w-3.5 h-3.5" />
                    วาดการ์ตูนจาก Map
                  </button>
                )}

                <button
                  type="button"
                  onClick={() => setShowEmojiPicker((v) => !v)}
                  className="cartoon-btn px-2.5 py-1.5 rounded-xl bg-[#EDE2FF] text-[#5B328A] border-2 border-[#B185DB] text-xs font-bold flex items-center gap-1 cursor-pointer"
                >
                  <Smile className="w-3.5 h-3.5" />
                  เลือกไอคอน
                </button>

                <button
                  type="button"
                  disabled={iconLoading}
                  onClick={() => iconFileRef.current?.click()}
                  className="cartoon-btn px-2.5 py-1.5 rounded-xl bg-[#D6EEFF] text-[#075985] border-2 border-[#7CC6FE] text-xs font-bold flex items-center gap-1 cursor-pointer disabled:opacity-50"
                >
                  <ImagePlus className="w-3.5 h-3.5" />
                  อัปโหลดไอคอนเอง
                </button>
              </div>
            </div>

            {showEmojiPicker && (
              <div className="grid grid-cols-7 gap-1.5 pt-1">
                {PLACE_CUSTOM_ICONS.map((ic) => {
                  const isActive = resolvePlaceIconId(customEmoji) === ic.id;
                  return (
                    <button
                      key={ic.id}
                      type="button"
                      title={ic.label}
                      aria-label={ic.label}
                      onClick={() => {
                        setCustomEmoji(`icon:${ic.id}`);
                        setIconUrl("");
                        setShowEmojiPicker(false);
                      }}
                      className={`h-9 rounded-xl flex items-center justify-center cursor-pointer border transition-transform hover:scale-105 ${
                        isActive
                          ? "bg-[#FFE3EC] border-[#FF8FAB] shadow-xs"
                          : "bg-white border-[#F0E2EC] hover:bg-[#FFF5FA]"
                      }`}
                    >
                      <PlaceIcon value={`icon:${ic.id}`} className="w-6 h-6" />
                    </button>
                  );
                })}
              </div>
            )}

            {iconError && (
              <p className="text-[11px] font-bold text-[#D6336C]">{iconError}</p>
            )}
          </div>

          {/* Country / Province / District Mapping */}
          <div className="p-3 rounded-2xl bg-[#FFF6FA] border-2 border-[#F5D0E2] space-y-2.5">
            {isEditMode &&
              pendingSuggestion?.countryCode &&
              (locationDiffers || appliedSuggestionFields.location) && (
                <div className="flex flex-wrap items-center justify-between gap-1.5">
                  <span className="text-[11px] font-bold text-[#5C4B66]">
                    พื้นที่จากพิกัดใหม่
                  </span>
                  {appliedSuggestionFields.location && !locationDiffers ? (
                    <span className="px-2 py-0.5 rounded-full bg-[#DCFCE7] text-[#166534] border border-[#86EFAC] text-[11px] font-extrabold inline-flex items-center gap-1 shrink-0">
                      <Check className="w-3 h-3" />
                      อัปเดตแล้ว
                    </span>
                  ) : locationDiffers ? (
                    <button
                      type="button"
                      onClick={applySuggestedLocation}
                      className="cartoon-btn px-2.5 py-0.5 rounded-full bg-[#D6EEFF] hover:bg-[#BCE0FD] text-[#075985] border border-[#7CC6FE] text-[11px] font-extrabold inline-flex items-center gap-1 cursor-pointer max-w-full"
                    >
                      <RefreshCw className="w-3 h-3 shrink-0" />
                      <span className="truncate">
                        อัปเดต: {pendingLocationPreview || pendingSuggestion.countryCode}
                      </span>
                    </button>
                  ) : null}
                </div>
              )}
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
            <div>
              <label className="block text-[11px] font-bold text-[#6E5A78] mb-1">
                ประเทศ
              </label>
              <select
                value={countryCode}
                onChange={(e) => handleCountryChange(e.target.value)}
                className="w-full px-2.5 py-2 rounded-xl border-2 border-[#F0D9E8] bg-white text-xs font-semibold"
              >
                <option value="TH">🇹🇭 ประเทศไทย</option>
                <option value="JP">🇯🇵 ญี่ปุ่น</option>
                <option value="OTHER">🌍 ประเทศอื่นๆ</option>
              </select>
            </div>

            <div>
              <label className="block text-[11px] font-bold text-[#6E5A78] mb-1">
                จังหวัด / มณฑล
              </label>
              {countryCode === "TH" ? (
                <select
                  value={provinceId}
                  onChange={(e) => handleProvinceChange(e.target.value)}
                  className="w-full px-2.5 py-2 rounded-xl border-2 border-[#F0D9E8] bg-white text-xs font-semibold"
                >
                  {TH_PROVINCES.map((p) => (
                    <option key={p.code} value={p.code}>
                      {p.th} ({p.en})
                    </option>
                  ))}
                </select>
              ) : countryCode === "JP" ? (
                <select
                  value={provinceId}
                  onChange={(e) => handleProvinceChange(e.target.value)}
                  className="w-full px-2.5 py-2 rounded-xl border-2 border-[#F0D9E8] bg-white text-xs font-semibold"
                >
                  {JP_PREFECTURES.map((p) => (
                    <option key={p.code} value={p.code}>
                      {p.en} ({p.ja})
                    </option>
                  ))}
                </select>
              ) : (
                <input
                  type="text"
                  value={provinceName}
                  onChange={(e) => setProvinceName(e.target.value)}
                  placeholder="ชื่อเมือง/รัฐ"
                  className="w-full px-2.5 py-2 rounded-xl border-2 border-[#F0D9E8] bg-white text-xs"
                />
              )}
            </div>

            <div>
              <label className="block text-[11px] font-bold text-[#6E5A78] mb-1">
                อำเภอ / เขต / เมือง
              </label>
              {districtOptions.length > 0 ? (
                <select
                  value={districtId}
                  onChange={(e) => {
                    const selected = districtOptions.find(
                      (d) => d.id === e.target.value
                    );
                    setDistrictId(e.target.value);
                    setDistrictName(selected?.label || "");
                  }}
                  className="w-full px-2.5 py-2 rounded-xl border-2 border-[#F0D9E8] bg-white text-xs font-semibold"
                >
                  <option value="">-- เลือกอำเภอ/เขต --</option>
                  {districtOptions.map((d) => (
                    <option key={d.id} value={d.id}>
                      {d.label}
                    </option>
                  ))}
                </select>
              ) : (
                <input
                  type="text"
                  value={districtName}
                  onChange={(e) => setDistrictName(e.target.value)}
                  placeholder="ชื่อเขต/เมือง"
                  className="w-full px-2.5 py-2 rounded-xl border-2 border-[#F0D9E8] bg-white text-xs"
                />
              )}
            </div>
            </div>
          </div>

          {/* Lat / Lng */}
          <div className="space-y-1.5">
            {isEditMode &&
              pendingSuggestion &&
              (coordsDiffers || appliedSuggestionFields.coords) && (
                <div className="flex flex-wrap items-center justify-between gap-1.5">
                  <span className="text-[11px] font-bold text-[#5C4B66]">
                    พิกัด (Latitude / Longitude)
                  </span>
                  {appliedSuggestionFields.coords && !coordsDiffers ? (
                    <span className="px-2 py-0.5 rounded-full bg-[#DCFCE7] text-[#166534] border border-[#86EFAC] text-[11px] font-extrabold inline-flex items-center gap-1 shrink-0">
                      <Check className="w-3 h-3" />
                      อัปเดตแล้ว
                    </span>
                  ) : coordsDiffers ? (
                    <button
                      type="button"
                      onClick={applySuggestedCoords}
                      className="cartoon-btn px-2.5 py-0.5 rounded-full bg-[#D6EEFF] hover:bg-[#BCE0FD] text-[#075985] border border-[#7CC6FE] text-[11px] font-extrabold inline-flex items-center gap-1 cursor-pointer max-w-full"
                    >
                      <RefreshCw className="w-3 h-3 shrink-0" />
                      <span className="truncate font-mono">
                        อัปเดตพิกัด: {pendingSuggestion.lat.toFixed(4)}, {pendingSuggestion.lng.toFixed(4)}
                      </span>
                    </button>
                  ) : null}
                </div>
              )}
            <div className="grid grid-cols-2 gap-2.5">
            <div>
              <label className="block text-[11px] font-bold text-[#6E5A78] mb-1">
                Latitude
              </label>
              <input
                type="text"
                value={lat}
                onChange={(e) => setLat(e.target.value)}
                className="w-full px-3 py-1.5 rounded-xl border-2 border-[#F0D9E8] bg-white text-xs font-mono"
              />
            </div>
            <div>
              <label className="block text-[11px] font-bold text-[#6E5A78] mb-1">
                Longitude
              </label>
              <input
                type="text"
                value={lng}
                onChange={(e) => setLng(e.target.value)}
                className="w-full px-3 py-1.5 rounded-xl border-2 border-[#F0D9E8] bg-white text-xs font-mono"
              />
            </div>
            </div>
          </div>

          {/* Schedule: Day + Time */}
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
            <div>
              <label className="block text-xs font-bold text-[#5C4B66] mb-1">
                จัดลงวันไหน?
              </label>
              <select
                value={dayNumber}
                onChange={(e) => setDayNumber(e.target.value)}
                className="w-full px-3 py-2 rounded-xl border-2 border-[#F0D9E8] bg-white text-xs font-bold"
              >
                <option value="wishlist">📌 รอลงแพลน</option>
                {Array.from({ length: Math.max(1, dayCount) }, (_, i) => i + 1).map(
                  (d) => {
                    const dateStr = formatTripDayDate(trip.startDate, d, {
                      withWeekday: true,
                    });
                    return (
                      <option key={d} value={String(d)}>
                        📅 Day {d}
                        {dateStr ? ` · ${dateStr}` : ""}
                      </option>
                    );
                  }
                )}
              </select>
            </div>
            <div>
              <label className="block text-xs font-bold text-[#5C4B66] mb-1">
                เวลาเริ่ม
              </label>
              <input
                type="time"
                disabled={dayNumber === "wishlist"}
                value={startTime}
                onChange={(e) => setStartTime(e.target.value)}
                className="w-full px-3 py-2 rounded-xl border-2 border-[#F0D9E8] bg-white text-xs disabled:opacity-50"
              />
            </div>
            <div>
              <label className="block text-xs font-bold text-[#5C4B66] mb-1">
                เวลาจบ
              </label>
              <input
                type="time"
                disabled={dayNumber === "wishlist"}
                value={endTime}
                onChange={(e) => setEndTime(e.target.value)}
                className="w-full px-3 py-2 rounded-xl border-2 border-[#F0D9E8] bg-white text-xs disabled:opacity-50"
              />
            </div>
          </div>

          {/* Description & Attachment */}
          <div>
            <label className="block text-xs font-bold text-[#5C4B66] mb-1">
              คำอธิบาย / โน้ตถึงเพื่อน
            </label>
            <textarea
              rows={2}
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              placeholder="เช่น ร้านนี้เค้กอร่อยมาก ต้องจองโต๊ะก่อน หรือแนบรายละเอียดการเดินทาง"
              className="w-full px-3.5 py-2 rounded-xl border-2 border-[#F0D9E8] bg-white text-xs focus:outline-none focus:border-[#FF8FAB]"
            />
          </div>

          {/* Tickable Extra Info Topics */}
          <div className="p-3 rounded-2xl bg-[#FFF9FC] border-2 border-[#F3E2F7] space-y-2.5">
            <div className="flex items-center justify-between gap-2 flex-wrap">
              <label className="text-xs font-extrabold text-[#5B328A]">
                ✨ ข้อมูลเพิ่มเติม (ติ๊กเลือกหัวข้อที่ต้องการ)
              </label>
              <button
                type="button"
                onClick={() =>
                  setExtraInfo((prev) => [
                    ...prev,
                    {
                      id: `ex_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
                      topicKey: "custom",
                      label: "",
                      value: "",
                      url: "",
                      entries: [
                        {
                          id: `en_${Date.now()}_${Math.random().toString(36).slice(2, 5)}`,
                          text: "",
                          url: "",
                        },
                      ],
                    },
                  ])
                }
                className="px-2.5 py-1 rounded-full bg-[#EDE2FF] text-[#5B328A] border border-[#C4B5FD] text-[11px] font-bold hover:brightness-95 cursor-pointer"
              >
                + เพิ่มหัวข้อเอง
              </button>
            </div>

            <div className="flex flex-wrap gap-1.5">
              {PLACE_EXTRA_TOPICS.map((topic) => {
                const isSelected = extraInfo.some(
                  (item) => item.topicKey === topic.key
                );
                return (
                  <button
                    key={topic.key}
                    type="button"
                    onClick={() => {
                      setExtraInfo((prev) => {
                        if (isSelected) {
                          return prev.filter((item) => item.topicKey !== topic.key);
                        }
                        return [
                          ...prev,
                          {
                            id: `ex_${topic.key}_${Date.now()}`,
                            topicKey: topic.key,
                            label: topic.label,
                            value: "",
                            url: "",
                            entries: [
                              {
                                id: `en_${Date.now()}`,
                                text: "",
                                url: "",
                              },
                            ],
                          },
                        ];
                      });
                    }}
                    className={`px-2.5 py-1 rounded-full text-[11px] font-bold border transition cursor-pointer inline-flex items-center gap-1 ${
                      isSelected
                        ? "bg-[#FFE3EC] text-[#9D2B54] border-[#FF8FAB] shadow-[0_2px_0_#FFB3C6]"
                        : "bg-white text-[#6E5A78] border-[#E7DCF0] hover:bg-[#FFF5FA]"
                    }`}
                  >
                    <span>{isSelected ? "☑️" : "⬜"}</span>
                    <span>{topic.label}</span>
                  </button>
                );
              })}
            </div>

            {extraInfoError && (
              <div className="px-3 py-2 rounded-xl bg-[#FFE3EC] border border-[#FF8FAB] text-[11px] font-bold text-[#9D2B54]">
                ⚠️ {extraInfoError}
              </div>
            )}

            {extraInfo.length > 0 && (
              <div className="space-y-2 pt-1">
                {extraInfo.map((item) => {
                  const preset = PLACE_EXTRA_TOPICS.find(
                    (t) => t.key === item.topicKey
                  );
                  const entries = item.entries || [
                    { id: `${item.id}_0`, text: item.value || "", url: item.url || "" },
                  ];
                  return (
                    <div
                      key={item.id}
                      className="p-2.5 rounded-xl bg-white border border-[#EADCF2] space-y-2"
                    >
                      <div className="flex items-center justify-between gap-2">
                        {item.topicKey === "custom" ? (
                          <input
                            type="text"
                            value={item.label}
                            onChange={(e) =>
                              setExtraInfo((prev) =>
                                prev.map((x) =>
                                  x.id === item.id ? { ...x, label: e.target.value } : x
                                )
                              )
                            }
                            placeholder="พิมพ์ชื่อหัวข้อ เช่น ค่าเช่าชุด, จุดนัดพบ..."
                            className="flex-1 px-2.5 py-1 rounded-lg border border-[#E7DCF0] bg-[#FFFDF9] text-xs font-bold text-[#5B328A] focus:outline-none focus:border-[#B185DB]"
                          />
                        ) : (
                          <span className="text-xs font-extrabold text-[#5B328A]">
                            {getCanonicalTopicLabel(item.topicKey, item.label)}
                          </span>
                        )}
                        <div className="flex items-center gap-1.5 shrink-0">
                          <button
                            type="button"
                            onClick={() =>
                              setExtraInfo((prev) =>
                                prev.map((x) =>
                                  x.id === item.id
                                    ? {
                                        ...x,
                                        entries: [
                                          ...(x.entries || entries),
                                          {
                                            id: `en_${Date.now()}_${Math.random().toString(36).slice(2, 5)}`,
                                            text: "",
                                            url: "",
                                          },
                                        ],
                                      }
                                    : x
                                )
                              )
                            }
                            className="px-2 py-0.5 rounded-full bg-[#EFF7FF] border border-[#BCE0FD] text-[#075985] text-[10px] font-bold hover:brightness-95 cursor-pointer"
                          >
                            + เพิ่มรายการ
                          </button>
                          <button
                            type="button"
                            onClick={() =>
                              setExtraInfo((prev) => prev.filter((x) => x.id !== item.id))
                            }
                            className="w-6 h-6 rounded-full bg-[#FFE3EC] text-[#9D2B54] text-xs font-extrabold flex items-center justify-center cursor-pointer shrink-0"
                            title="ลบหัวข้อนี้"
                          >
                            ×
                          </button>
                        </div>
                      </div>

                      <div className="space-y-2">
                        {entries.map((entry, idx) => {
                          const textIsUrl = looksLikeUrl(entry.text);
                          const urlInvalid =
                            Boolean(entry.url?.trim()) && !isValidHttpUrl(entry.url || "");
                          return (
                            <div key={entry.id} className="space-y-1">
                              <div className="flex items-center gap-1.5">
                                <div className="flex-1 grid grid-cols-1 sm:grid-cols-2 gap-1.5">
                                  <div className="relative">
                                    {textIsUrl && (
                                      <div className="absolute bottom-full left-0 mb-2 z-30 w-max max-w-[260px] px-3 py-2 rounded-2xl bg-[#FFFBEB] border-2 border-[#F59E0B] shadow-lg text-[11px] text-[#92400E] animate-pop-in space-y-1.5">
                                        <p className="font-bold leading-snug">
                                          💡 เหมือนจะเป็นลิงก์นะ! ให้ไปใส่ที่ <strong>ช่อง 2 (ลิงก์)</strong>{" "}
                                          <span className="sm:hidden">ด้านล่าง 👇</span>
                                          <span className="hidden sm:inline">ด้านขวา 👉</span>
                                        </p>
                                        <button
                                          type="button"
                                          onClick={() => {
                                            setExtraInfoError("");
                                            const raw = entry.text.trim();
                                            const fixedUrl = /^https?:\/\//i.test(raw)
                                              ? raw
                                              : `https://${raw}`;
                                            setExtraInfo((prev) =>
                                              prev.map((x) =>
                                                x.id === item.id
                                                  ? {
                                                      ...x,
                                                      entries: (x.entries || entries).map((en) =>
                                                        en.id === entry.id
                                                          ? { ...en, text: "", url: fixedUrl }
                                                          : en
                                                      ),
                                                    }
                                                  : x
                                              )
                                            );
                                          }}
                                          className="px-2.5 py-0.5 rounded-full bg-[#F59E0B] text-white text-[10px] font-extrabold cursor-pointer shadow-[0_2px_0_#D97706]"
                                        >
                                          ย้ายไปช่องลิงก์{" "}
                                          <span className="sm:hidden">👇</span>
                                          <span className="hidden sm:inline">👉</span>
                                        </button>
                                        <span className="absolute -bottom-1.5 left-5 w-3 h-3 rotate-45 bg-[#FFFBEB] border-r-2 border-b-2 border-[#F59E0B]" />
                                      </div>
                                    )}
                                    {idx === 0 && (
                                      <span className="block text-[10px] font-bold text-[#7D6B88] mb-0.5">
                                        ช่อง 1: ข้อความ / ราคา
                                      </span>
                                    )}
                                    <input
                                      type="text"
                                      value={entry.text}
                                      onChange={(e) => {
                                        setExtraInfoError("");
                                        const val = e.target.value;
                                        setExtraInfo((prev) =>
                                          prev.map((x) =>
                                            x.id === item.id
                                              ? {
                                                  ...x,
                                                  entries: (x.entries || entries).map((en) =>
                                                    en.id === entry.id
                                                      ? { ...en, text: val }
                                                      : en
                                                  ),
                                                }
                                              : x
                                          )
                                        );
                                      }}
                                      placeholder={
                                        preset?.placeholder ||
                                        "พิมพ์ข้อความ / ราคา / รายละเอียด..."
                                      }
                                      className={`w-full px-2.5 py-1.5 rounded-lg border text-xs focus:outline-none ${
                                        textIsUrl
                                          ? "border-[#F59E0B] bg-[#FFFBEB] focus:border-[#D97706]"
                                          : "border-[#F0D9E8] bg-white focus:border-[#FF8FAB]"
                                      }`}
                                    />
                                  </div>
                                  <div className="relative">
                                    {urlInvalid && (
                                      <div className="absolute bottom-full right-0 sm:left-0 mb-2 z-30 w-max max-w-[260px] px-3 py-2 rounded-2xl bg-[#FFFBEB] border-2 border-[#F59E0B] shadow-lg text-[11px] text-[#92400E] animate-pop-in space-y-1.5">
                                        <p className="font-bold leading-snug">
                                          💡 ช่อง 2 สำหรับลิงก์ (https://) ถ้าเป็นข้อความให้ใส่ <strong>ช่อง 1</strong>{" "}
                                          <span className="sm:hidden">ด้านบน 👆</span>
                                          <span className="hidden sm:inline">ด้านซ้าย 👈</span>
                                        </p>
                                        <button
                                          type="button"
                                          onClick={() => {
                                            setExtraInfoError("");
                                            const raw = (entry.url || "").trim();
                                            setExtraInfo((prev) =>
                                              prev.map((x) =>
                                                x.id === item.id
                                                  ? {
                                                      ...x,
                                                      entries: (x.entries || entries).map((en) =>
                                                        en.id === entry.id
                                                          ? {
                                                              ...en,
                                                              text: en.text
                                                                ? `${en.text} ${raw}`
                                                                : raw,
                                                              url: "",
                                                            }
                                                          : en
                                                      ),
                                                    }
                                                  : x
                                              )
                                            );
                                          }}
                                          className="px-2.5 py-0.5 rounded-full bg-[#B185DB] text-white text-[10px] font-extrabold cursor-pointer shadow-[0_2px_0_#8A56C2]"
                                        >
                                          <span className="sm:hidden">👆</span>
                                          <span className="hidden sm:inline">👈</span>{" "}
                                          ย้ายไปช่องข้อความ
                                        </button>
                                        <span className="absolute -bottom-1.5 right-5 sm:left-5 w-3 h-3 rotate-45 bg-[#FFFBEB] border-r-2 border-b-2 border-[#F59E0B]" />
                                      </div>
                                    )}
                                    {idx === 0 && (
                                      <span className="block text-[10px] font-bold text-[#7D6B88] mb-0.5">
                                        ช่อง 2: ลิงก์ (https://...)
                                      </span>
                                    )}
                                    <input
                                      type="url"
                                      value={entry.url || ""}
                                      onChange={(e) => {
                                        setExtraInfoError("");
                                        const val = e.target.value;
                                        setExtraInfo((prev) =>
                                          prev.map((x) =>
                                            x.id === item.id
                                              ? {
                                                  ...x,
                                                  entries: (x.entries || entries).map((en) =>
                                                    en.id === entry.id
                                                      ? { ...en, url: val }
                                                      : en
                                                  ),
                                                }
                                              : x
                                          )
                                        );
                                      }}
                                      placeholder="https://... (ไม่บังคับ)"
                                      className={`w-full px-2.5 py-1.5 rounded-lg border text-xs focus:outline-none ${
                                        urlInvalid
                                          ? "border-[#F59E0B] bg-[#FFFBEB] focus:border-[#D97706]"
                                          : "border-[#E7DCF0] bg-[#FAF7FD] focus:border-[#B185DB]"
                                      }`}
                                    />
                                  </div>
                                </div>
                                {entries.length > 1 && (
                                  <button
                                    type="button"
                                    onClick={() =>
                                      setExtraInfo((prev) =>
                                        prev.map((x) =>
                                          x.id === item.id
                                            ? {
                                                ...x,
                                                entries: (x.entries || entries).filter(
                                                  (en) => en.id !== entry.id
                                                ),
                                              }
                                            : x
                                        )
                                      )
                                    }
                                    className="w-6 h-6 rounded-full bg-[#F3E8FF] text-[#6B21A8] text-xs font-bold flex items-center justify-center cursor-pointer shrink-0 self-end mb-1"
                                    title="ลบรายการนี้"
                                  >
                                    ×
                                  </button>
                                )}
                              </div>
                            </div>
                          );
                        })}
                      </div>

                      {/* Image Attachments (max 4 per topic, hidden on main day list, shown in PlaceDetailModal) */}
                      <div className="pt-2 border-t border-dashed border-[#EDE2FF] space-y-2">
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <span className="text-[11px] font-bold text-[#7D6B88]">
                            📷 รูปภาพประกอบ ({(item.imageUrls || []).length}/4)
                          </span>
                          {(item.imageUrls || []).length < 4 && (
                            <label className="cartoon-btn px-2.5 py-1 rounded-full bg-[#F3E8FF] hover:bg-[#E9D5FF] text-[#6B21A8] border border-[#D8B4FE] text-[11px] font-extrabold cursor-pointer inline-flex items-center gap-1">
                              {uploadingExtraTopicId === item.id ? (
                                <>
                                  <Loader2 className="w-3 h-3 animate-spin" />
                                  <span>กำลังอัปโหลด...</span>
                                </>
                              ) : (
                                <span>+ อัปโหลดรูป (Google Drive)</span>
                              )}
                              <input
                                type="file"
                                accept="image/*"
                                multiple
                                disabled={uploadingExtraTopicId === item.id}
                                className="hidden"
                                onChange={async (e) => {
                                  const files = Array.from(e.target.files || []);
                                  e.target.value = "";
                                  if (files.length === 0) return;
                                  const remaining = 4 - (item.imageUrls || []).length;
                                  const picked = files.slice(0, Math.max(0, remaining));
                                  setExtraUploadError("");
                                  setNeedsDriveConnect(false);
                                  setUploadingExtraTopicId(item.id);
                                  try {
                                    const results = await Promise.all(
                                      picked.map((file) =>
                                        uploadImageToGoogleDrive({
                                          file,
                                          tripId: trip.id,
                                          tripTitle: trip.title,
                                          placeId: initialPlace?.id || null,
                                          uploaderName: currentUser?.displayName || "",
                                          uploaderAvatarUrl: currentUser?.avatarUrl || "",
                                          prefix: item.topicKey,
                                          caption: getCanonicalTopicLabel(item.topicKey, item.label),
                                        })
                                      )
                                    );
                                    const uploaded = results
                                      .map((r) => r.url)
                                      .filter((url): url is string => Boolean(url));
                                    const needDrive = results.some((r) => r.driveNotConnected);
                                    const firstErr = results.find((r) => !r.url && r.error)?.error;
                                    if (needDrive) setNeedsDriveConnect(true);
                                    if (firstErr) setExtraUploadError(firstErr);
                                    if (uploaded.length > 0) {
                                      setExtraInfo((prev) =>
                                        prev.map((x) =>
                                          x.id === item.id
                                            ? {
                                                ...x,
                                                imageUrls: [...(x.imageUrls || []), ...uploaded].slice(0, 4),
                                              }
                                            : x
                                        )
                                      );
                                    }
                                  } finally {
                                    setUploadingExtraTopicId(null);
                                  }
                                }}
                              />
                            </label>
                          )}
                        </div>
                        {extraUploadError && (
                          <div className="rounded-xl border border-[#FCA5A5] bg-[#FEF2F2] px-2.5 py-1.5 flex flex-wrap items-center justify-between gap-2 text-[11px] text-[#991B1B]">
                            <span>{extraUploadError}</span>
                            {needsDriveConnect && currentUser && (
                              <button
                                type="button"
                                disabled={connectingDrive}
                                onClick={async () => {
                                  setConnectingDrive(true);
                                  const res = await connectGoogleDrivePopup({
                                    googleClientId,
                                    userId: currentUser.id,
                                    userEmail: currentUser.email,
                                  });
                                  setConnectingDrive(false);
                                  if (res.ok) {
                                    setNeedsDriveConnect(false);
                                    setExtraUploadError("");
                                  } else if (res.error) {
                                    setExtraUploadError(res.error);
                                  }
                                }}
                                className="px-2.5 py-1 rounded-full bg-[#6B21A8] hover:bg-[#581C87] text-white font-extrabold cursor-pointer disabled:opacity-60"
                              >
                                {connectingDrive ? "กำลังเชื่อมต่อ..." : "เชื่อมต่อ Google Drive"}
                              </button>
                            )}
                          </div>
                        )}

                        {(item.imageUrls || []).length > 0 && (
                          <div className="grid grid-cols-4 gap-2 max-w-xs">
                            {(item.imageUrls || []).map((imgUrl, imgIdx) => (
                              <div
                                key={`${item.id}-img-${imgIdx}`}
                                className="relative aspect-square rounded-xl overflow-hidden border border-[#FFD6E8] bg-[#FFFDF9]"
                              >
                                {/* eslint-disable-next-line @next/next/no-img-element */}
                                <img
                                  src={imgUrl}
                                  alt=""
                                  className="w-full h-full object-cover"
                                />
                                <button
                                  type="button"
                                  onClick={() =>
                                    setExtraInfo((prev) =>
                                      prev.map((x) =>
                                        x.id === item.id
                                          ? {
                                              ...x,
                                              imageUrls: (x.imageUrls || []).filter(
                                                (_, idx) => idx !== imgIdx
                                              ),
                                            }
                                          : x
                                      )
                                    )
                                  }
                                  className="absolute top-0.5 right-0.5 w-4 h-4 rounded-full bg-black/70 text-white text-[10px] font-bold flex items-center justify-center cursor-pointer"
                                  title="ลบรูปนี้"
                                >
                                  ×
                                </button>
                              </div>
                            ))}
                          </div>
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>

        </form>
    </FormModalShell>
  );
}
