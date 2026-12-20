"use client";

import React, { memo, useEffect, useMemo, useRef, useState } from "react";
import { geoMercator, geoNaturalEarth1, geoPath } from "d3-geo";
import { feature } from "topojson-client";
import type { Topology } from "topojson-specification";
import type { Feature, FeatureCollection, Geometry } from "geojson";
import { ArrowLeft, Minus, Plus, Sparkles } from "lucide-react";
import { CloudMascot } from "@/components/cartoon/Mascots";
import { useTheme } from "@/lib/theme/theme-provider";
import {
  CartoonBalloon,
  CartoonBird,
  CartoonCompass,
  CartoonDonut,
  CartoonIceCream,
  CartoonLollipop,
  CartoonMountain,
  CartoonSailboat,
  CartoonSun,
  CartoonToffee,
  CartoonTree,
  SvgMiniLandDecor,
} from "@/components/map/MapDecorations";
import {
  getDistinctRegionColor,
  PLACE_CATEGORIES,
} from "@/lib/constants/categories";
import {
  getHardcodedDistrictLabel,
  getHardcodedProvinceLabel,
  getHardcodedProvinceShortLabel,
} from "@/lib/maps/hardcoded-regions";
import { safeDecodeText } from "@/lib/utils/decode-text";
import { playEarthShiftSound } from "@/lib/utils/map-sound";
import { getPlacePhotoSrc } from "@/lib/utils/maps-url";
import type { Place } from "@/types/trip";

export interface MapSelectedProvince {
  code: string;
  label: string;
}

interface PastelTripMapProps {
  places: Place[];
  tripCountries: string[];
  selectedPlaceId: string | null;
  onSelectPlace: (placeId: string) => void;
  /** When false (main trip view), unvisited provinces/prefectures cannot be clicked into Layer 2. */
  allowExploreAllRegions?: boolean;
  /** When true (Profile atlas), always expose all system countries (TH, JP, OTHER). */
  alwaysShowSystemCountries?: boolean;
  controlledCountry?: string;
  onCountryChange?: (code: string) => void;
  onProvinceChange?: (province: MapSelectedProvince | null) => void;
  /** Highlight route trail & display photo-count Polaroid badges during Trip Recap Story. */
  recapMode?: boolean;
  recapPhotoCountByPlace?: Record<string, number>;
  topLeftOverlay?: React.ReactNode;
}

type MapProps = Record<string, unknown>;

interface RenderedRegionItem {
  key: string;
  code: string;
  label: string;
  shortLabel: string;
  dPath: string;
  centroid: [number, number];
  boxWidth: number;
  boxHeight: number;
  fill: string;
  hasPlaces: boolean;
  matchedPlaces: Place[];
}

const topoCache = new Map<string, FeatureCollection<Geometry, MapProps>>();

const ZOOM_MIN = 0.7;
const ZOOM_MAX = 3.0;
const ZOOM_STEP = 0.1;

async function loadTopoFeatures(
  url: string,
  preferredObjectKey?: string
): Promise<FeatureCollection<Geometry, MapProps>> {
  const cacheKey = `${url}::${preferredObjectKey || ""}`;
  if (topoCache.has(cacheKey)) {
    return topoCache.get(cacheKey)!;
  }
  const res = await fetch(url);
  if (!res.ok) throw new Error(`Cannot load map: ${url}`);
  const topo = (await res.json()) as Topology;
  const key =
    (preferredObjectKey && topo.objects[preferredObjectKey]
      ? preferredObjectKey
      : Object.keys(topo.objects)[0]) || "";
  const fc = feature(
    topo,
    topo.objects[key] as Parameters<typeof feature>[1]
  ) as unknown as FeatureCollection<Geometry, MapProps>;
  topoCache.set(cacheKey, fc);
  return fc;
}

function getFeatureProvinceCode(
  country: string,
  props: MapProps
): { code: string; rawLabel: string } {
  if (country === "TH") {
    return {
      code: String(props.pro_code || ""),
      rawLabel: String(props.pro_th || props.pro_en || ""),
    };
  }
  if (country === "JP") {
    const idStr = String(props.id || "").padStart(2, "0");
    return {
      code: idStr,
      rawLabel: String(props.nam || props.nam_ja || ""),
    };
  }
  return {
    code: String(props.name || ""),
    rawLabel: String(props.name || ""),
  };
}

function getDistrictInfo(
  country: string,
  props: MapProps
): { code: string; rawLabel: string } {
  if (country === "TH") {
    return {
      code: String(props.amp_code || ""),
      rawLabel: String(props.amp_th || props.amp_en || ""),
    };
  }
  return {
    code: String(props.N03_007 || props.N03_004 || ""),
    rawLabel: String(props.N03_004 || props.N03_003 || ""),
  };
}

const DARK_ACTIVE_REGION_FILLS = ["#2D1017", "#33121A", "#280E14", "#36141D", "#2B1016"];
const DARK_INACTIVE_REGION_FILLS = ["#12151B", "#161A22"];

const DAY_BADGE_COLORS = [
  "#FF5D8F",
  "#0284C7",
  "#10B981",
  "#F59E0B",
  "#8B5CF6",
  "#EC4899",
];

export default memo(function PastelTripMap({
  places,
  tripCountries,
  selectedPlaceId,
  onSelectPlace,
  allowExploreAllRegions = false,
  alwaysShowSystemCountries = false,
  controlledCountry,
  onCountryChange,
  onProvinceChange,
  recapMode = false,
  recapPhotoCountByPlace,
  topLeftOverlay,
}: PastelTripMapProps) {
  const { isDark } = useTheme();
  const availableTabs = useMemo(() => {
    const set = new Set<string>(
      alwaysShowSystemCountries ? ["TH", "JP", "OTHER"] : tripCountries
    );
    for (const p of places) {
      set.add(
        p.countryCode === "TH" || p.countryCode === "JP"
          ? p.countryCode
          : "OTHER"
      );
    }
    if (set.size === 0) set.add("TH");
    return Array.from(set);
  }, [alwaysShowSystemCountries, places, tripCountries]);

  const [internalCountry, setInternalCountry] = useState<string>(
    availableTabs[0] || "TH"
  );
  const rawCountry = controlledCountry || internalCountry;
  const activeCountry = availableTabs.includes(rawCountry)
    ? rawCountry
    : availableTabs[0] || "TH";

  const [selectedProvinceState, setSelectedProvinceState] = useState<{
    country: string;
    code: string;
    label: string;
  } | null>(null);

  const selectedProvince = useMemo<MapSelectedProvince | null>(() => {
    if (!selectedProvinceState || selectedProvinceState.country !== activeCountry) {
      return null;
    }
    return {
      code: selectedProvinceState.code,
      label: selectedProvinceState.label,
    };
  }, [activeCountry, selectedProvinceState]);

  const [zoom, setZoom] = useState<number>(1);
  const [pan, setPan] = useState<{ x: number; y: number }>({ x: 0, y: 0 });

  const setSelectedProvince = (prov: MapSelectedProvince | null) => {
    setSelectedProvinceState(
      prov ? { country: activeCountry, code: prov.code, label: prov.label } : null
    );
    setZoom(1);
    setPan({ x: 0, y: 0 });
    onProvinceChange?.(prov);
  };

  const selectCountry = (code: string) => {
    setInternalCountry(code);
    onCountryChange?.(code);
    setSelectedProvince(null);
    setHoveredKey(null);
    setPressedKey(null);
    setZoom(1);
    setPan({ x: 0, y: 0 });
  };

  const [countryGeoState, setCountryGeoState] = useState<{
    key: string;
    fc: FeatureCollection<Geometry, MapProps> | null;
  }>({ key: "", fc: null });
  const [districtGeoState, setDistrictGeoState] = useState<{
    key: string;
    fc: FeatureCollection<Geometry, MapProps> | null;
  }>({ key: "", fc: null });

  const [hoveredKey, setHoveredKey] = useState<string | null>(null);
  const [failedThumbIds, setFailedThumbIds] = useState<Record<string, boolean>>({});
  const [pressedKey, setPressedKey] = useState<string | null>(null);
  const holdTimerRef = useRef<number | null>(null);
  const longPressFiredRef = useRef(false);
  const svgRef = useRef<SVGSVGElement | null>(null);
  const dragStateRef = useRef<{
    active: boolean;
    moved: boolean;
    startX: number;
    startY: number;
    origPanX: number;
    origPanY: number;
  }>({ active: false, moved: false, startX: 0, startY: 0, origPanX: 0, origPanY: 0 });
  const dragSuppressClickRef = useRef(false);

  // Release held state & drag if pointer leaves window / cancels anywhere
  useEffect(() => {
    const clearPress = () => {
      if (holdTimerRef.current) {
        window.clearTimeout(holdTimerRef.current);
        holdTimerRef.current = null;
      }
      setPressedKey(null);
      if (dragStateRef.current.active) {
        if (dragStateRef.current.moved) {
          dragSuppressClickRef.current = true;
          window.setTimeout(() => {
            dragSuppressClickRef.current = false;
          }, 80);
        }
        dragStateRef.current.active = false;
      }
    };
    window.addEventListener("pointerup", clearPress);
    window.addEventListener("pointercancel", clearPress);
    return () => {
      window.removeEventListener("pointerup", clearPress);
      window.removeEventListener("pointercancel", clearPress);
    };
  }, []);

  // Play tectonic earth-shift sound when selecting a pinned place (from list or map)
  const prevSelectedPlaceRef = useRef<string | null>(selectedPlaceId);
  useEffect(() => {
    if (selectedPlaceId && selectedPlaceId !== prevSelectedPlaceRef.current) {
      playEarthShiftSound("thud");
    }
    prevSelectedPlaceRef.current = selectedPlaceId;
  }, [selectedPlaceId]);

  const countryGeo =
    countryGeoState.key === activeCountry ? countryGeoState.fc : null;
  const districtKey = selectedProvince
    ? `${activeCountry}:${selectedProvince.code}`
    : "";
  const districtGeo =
    districtKey && districtGeoState.key === districtKey
      ? districtGeoState.fc
      : null;
  const loading =
    countryGeoState.key !== activeCountry ||
    Boolean(
      selectedProvince &&
        (activeCountry === "TH" || activeCountry === "JP") &&
        districtGeoState.key !== districtKey
    );

  // Load Layer 1 (Country -> Provinces/Prefectures)
  useEffect(() => {
    let cancelled = false;
    const url =
      activeCountry === "TH"
        ? "/maps/th/provinces.json"
        : activeCountry === "JP"
          ? "/maps/jp/prefectures.json"
          : "/maps/world.json";
    const key = activeCountry === "OTHER" ? "countries" : undefined;

    loadTopoFeatures(url, key)
      .then((fc) => {
        if (!cancelled) {
          setCountryGeoState({ key: activeCountry, fc });
        }
      })
      .catch(() => {
        if (!cancelled) setCountryGeoState({ key: activeCountry, fc: null });
      });

    return () => {
      cancelled = true;
    };
  }, [activeCountry]);

  // Load Layer 2 (Province/Prefecture -> Districts/Cities)
  useEffect(() => {
    if (!selectedProvince || (activeCountry !== "TH" && activeCountry !== "JP")) {
      return;
    }
    let cancelled = false;
    const targetKey = `${activeCountry}:${selectedProvince.code}`;
    const url =
      activeCountry === "TH"
        ? `/maps/th/districts/${selectedProvince.code}.json`
        : `/maps/jp/districts/${selectedProvince.code}.json`;

    loadTopoFeatures(url)
      .then((fc) => {
        if (!cancelled) {
          setDistrictGeoState({ key: targetKey, fc });
        }
      })
      .catch(() => {
        if (!cancelled) setDistrictGeoState({ key: targetKey, fc: null });
      });

    return () => {
      cancelled = true;
    };
  }, [activeCountry, selectedProvince]);

  const countryPlaces = useMemo(() => {
    if (activeCountry === "OTHER") {
      return places.filter(
        (p) => p.countryCode !== "TH" && p.countryCode !== "JP"
      );
    }
    return places.filter((p) => p.countryCode === activeCountry);
  }, [places, activeCountry]);

  const placesByProvince = useMemo(() => {
    const map = new Map<string, Place[]>();
    for (const p of countryPlaces) {
      const keys =
        activeCountry === "OTHER"
          ? [p.countryName, p.provinceId, p.provinceName]
          : [p.provinceId || p.provinceName || "UNKNOWN"];
      for (const k of keys) {
        if (!k) continue;
        const list = map.get(k) || [];
        if (!list.some((item) => item.id === p.id)) list.push(p);
        map.set(k, list);
      }
    }
    return map;
  }, [activeCountry, countryPlaces]);

  const activeFeatureCollection =
    selectedProvince && districtGeo ? districtGeo : countryGeo;

  const { projection, pathGen, computedFeatures } = useMemo(() => {
    if (!activeFeatureCollection) {
      return {
        projection: null,
        pathGen: null,
        computedFeatures: [] as Array<{
          feat: Feature<Geometry, MapProps>;
          dPath: string;
          centroid: [number, number];
          boxWidth: number;
          boxHeight: number;
        }>,
      };
    }
    const width = 600;
    const height = 620;
    const pad = selectedProvince ? 36 : 22;

    const proj =
      activeCountry === "OTHER" && !selectedProvince
        ? geoNaturalEarth1().fitExtent(
            [
              [14, 42],
              [width - 14, height - 42],
            ],
            activeFeatureCollection
          )
        : geoMercator().fitExtent(
            [
              [pad, pad],
              [width - pad, height - pad],
            ],
            activeFeatureCollection
          );

    const pg = geoPath().projection(proj);
    const computed = activeFeatureCollection.features
      .map((feat) => {
        const dPath = pg(feat) || "";
        const bounds = pg.bounds(feat);
        const boxWidth = bounds ? Math.max(0, bounds[1][0] - bounds[0][0]) : 0;
        const boxHeight = bounds ? Math.max(0, bounds[1][1] - bounds[0][1]) : 0;
        return {
          feat,
          dPath,
          centroid: pg.centroid(feat) as [number, number],
          boxWidth,
          boxHeight,
        };
      })
      .filter((item) => item.dPath);
    return {
      projection: proj,
      pathGen: pg,
      computedFeatures: computed,
    };
  }, [activeFeatureCollection, activeCountry, selectedProvince]);

  const provincePlaces = useMemo(() => {
    if (!selectedProvince) return [];
    return countryPlaces.filter((p) => p.provinceId === selectedProvince.code);
  }, [countryPlaces, selectedProvince]);

  const visitedDistrictKeys = useMemo(() => {
    const set = new Set<string>();
    for (const p of provincePlaces) {
      if (p.districtId) set.add(p.districtId);
      if (p.districtName) set.add(p.districtName);
    }
    return set;
  }, [provincePlaces]);

  // Precompute unified region entries with hardcoded Thai/JP/World names and distinct per-tile colors
  const regions: RenderedRegionItem[] = useMemo(() => {
    return computedFeatures.map(
      ({ feat, dPath, centroid, boxWidth, boxHeight }, idx) => {
        const props = feat.properties || {};
        if (!selectedProvince) {
          const { code, rawLabel } = getFeatureProvinceCode(activeCountry, props);
          const label = getHardcodedProvinceLabel(activeCountry, code, rawLabel);
          const shortLabel = getHardcodedProvinceShortLabel(
            activeCountry,
            code,
            rawLabel
          );
          const matched =
            placesByProvince.get(code) ||
            placesByProvince.get(rawLabel) ||
            placesByProvince.get(label) ||
            [];
          const hasPlaces = matched.length > 0;
          return {
            key: `prov-${activeCountry}-${code}-${idx}`,
            code,
            label,
            shortLabel,
            dPath,
            centroid,
            boxWidth,
            boxHeight,
            fill: isDark
              ? hasPlaces
                ? DARK_ACTIVE_REGION_FILLS[idx % DARK_ACTIVE_REGION_FILLS.length]
                : DARK_INACTIVE_REGION_FILLS[idx % DARK_INACTIVE_REGION_FILLS.length]
              : getDistinctRegionColor(code || rawLabel, idx, hasPlaces),
            hasPlaces,
            matchedPlaces: matched,
          };
        }

        const { code, rawLabel } = getDistrictInfo(activeCountry, props);
        const label = getHardcodedDistrictLabel(activeCountry, code, rawLabel);
        const matched = provincePlaces.filter(
          (p) =>
            p.districtId === code ||
            p.districtName === label ||
            p.districtName === rawLabel
        );
        const hasPlaces =
          matched.length > 0 ||
          visitedDistrictKeys.has(code) ||
          visitedDistrictKeys.has(label) ||
          visitedDistrictKeys.has(rawLabel);

        return {
          key: `dist-${activeCountry}-${selectedProvince.code}-${code}-${idx}`,
          code,
          label,
          shortLabel: label,
          dPath,
          centroid,
          boxWidth,
          boxHeight,
          fill: isDark
            ? hasPlaces
              ? DARK_ACTIVE_REGION_FILLS[idx % DARK_ACTIVE_REGION_FILLS.length]
              : DARK_INACTIVE_REGION_FILLS[idx % DARK_INACTIVE_REGION_FILLS.length]
            : getDistinctRegionColor(code || rawLabel, idx, hasPlaces),
          hasPlaces,
          matchedPlaces: matched,
        };
      }
    );
  }, [
    activeCountry,
    computedFeatures,
    isDark,
    placesByProvince,
    provincePlaces,
    selectedProvince,
    visitedDistrictKeys,
  ]);

  // Regions in Layer 1 that have places protrude higher on top of the raised map plateau
  const inTripRaisedRegions = useMemo(
    () => (!selectedProvince ? regions.filter((r) => r.hasPlaces) : []),
    [regions, selectedProvince]
  );

  // Identify the region matching the currently selected Place Pin so that cell pops up too!
  const selectedPlace = useMemo(
    () =>
      selectedPlaceId ? places.find((p) => p.id === selectedPlaceId) || null : null,
    [places, selectedPlaceId]
  );

  const pinnedRegionKey = useMemo(() => {
    if (!selectedPlace) return null;
    const matchByPin = regions.find((r) =>
      r.matchedPlaces.some((p) => p.id === selectedPlace.id)
    );
    if (matchByPin) return matchByPin.key;

    if (!selectedProvince) {
      const byCodeOrName = regions.find(
        (r) =>
          r.code === selectedPlace.provinceId ||
          r.label === selectedPlace.provinceName ||
          (activeCountry === "OTHER" &&
            r.code.toLowerCase() === selectedPlace.countryName.toLowerCase())
      );
      return byCodeOrName?.key || null;
    }

    const byDist = regions.find(
      (r) =>
        r.code === selectedPlace.districtId ||
        r.label === selectedPlace.districtName
    );
    return byDist?.key || null;
  }, [activeCountry, regions, selectedPlace, selectedProvince]);

  const activeElevatedKey = pressedKey || hoveredKey || pinnedRegionKey;
  const activeElevatedRegion = useMemo(
    () =>
      activeElevatedKey
        ? regions.find((r) => r.key === activeElevatedKey) || null
        : null,
    [activeElevatedKey, regions]
  );

  const hoveredRegion = hoveredKey
    ? regions.find((r) => r.key === hoveredKey) || null
    : null;

  // Sweet-Treats Province Popup Card when hovering or holding a region in Country Layer
  const sweetPreviewKey = !selectedProvince ? pressedKey || hoveredKey : null;
  const sweetPreviewRegion = useMemo(() => {
    if (!sweetPreviewKey) return null;
    const found = regions.find((r) => r.key === sweetPreviewKey) || null;
    return found && found.matchedPlaces.length > 0 ? found : null;
  }, [regions, sweetPreviewKey]);

  // Chronological dashed pastel route arcs connecting stops on the map
  const travelRoutePaths = useMemo(() => {
    const pts: Array<[number, number]> = [];
    const sorted = [...(selectedProvince ? provincePlaces : countryPlaces)].sort(
      (a, b) => {
        const da = a.dayNumber ?? 999;
        const db = b.dayNumber ?? 999;
        if (da !== db) return da - db;
        return (a.startTime || "99:99").localeCompare(b.startTime || "99:99");
      }
    );

    if (selectedProvince || activeCountry === "OTHER") {
      if (projection) {
        for (const p of sorted) {
          const pt = projection([p.lng, p.lat]);
          if (pt && !Number.isNaN(pt[0]) && !Number.isNaN(pt[1])) {
            const last = pts[pts.length - 1];
            if (!last || Math.hypot(last[0] - pt[0], last[1] - pt[1]) > 8) {
              pts.push([pt[0], pt[1] - 4]);
            }
          }
        }
      }
    } else {
      for (const p of sorted) {
        const reg = regions.find(
          (r) =>
            r.matchedPlaces.some((mp) => mp.id === p.id) ||
            r.code === p.provinceId ||
            r.label === p.provinceName
        );
        if (
          reg &&
          !Number.isNaN(reg.centroid[0]) &&
          !Number.isNaN(reg.centroid[1])
        ) {
          const last = pts[pts.length - 1];
          if (
            !last ||
            Math.hypot(last[0] - reg.centroid[0], last[1] - reg.centroid[1]) > 8
          ) {
            pts.push([reg.centroid[0], reg.centroid[1] - 6]);
          }
        }
      }
    }

    const curves: Array<{ d: string; mid: [number, number] }> = [];
    for (let i = 0; i < pts.length - 1; i++) {
      const [x1, y1] = pts[i];
      const [x2, y2] = pts[i + 1];
      const mx = (x1 + x2) / 2;
      const my = (y1 + y2) / 2;
      const dx = x2 - x1;
      const dy = y2 - y1;
      const len = Math.max(1, Math.hypot(dx, dy));
      const arc = Math.min(34, len * 0.24);
      const cx = mx - (dy / len) * arc;
      const cy = my + (dx / len) * arc;
      curves.push({
        d: `M ${x1} ${y1} Q ${cx} ${cy} ${x2} ${y2}`,
        mid: [(x1 + 2 * cx + x2) / 4, (y1 + 2 * cy + y2) / 4],
      });
    }
    return curves;
  }, [activeCountry, countryPlaces, projection, provincePlaces, regions, selectedProvince]);

  const canDrillIntoProvince = (region: RenderedRegionItem): boolean => {
    if (selectedProvince) return false;
    if (activeCountry !== "TH" && activeCountry !== "JP") return false;
    return allowExploreAllRegions || region.hasPlaces;
  };

  const startHold = (region: RenderedRegionItem) => {
    if (holdTimerRef.current) window.clearTimeout(holdTimerRef.current);
    longPressFiredRef.current = false;
    setPressedKey(region.key);
    playEarthShiftSound("thud");
    holdTimerRef.current = window.setTimeout(() => {
      longPressFiredRef.current = true;
    }, 380);
  };

  const endHold = () => {
    if (holdTimerRef.current) {
      window.clearTimeout(holdTimerRef.current);
      holdTimerRef.current = null;
    }
    setPressedKey(null);
  };

  const handleZoomStep = (delta: number) => {
    setZoom((prev) => {
      const next = Math.round((prev + delta) * 10) / 10;
      const clamped = Math.max(ZOOM_MIN, Math.min(ZOOM_MAX, next));
      if (clamped <= 1) setPan({ x: 0, y: 0 });
      return clamped;
    });
    playEarthShiftSound("hover");
  };

  // Compute sharp SVG viewBox from zoom & pan
  const vbW = 600 / zoom;
  const vbH = 620 / zoom;
  const maxPanX = Math.max(0, (600 - vbW) / 2 + 120);
  const maxPanY = Math.max(0, (620 - vbH) / 2 + 120);
  const clampedPanX = Math.max(-maxPanX, Math.min(maxPanX, pan.x));
  const clampedPanY = Math.max(-maxPanY, Math.min(maxPanY, pan.y));
  const vbX = (600 - vbW) / 2 + clampedPanX;
  const vbY = (620 - vbH) / 2 + clampedPanY;

  const isPressedLift = Boolean(pressedKey && pressedKey === activeElevatedKey);
  const activeLiftY = isPressedLift ? -14.5 : -10.5;
  const activeScale = isPressedLift ? 1.062 : 1.044;
  const inTripBaseLiftY = -6;
  const inTripBaseScale = 1.022;
  const baseTileLiftY = -2;

  return (
    <div className="cartoon-card p-3 sm:p-4 flex flex-col h-full bg-gradient-to-b from-[#E6F4FF]/95 via-[#FFF9F0]/95 to-[#FFEBF3]/85 shadow-[0_7px_0_#E3C8DC,0_14px_26px_rgba(74,59,82,0.12)]">
      {/* Top Country Switcher & Breadcrumb */}
      <div className="flex flex-wrap items-center justify-between gap-2 mb-2.5">
        <div className="flex flex-wrap items-center gap-1.5">
          {availableTabs.map((code) => {
            const count =
              code === "OTHER"
                ? places.filter(
                    (p) => p.countryCode !== "TH" && p.countryCode !== "JP"
                  ).length
                : places.filter((p) => p.countryCode === code).length;
            const active = activeCountry === code;
            const label =
              code === "TH"
                ? "🇹🇭 ไทย"
                : code === "JP"
                  ? "🇯🇵 ญี่ปุ่น"
                  : "🌍 อื่นๆ";
            return (
              <button
                key={code}
                type="button"
                onClick={() => {
                  playEarthShiftSound("thud");
                  selectCountry(code);
                }}
                className={`cartoon-btn px-3 py-1.5 rounded-full text-xs sm:text-sm font-bold border-2 flex items-center gap-1.5 cursor-pointer ${
                  active
                    ? "bg-[#FF8FAB] text-white border-[#E05780] shadow-[0_3px_0_#E05780]"
                    : "bg-white/90 text-[#5C4B66] border-[#E8D5E5] hover:bg-[#FFF0F6]"
                }`}
              >
                <span>{label}</span>
                <span
                  className={`px-1.5 py-0.5 rounded-full text-[11px] ${
                    active ? "bg-white/30 text-white" : "bg-[#FFE3EC] text-[#9D2B54]"
                  }`}
                >
                  {count}
                </span>
              </button>
            );
          })}
        </div>

        {selectedProvince ? (
          <button
            type="button"
            onClick={() => {
              playEarthShiftSound("thud");
              setSelectedProvince(null);
              setHoveredKey(null);
              setPressedKey(null);
            }}
            className="cartoon-btn px-3 py-1.5 rounded-full text-xs font-bold bg-[#FFF3B0] text-[#7A4E00] border-2 border-[#F59E0B] shadow-[0_3px_0_#F59E0B] flex items-center gap-1 cursor-pointer"
          >
            <ArrowLeft className="w-3.5 h-3.5" />
            กลับภาพรวมประเทศ
          </button>
        ) : null}
      </div>

      {/* Sub-header Layer Info */}
      <div className="flex items-center justify-between text-xs mb-2 px-1 min-h-[22px]">
        <div className="flex items-center gap-1.5 font-bold text-[#4A3B52]">
          <Sparkles className="w-4 h-4 text-[#FF8FAB]" />
          {selectedProvince ? (
            <span>
              <span className="text-[#D6336C]">{selectedProvince.label}</span> (
              {provincePlaces.length})
            </span>
          ) : (
            <span>
              {activeCountry === "TH"
                ? "ประเทศไทย"
                : activeCountry === "JP"
                  ? "ญี่ปุ่น"
                  : "แผนที่โลก"}
            </span>
          )}
        </div>

        {(hoveredRegion || activeElevatedRegion) && (
          <span className="bg-[#4A3B52] text-white px-2.5 py-0.5 rounded-full text-[11px] font-bold animate-pop-in">
            {hoveredRegion
              ? hoveredRegion.hasPlaces
                ? `${hoveredRegion.label} (${hoveredRegion.matchedPlaces.length})`
                : hoveredRegion.label
              : activeElevatedRegion?.label}
          </span>
        )}
      </div>

      {/* Interactive SVG Canvas */}
      <div
        className={`relative flex-1 min-h-[340px] sm:min-h-[430px] rounded-2xl border overflow-hidden shadow-inner select-none ${
          isDark
            ? "border-white/10 bg-gradient-to-br from-[#10131A] via-[#14171F] to-[#0D0F14]"
            : "border-2 border-[#BCE0FD] bg-gradient-to-br from-[#D8F0FF] via-[#EFF9FF] to-[#FFF6FB]"
        }`}
        onContextMenu={(e) => e.preventDefault()}
      >
        {!isDark && (
          <div className="pointer-events-none absolute inset-1.5 rounded-[14px] border border-dashed border-white/85 z-[1]" />
        )}

        {topLeftOverlay && (
          <div className="absolute top-2.5 left-2.5 z-20">{topLeftOverlay}</div>
        )}

        {isDark ? (
          <div className="pointer-events-none absolute bottom-4 left-4 flex flex-col items-center gap-0.5 text-[10px] font-bold tracking-widest text-[#9CA3AF] opacity-75">
            <span className="text-[#D4AF37] text-xs leading-none">▲</span>
            <span>N</span>
          </div>
        ) : (
          <>
            {/* Decorative Animated Cartoon Scenery (Clouds, Sun, Birds, Mountains, Balloon, Trees, Boat, Compass) */}
            {!topLeftOverlay && (
              <div className="pointer-events-none absolute top-2.5 left-2.5 flex items-center gap-1 opacity-90">
                <CloudMascot className="w-12 h-8" />
                <CartoonBird className="w-7 h-6 animate-fly-plane -mt-3" color="#FFD166" />
              </div>
            )}
            <div className="pointer-events-none absolute top-2.5 right-3 flex items-center gap-1.5 opacity-95">
              <CartoonBird className="w-6 h-5 animate-bounce-soft mt-2" color="#FFB5CC" />
              <CartoonSun className="w-10 h-10 animate-wiggle-cute" />
            </div>
            <div className="pointer-events-none absolute top-20 left-3 opacity-80 animate-bounce-soft">
              <CartoonBalloon className="w-8 h-10" />
            </div>
            <div className="pointer-events-none absolute top-24 right-2.5 opacity-80 animate-float-cloud">
              <CloudMascot className="w-10 h-7" />
            </div>
            <div className="pointer-events-none absolute bottom-24 left-3 opacity-90 animate-wiggle-cute">
              <CartoonCompass className="w-10 h-10" />
            </div>
            <div className="pointer-events-none absolute bottom-12 left-2.5 flex items-end gap-0.5 opacity-90">
              <CartoonMountain className="w-14 h-11" />
              <CartoonTree className="w-6 h-8 -ml-2 animate-wiggle-cute" />
            </div>
            <div className="pointer-events-none absolute bottom-12 right-14 flex items-end gap-1 opacity-90">
              <CartoonBird className="w-6 h-5 animate-fly-plane mb-4" color="#A8DCFF" />
              <CartoonSailboat className="w-11 h-10 animate-float-cloud" />
            </div>
          </>
        )}

        {/* Hover / Hold Province Card (Country Layer only) */}
        {sweetPreviewRegion && (
          <div
            className={`pointer-events-none absolute z-30 top-12 animate-pop-in ${
              sweetPreviewRegion.centroid[0] > 300
                ? "inset-x-3 sm:inset-x-auto sm:left-3"
                : "inset-x-3 sm:inset-x-auto sm:right-3"
            } sm:w-64 p-3 ${
              isDark
                ? "rounded-xl border border-white/10 bg-[#161719]/96 shadow-[0_14px_30px_rgba(0,0,0,0.65)]"
                : "rounded-3xl border-2 border-[#FF8FAB] bg-gradient-to-br from-[#FFFDF9] via-[#FFF3F8] to-[#FFF9E4] shadow-[0_8px_0_#FFB5CC,0_14px_26px_rgba(157,43,84,0.22)]"
            }`}
          >
            {/* Header */}
            <div
              className={`flex items-center justify-between gap-1 pb-2 border-b ${
                isDark ? "border-[#3E4145]" : "border-dashed border-[#FFD0E1]"
              }`}
            >
              <div className="flex items-center gap-1.5 min-w-0">
                {!isDark && (
                  <CartoonIceCream className="w-7 h-8 shrink-0 animate-bounce-soft" />
                )}
                <div className="min-w-0">
                  <p
                    className={`text-xs sm:text-sm font-extrabold truncate ${
                      isDark ? "text-[#D4AF37]" : "text-[#9D2B54]"
                    }`}
                  >
                    {sweetPreviewRegion.label}
                  </p>
                  <p
                    className={`text-[10px] font-bold ${
                      isDark ? "text-[#9CA3AF]" : "text-[#8A5A36]"
                    }`}
                  >
                    ปักหมุดไว้ {sweetPreviewRegion.matchedPlaces.length} สถานที่
                  </p>
                </div>
              </div>
              {isDark ? (
                <span className="px-2 py-0.5 rounded bg-[#7A0C18] border border-[#D4AF37]/60 text-[10px] font-extrabold text-[#F3F4F6] shrink-0">
                  {sweetPreviewRegion.matchedPlaces.length}
                </span>
              ) : (
                <CartoonDonut className="w-7 h-7 shrink-0 animate-wiggle-cute" />
              )}
            </div>

            <div className="mt-2 space-y-1.5 max-h-44 overflow-hidden">
              {sweetPreviewRegion.matchedPlaces.slice(0, 6).map((place) => {
                const cat = PLACE_CATEGORIES[place.category];
                return (
                  <div
                    key={place.id}
                    className="px-2 py-1 rounded-2xl bg-white/95 border border-[#FFE0EB] flex items-center gap-2 shadow-xs"
                  >
                    <div className="relative w-8 h-8 shrink-0">
                      <div
                        style={{ backgroundColor: cat.bgHex, borderColor: cat.borderHex }}
                        className="w-8 h-8 rounded-xl border-[1.5px] flex items-center justify-center text-sm overflow-hidden"
                      >
                        {!failedThumbIds[place.id] && getPlacePhotoSrc(place) ? (
                          // eslint-disable-next-line @next/next/no-img-element
                          <img
                            src={getPlacePhotoSrc(place)}
                            alt={safeDecodeText(place.name)}
                            referrerPolicy="no-referrer"
                            onError={() =>
                              setFailedThumbIds((prev) => ({ ...prev, [place.id]: true }))
                            }
                            className="w-full h-full object-cover"
                          />
                        ) : (
                          place.customEmoji || cat.emoji
                        )}
                      </div>
                      <span
                        style={{ borderColor: cat.borderHex }}
                        className="absolute -bottom-1 -right-1 w-4 h-4 rounded-full bg-white border flex items-center justify-center text-[9px] leading-none shadow-xs"
                      >
                        {place.customEmoji || cat.emoji}
                      </span>
                    </div>
                    <div className="min-w-0 flex-1">
                      <p className="text-[11px] font-extrabold text-[#4A3B52] truncate">
                        {safeDecodeText(place.name)}
                      </p>
                      <p className="text-[10px] text-[#7D6B88] truncate">
                        {place.districtName || cat.labelTh}
                        {place.dayNumber !== null
                          ? ` • Day ${place.dayNumber}${place.startTime ? ` (${place.startTime})` : ""}`
                          : " • รอลงแพลน"}
                      </p>
                    </div>
                  </div>
                );
              })}
              {sweetPreviewRegion.matchedPlaces.length > 6 && (
                <p className="text-[10px] font-extrabold text-[#D6336C] text-center pt-0.5">
                  + และอีก {sweetPreviewRegion.matchedPlaces.length - 6} สถานที่
                </p>
              )}
            </div>

            <div className="mt-2 pt-1.5 border-t border-dashed border-[#FFD0E1] flex items-center justify-between">
              <div className="flex items-center gap-1">
                <CartoonLollipop className="w-5 h-6" />
                <span className="text-[10px] font-bold text-[#B67B52]">
                  {allowExploreAllRegions || canDrillIntoProvince(sweetPreviewRegion)
                    ? "แตะเพื่อดูแผนที่อำเภอ!"
                    : "แพลนเที่ยวจังหวัดนี้"}
                </span>
              </div>
              <CartoonToffee className="w-7 h-5 animate-wiggle-cute" />
            </div>
          </div>
        )}

        {pathGen && projection && (
          <svg
            ref={svgRef}
            viewBox={`${vbX} ${vbY} ${vbW} ${vbH}`}
            className={`w-full h-full select-none relative z-[1] transition-opacity duration-300 ${
              loading ? "opacity-40" : "opacity-100"
            }`}
            style={{
              touchAction: zoom > 1 ? "none" : "manipulation",
              WebkitTouchCallout: "none",
              WebkitUserSelect: "none",
            }}
            role="img"
            aria-label="Interactive Pastel Travel Map"
            onPointerDown={(e) => {
              if (zoom <= 1) return;
              dragStateRef.current = {
                active: true,
                moved: false,
                startX: e.clientX,
                startY: e.clientY,
                origPanX: clampedPanX,
                origPanY: clampedPanY,
              };
            }}
            onPointerMove={(e) => {
              const d = dragStateRef.current;
              if (!d.active || !svgRef.current) return;
              const dxPx = e.clientX - d.startX;
              const dyPx = e.clientY - d.startY;
              if (Math.hypot(dxPx, dyPx) > 6) {
                d.moved = true;
                if (holdTimerRef.current) {
                  window.clearTimeout(holdTimerRef.current);
                  holdTimerRef.current = null;
                }
                setPressedKey(null);
              }
              if (d.moved) {
                const rect = svgRef.current.getBoundingClientRect();
                const scaleX = vbW / Math.max(1, rect.width);
                const scaleY = vbH / Math.max(1, rect.height);
                setPan({
                  x: d.origPanX - dxPx * scaleX,
                  y: d.origPanY - dyPx * scaleY,
                });
              }
            }}
          >
            <defs>
              {/* Soft pastel polka-dot texture on active visited regions */}
              <pattern
                id="map-pastel-dots"
                width="10"
                height="10"
                patternUnits="userSpaceOnUse"
              >
                <circle cx="3" cy="3" r="1.15" fill="#FFFFFF" fillOpacity="0.34" />
                <circle cx="8" cy="8" r="0.9" fill="#FFFFFF" fillOpacity="0.24" />
              </pattern>
              {/* Whole map extruded 3D plateau drop-shadow */}
              <filter
                id="map-plateau-shadow"
                x="-15%"
                y="-15%"
                width="135%"
                height="140%"
              >
                <feDropShadow
                  dx="0"
                  dy="8"
                  stdDeviation="5.5"
                  floodColor="#241B35"
                  floodOpacity="0.42"
                />
              </filter>
              {/* Soft permanent 3D lift for in-trip provinces */}
              <filter
                id="tile-intrip-shadow"
                x="-20%"
                y="-20%"
                width="140%"
                height="150%"
              >
                <feDropShadow
                  dx="0"
                  dy="5"
                  stdDeviation="2.8"
                  floodColor="#3F2E56"
                  floodOpacity="0.38"
                />
              </filter>
              {/* Crisp high 3D extruded tile shadow for hovered / held / pin-selected cells */}
              <filter
                id="tile-extrude-shadow"
                x="-25%"
                y="-25%"
                width="150%"
                height="160%"
              >
                <feDropShadow
                  dx="0"
                  dy="10"
                  stdDeviation="5.2"
                  floodColor="#2D2338"
                  floodOpacity="0.52"
                />
              </filter>
              <filter
                id="pin-soft-shadow"
                x="-30%"
                y="-30%"
                width="160%"
                height="160%"
              >
                <feDropShadow
                  dx="0"
                  dy="3"
                  stdDeviation="2"
                  floodColor="#4A3B52"
                  floodOpacity="0.34"
                />
              </filter>
              <filter
                id="dark-neon-red-glow"
                x="-35%"
                y="-35%"
                width="170%"
                height="170%"
              >
                <feGaussianBlur in="SourceGraphic" stdDeviation="4.2" result="blurWide" />
                <feGaussianBlur in="SourceGraphic" stdDeviation="1.5" result="blurTight" />
                <feMerge>
                  <feMergeNode in="blurWide" />
                  <feMergeNode in="blurTight" />
                  <feMergeNode in="SourceGraphic" />
                </feMerge>
              </filter>
            </defs>

            {/* Subtle ocean waves & sea sparkles inside SVG (zooms with map) */}
            {!isDark && (
              <g className="pointer-events-none" opacity={0.55}>
                <path d="M85 170 Q98 164 111 170 T137 170" stroke="#85C7F2" strokeWidth="2.2" fill="none" strokeLinecap="round" />
                <path d="M465 185 Q478 179 491 185 T517 185" stroke="#85C7F2" strokeWidth="2.2" fill="none" strokeLinecap="round" />
                <path d="M120 430 Q135 424 150 430 T180 430" stroke="#85C7F2" strokeWidth="2.2" fill="none" strokeLinecap="round" />
                <path d="M430 460 Q445 454 460 460 T490 460" stroke="#85C7F2" strokeWidth="2.2" fill="none" strokeLinecap="round" />
                <circle cx="150" cy="245" r="2.5" fill="#FFE699" />
                <circle cx="485" cy="320" r="2.8" fill="#FFB5CC" />
                <circle cx="165" cy="510" r="2.2" fill="#FFFFFF" />
              </g>
            )}

            {/* WHOLE MAP 3D EXTRUDED PLATEAU BASE (Raises entire Trip & Profile map off sea canvas!) */}
            <g className="pointer-events-none">
              <g transform="translate(0, 6.5)" filter="url(#map-plateau-shadow)">
                {regions.map((region) => (
                  <path
                    key={`wall-deep-${region.key}`}
                    d={region.dPath}
                    fill={isDark ? "#07090D" : "#261F38"}
                    stroke={isDark ? "#07090D" : "#261F38"}
                    strokeWidth={1.2}
                  />
                ))}
              </g>
              <g transform="translate(0, 2.5)">
                {regions.map((region) => (
                  <path
                    key={`wall-mid-${region.key}`}
                    d={region.dPath}
                    fill={isDark ? "#0D1017" : "#3B3252"}
                    stroke={isDark ? "#0D1017" : "#3B3252"}
                    strokeWidth={0.9}
                  />
                ))}
              </g>
            </g>

            {/* BASE REGION TILES (Lifted cleanly above plateau wall + distinct color + hardcoded labels + mini land icons) */}
            <g transform={`translate(0, ${baseTileLiftY})`}>
              {regions.map((region, idx) => {
                const isElevated = region.key === activeElevatedKey;
                const isPermanentRaised = !selectedProvince && region.hasPlaces;
                const clickable = canDrillIntoProvince(region);
                const showInlineLabel =
                  !isElevated &&
                  !isPermanentRaised &&
                  !Number.isNaN(region.centroid[0]) &&
                  !Number.isNaN(region.centroid[1]) &&
                  (selectedProvince
                    ? region.boxWidth >= 20 && region.boxHeight >= 13
                    : region.boxWidth >= 32 && region.boxHeight >= 20);
                const showLandDecor =
                  !isElevated &&
                  !region.hasPlaces &&
                  !Number.isNaN(region.centroid[0]) &&
                  !Number.isNaN(region.centroid[1]) &&
                  region.boxWidth >= 34 &&
                  region.boxHeight >= 26 &&
                  idx % 2 === 0;
                const decorKind = ((idx + region.code.length) % 5) as 0 | 1 | 2 | 3 | 4;

                return (
                  <g
                    key={region.key}
                    className={clickable ? "cursor-pointer" : "cursor-default"}
                    onPointerEnter={() => {
                      setHoveredKey(region.key);
                      playEarthShiftSound("hover");
                    }}
                    onPointerLeave={() => {
                      setHoveredKey((prev) =>
                        prev === region.key ? null : prev
                      );
                      endHold();
                    }}
                    onPointerDown={() => startHold(region)}
                    onPointerUp={endHold}
                    onClick={() => {
                      if (dragSuppressClickRef.current) return;
                      if (longPressFiredRef.current) {
                        longPressFiredRef.current = false;
                        return;
                      }
                      if (canDrillIntoProvince(region)) {
                        playEarthShiftSound("thud");
                        setSelectedProvince({
                          code: region.code,
                          label: region.label,
                        });
                        setHoveredKey(null);
                        setPressedKey(null);
                      }
                    }}
                  >
                    {isDark && region.hasPlaces ? (
                      <>
                        <path
                          d={region.dPath}
                          fill={region.fill}
                          fillOpacity={0.96}
                          stroke="#FF2A1A"
                          strokeWidth={3.4}
                          strokeLinejoin="round"
                          filter="url(#dark-neon-red-glow)"
                        />
                        <path
                          d={region.dPath}
                          fill="none"
                          stroke="#FF4D26"
                          strokeWidth={1.8}
                          strokeLinejoin="round"
                          pointerEvents="none"
                        />
                        <path
                          d={region.dPath}
                          fill="none"
                          stroke="#FFD6C2"
                          strokeWidth={0.75}
                          strokeOpacity={0.95}
                          strokeLinejoin="round"
                          pointerEvents="none"
                        />
                      </>
                    ) : (
                      <path
                        d={region.dPath}
                        fill={region.fill}
                        fillOpacity={region.hasPlaces ? 0.98 : isDark ? 0.96 : 0.9}
                        stroke={
                          isDark
                            ? "rgba(255,255,255,0.12)"
                            : region.hasPlaces
                            ? "#FFFFFF"
                            : "rgba(255,255,255,0.52)"
                        }
                        strokeWidth={region.hasPlaces ? 1.8 : isDark ? 0.75 : 0.9}
                      />
                    )}
                    {region.hasPlaces && !isDark && (
                      <path
                        d={region.dPath}
                        fill="url(#map-pastel-dots)"
                        pointerEvents="none"
                      />
                    )}
                    {showLandDecor && !isDark && (
                      <SvgMiniLandDecor
                        kind={decorKind}
                        x={region.centroid[0]}
                        y={region.centroid[1] + (showInlineLabel ? -10 : 0)}
                      />
                    )}
                    {showInlineLabel && (
                      <text
                        x={region.centroid[0]}
                        y={region.centroid[1] + (showLandDecor ? 3 : 0)}
                        textAnchor="middle"
                        dominantBaseline="central"
                        fontSize={selectedProvince ? 7.5 : 6.8}
                        fontWeight="700"
                        fill={
                          isDark
                            ? region.hasPlaces
                              ? "#FFFFFF"
                              : "#64748B"
                            : region.hasPlaces
                            ? "#4A3B52"
                            : "#F8FAFC"
                        }
                        stroke={
                          isDark
                            ? region.hasPlaces
                              ? "rgba(10,16,28,0.92)"
                              : "rgba(10,12,17,0.9)"
                            : region.hasPlaces
                            ? "rgba(255,255,255,0.92)"
                            : "rgba(35,38,58,0.85)"
                        }
                        strokeWidth={2.4}
                        style={{ paintOrder: "stroke", pointerEvents: "none" }}
                      >
                        {region.shortLabel}
                      </text>
                    )}
                  </g>
                );
              })}
            </g>

            {/* PERMANENTLY RAISED 3D IN-TRIP PROVINCES (Layer 1 — sits higher above base plateau) */}
            {inTripRaisedRegions.map((region, idx) => {
              if (region.key === activeElevatedKey) return null;
              const [cx, cy] = region.centroid;
              if (Number.isNaN(cx) || Number.isNaN(cy)) return null;
              const decorKind = (idx % 2 === 0 ? 2 : 3) as 2 | 3;
              return (
                <g key={`raised-trip-${region.key}`} className="pointer-events-none">
                  <g
                    transform={`translate(${cx}, ${cy + baseTileLiftY + 1}) scale(${inTripBaseScale}) translate(${-cx}, ${-cy})`}
                    filter="url(#tile-intrip-shadow)"
                  >
                    <path
                      d={region.dPath}
                      fill={isDark ? "#05070B" : "#3B2B4B"}
                      fillOpacity={0.48}
                      stroke={isDark ? "#05070B" : "#3B2B4B"}
                      strokeWidth={1.9}
                    />
                  </g>
                  <g
                    transform={`translate(${cx}, ${cy + inTripBaseLiftY}) scale(${inTripBaseScale}) translate(${-cx}, ${-cy})`}
                  >
                    {isDark ? (
                      <>
                        <path
                          d={region.dPath}
                          fill={region.fill}
                          fillOpacity={0.96}
                          stroke="#FF2A1A"
                          strokeWidth={4.2}
                          strokeLinejoin="round"
                          filter="url(#dark-neon-red-glow)"
                        />
                        <path
                          d={region.dPath}
                          fill="none"
                          stroke="#FF5226"
                          strokeWidth={2.2}
                          strokeLinejoin="round"
                        />
                        <path
                          d={region.dPath}
                          fill="none"
                          stroke="#FFE0CE"
                          strokeWidth={0.9}
                          strokeLinejoin="round"
                        />
                      </>
                    ) : (
                      <path
                        d={region.dPath}
                        fill={region.fill}
                        fillOpacity={1}
                        stroke="#FFFFFF"
                        strokeWidth={2.2}
                      />
                    )}
                    {!isDark && <path d={region.dPath} fill="url(#map-pastel-dots)" />}
                    {!isDark && <SvgMiniLandDecor kind={decorKind} x={cx - 19} y={cy + 8} />}
                    <text
                      x={cx}
                      y={cy + 20}
                      textAnchor="middle"
                      dominantBaseline="central"
                      fontSize={7.2}
                      fontWeight="800"
                      fill={isDark ? "#FFFFFF" : "#4A3B52"}
                      stroke={isDark ? "rgba(10,16,28,0.94)" : "rgba(255,255,255,0.96)"}
                      strokeWidth={2.6}
                      style={{ paintOrder: "stroke" }}
                    >
                      {region.shortLabel}
                    </text>
                  </g>
                </g>
              );
            })}

            {/* ACTIVE HIGHEST 3D EXTRUDED TILE OVERLAY (Hover / Press-Hold / Pinned Place Selection) */}
            {activeElevatedRegion &&
              !Number.isNaN(activeElevatedRegion.centroid[0]) &&
              !Number.isNaN(activeElevatedRegion.centroid[1]) &&
              (() => {
                const [cx, cy] = activeElevatedRegion.centroid;
                const isPinnedHighlight =
                  pinnedRegionKey === activeElevatedRegion.key &&
                  !hoveredKey &&
                  !pressedKey;
                return (
                  <g className="pointer-events-none">
                    <g
                      transform={`translate(${cx}, ${cy + baseTileLiftY + 1}) scale(${activeScale}) translate(${-cx}, ${-cy})`}
                      filter="url(#tile-extrude-shadow)"
                    >
                      <path
                        d={activeElevatedRegion.dPath}
                        fill={isDark ? "#05070B" : "#2A2036"}
                        fillOpacity={0.6}
                        stroke={isDark ? "#05070B" : "#2A2036"}
                        strokeWidth={2.6}
                      />
                    </g>

                    <g
                      transform={`translate(${cx}, ${cy + activeLiftY}) scale(${activeScale}) translate(${-cx}, ${-cy})`}
                      style={{
                        transition:
                          "transform 160ms cubic-bezier(0.22, 1.4, 0.36, 1)",
                      }}
                    >
                      {isDark && activeElevatedRegion.hasPlaces ? (
                        <>
                          <path
                            d={activeElevatedRegion.dPath}
                            fill={activeElevatedRegion.fill}
                            fillOpacity={0.98}
                            stroke="#FF2A1A"
                            strokeWidth={4.8}
                            strokeLinejoin="round"
                            filter="url(#dark-neon-red-glow)"
                          />
                          <path
                            d={activeElevatedRegion.dPath}
                            fill="none"
                            stroke="#FF5226"
                            strokeWidth={2.4}
                            strokeLinejoin="round"
                          />
                          <path
                            d={activeElevatedRegion.dPath}
                            fill="none"
                            stroke="#FFE6D6"
                            strokeWidth={1}
                            strokeLinejoin="round"
                          />
                        </>
                      ) : (
                        <path
                          d={activeElevatedRegion.dPath}
                          fill={activeElevatedRegion.fill}
                          fillOpacity={1}
                          stroke={
                            isPinnedHighlight
                              ? isDark
                                ? "#94A3B8"
                                : "#FFD166"
                              : isDark
                              ? "#94A3B8"
                              : "#FFFFFF"
                          }
                          strokeWidth={isPinnedHighlight ? 3.2 : 2.6}
                        />
                      )}
                      <text
                        x={cx}
                        y={
                          cy +
                          (activeElevatedRegion.hasPlaces && !selectedProvince
                            ? 21
                            : 0)
                        }
                        textAnchor="middle"
                        dominantBaseline="central"
                        fontSize={9}
                        fontWeight="800"
                        fill={
                          isDark
                            ? "#FFFFFF"
                            : activeElevatedRegion.hasPlaces
                            ? "#4A3B52"
                            : "#FFFFFF"
                        }
                        stroke={
                          isDark
                            ? "rgba(10,16,28,0.94)"
                            : activeElevatedRegion.hasPlaces
                            ? "rgba(255,255,255,0.96)"
                            : "rgba(32,34,54,0.94)"
                        }
                        strokeWidth={3.2}
                        style={{ paintOrder: "stroke" }}
                      >
                        {activeElevatedRegion.shortLabel}
                      </text>
                    </g>
                  </g>
                );
              })()}

            {/* Travel route dashed pastel trails between trip stops */}
            {travelRoutePaths.length > 0 && (
              <g className="pointer-events-none">
                {travelRoutePaths.map((seg, i) => (
                  <g key={`route-${i}`}>
                    <path
                      d={seg.d}
                      fill="none"
                      stroke="#FFFFFF"
                      strokeWidth={recapMode ? 5.6 : 4.2}
                      strokeLinecap="round"
                      opacity={recapMode ? 0.92 : 0.75}
                    />
                    <path
                      d={seg.d}
                      fill="none"
                      stroke={isDark ? "#E2E8F0" : recapMode ? "#F59E0B" : "#FF5D8F"}
                      strokeWidth={recapMode ? 3 : 2.2}
                      strokeDasharray={recapMode ? "7 5" : "6 5"}
                      strokeLinecap="round"
                      opacity={recapMode ? 0.95 : 0.85}
                    />
                    <circle
                      cx={seg.mid[0]}
                      cy={seg.mid[1]}
                      r={recapMode ? 4.4 : 3.2}
                      fill={isDark ? "#94A3B8" : recapMode ? "#FF5D8F" : "#FFD166"}
                      stroke={isDark ? "#0F1116" : "#FFFFFF"}
                      strokeWidth={1.4}
                    />
                  </g>
                ))}
              </g>
            )}

            {/* LAYER 1 BADGES: Cute Icons on Provinces with Places */}
            {!selectedProvince &&
              regions.map((region, idx) => {
                const matched = region.matchedPlaces;
                if (!matched || matched.length === 0) return null;

                const [cx, cy] = region.centroid;
                if (Number.isNaN(cx) || Number.isNaN(cy)) return null;

                const iconPlace = matched.find((p) => p.iconUrl) || matched[0];
                const topCategory = PLACE_CATEGORIES[iconPlace.category];
                const clipId = `prov-icon-${region.code}-${idx}`.replace(
                  /[^a-zA-Z0-9_-]/g,
                  "_"
                );
                const liftOffset =
                  region.key === activeElevatedKey
                    ? activeLiftY
                    : inTripBaseLiftY;
                const provincePhotoCount =
                  recapMode && recapPhotoCountByPlace
                    ? matched.reduce(
                        (sum, p) => sum + (recapPhotoCountByPlace[p.id] || 0),
                        0
                      )
                    : 0;

                return (
                  <g
                    key={`badge-${region.key}`}
                    transform={`translate(${cx}, ${cy + liftOffset})`}
                    className={
                      canDrillIntoProvince(region) ? "cursor-pointer" : "cursor-default"
                    }
                    style={{
                      transition:
                        "transform 160ms cubic-bezier(0.22, 1.4, 0.36, 1)",
                    }}
                    onPointerEnter={() => {
                      setHoveredKey(region.key);
                      playEarthShiftSound("hover");
                    }}
                    onPointerLeave={() => {
                      setHoveredKey((prev) =>
                        prev === region.key ? null : prev
                      );
                      endHold();
                    }}
                    onPointerDown={() => startHold(region)}
                    onPointerUp={endHold}
                    onClick={() => {
                      if (dragSuppressClickRef.current) return;
                      if (longPressFiredRef.current) {
                        longPressFiredRef.current = false;
                        return;
                      }
                      if (canDrillIntoProvince(region)) {
                        playEarthShiftSound("thud");
                        setSelectedProvince({
                          code: region.code,
                          label: region.label,
                        });
                        setHoveredKey(null);
                      }
                    }}
                  >
                    <circle
                      r={16}
                      fill="#FFFFFF"
                      stroke={topCategory.borderHex}
                      strokeWidth={2.5}
                      filter="url(#pin-soft-shadow)"
                    />
                    {!failedThumbIds[iconPlace.id] && getPlacePhotoSrc(iconPlace) ? (
                      <>
                        <defs>
                          <clipPath id={clipId}>
                            <circle cx={0} cy={0} r={14} />
                          </clipPath>
                        </defs>
                        <image
                          href={getPlacePhotoSrc(iconPlace)}
                          x={-14}
                          y={-14}
                          width={28}
                          height={28}
                          clipPath={`url(#${clipId})`}
                          preserveAspectRatio="xMidYMid slice"
                          onError={() =>
                            setFailedThumbIds((prev) => ({ ...prev, [iconPlace.id]: true }))
                          }
                        />
                      </>
                    ) : (
                      <text
                        textAnchor="middle"
                        dominantBaseline="central"
                        y={-1}
                        fontSize="14"
                      >
                        {iconPlace.customEmoji || topCategory.emoji}
                      </text>
                    )}
                    <g transform="translate(11, 11)">
                      <circle
                        r={6.5}
                        fill="#FFFFFF"
                        stroke={topCategory.borderHex}
                        strokeWidth={1.5}
                      />
                      <text
                        textAnchor="middle"
                        dominantBaseline="central"
                        y={0.5}
                        fontSize="8.5"
                      >
                        {iconPlace.customEmoji || topCategory.emoji}
                      </text>
                    </g>
                    <g transform="translate(11, -12)">
                      <circle
                        r={8.5}
                        fill="#FF5D8F"
                        stroke="#FFFFFF"
                        strokeWidth={1.5}
                      />
                      <text
                        textAnchor="middle"
                        dominantBaseline="central"
                        fill="#FFFFFF"
                        fontSize="9"
                        fontWeight="bold"
                      >
                        {matched.length}
                      </text>
                    </g>
                    {provincePhotoCount > 0 && (
                      <g transform="translate(0, 23)">
                        <rect
                          x={-19}
                          y={-7.5}
                          width={38}
                          height={15}
                          rx={7.5}
                          fill="#FFF9E6"
                          stroke="#F59E0B"
                          strokeWidth={1.4}
                        />
                        <text
                          textAnchor="middle"
                          dominantBaseline="central"
                          fill="#92400E"
                          fontSize="8.5"
                          fontWeight="800"
                        >
                          📷 {provincePhotoCount}
                        </text>
                      </g>
                    )}
                  </g>
                );
              })}

            {/* LAYER 2 (OR WORLD FALLBACK) PLACE PINS */}
            {(selectedProvince || activeCountry === "OTHER") &&
              (() => {
                const layerPlaces = selectedProvince
                  ? provincePlaces
                  : countryPlaces;
                const plannedOrderMap = new Map<
                  string,
                  { order: number; dayNumber: number }
                >();
                if (selectedProvince) {
                  layerPlaces
                    .filter((p) => p.dayNumber !== null)
                    .sort(
                      (a, b) =>
                        (a.dayNumber ?? 999) - (b.dayNumber ?? 999) ||
                        (a.startTime || "99:99").localeCompare(
                          b.startTime || "99:99"
                        ) ||
                        (a.createdAt || "").localeCompare(b.createdAt || "")
                    )
                    .forEach((p, idx) => {
                      plannedOrderMap.set(p.id, {
                        order: idx + 1,
                        dayNumber: p.dayNumber!,
                      });
                    });
                }

                return layerPlaces.map((place, i) => {
                  const orderInfo = plannedOrderMap.get(place.id);
                  const pt = projection([place.lng, place.lat]);
                  if (!pt) return null;
                  const cat = PLACE_CATEGORIES[place.category];
                  const isSelected = selectedPlaceId === place.id;
                  const offsetX = (i % 3) * 3 - 3;
                  const offsetY = Math.floor(i / 3) * 3 - 2;
                  const pinClipId = `pin-icon-${place.id}`.replace(
                    /[^a-zA-Z0-9_-]/g,
                    "_"
                  );
                  const displayEmoji = place.customEmoji || cat.emoji;

                  const parentRegion = regions.find(
                    (r) =>
                      r.matchedPlaces.some((p) => p.id === place.id) ||
                      r.code === place.districtId ||
                      r.label === place.districtName ||
                      (activeCountry === "OTHER" &&
                        r.code.toLowerCase() === place.countryName.toLowerCase())
                  );
                  const pinLiftY =
                    (parentRegion && parentRegion.key === activeElevatedKey) ||
                    isSelected
                      ? activeLiftY
                      : baseTileLiftY;
                  const placePhotoCount =
                    recapMode && recapPhotoCountByPlace
                      ? recapPhotoCountByPlace[place.id] || 0
                      : 0;

                  return (
                    <g
                      key={place.id}
                      transform={`translate(${pt[0] + offsetX}, ${
                        pt[1] + offsetY + pinLiftY
                      })`}
                      className="cursor-pointer"
                      style={{
                        transition:
                          "transform 160ms cubic-bezier(0.22, 1.4, 0.36, 1)",
                      }}
                      filter="url(#pin-soft-shadow)"
                      onPointerEnter={() => {
                        if (parentRegion) setHoveredKey(parentRegion.key);
                        playEarthShiftSound("hover");
                      }}
                      onPointerLeave={() => {
                        setHoveredKey(null);
                      }}
                      onPointerDown={(e) => {
                        e.stopPropagation();
                        playEarthShiftSound("thud");
                        if (parentRegion) {
                          setPressedKey(parentRegion.key);
                        }
                      }}
                      onPointerUp={(e) => {
                        e.stopPropagation();
                        endHold();
                      }}
                      onClick={(e) => {
                        e.stopPropagation();
                        if (dragSuppressClickRef.current) return;
                        playEarthShiftSound("thud");
                        onSelectPlace(place.id);
                      }}
                    >
                      {isSelected && (
                        <circle
                          r={23}
                          fill="none"
                          stroke={isDark ? "#FF4D26" : "#FF5D8F"}
                          strokeWidth={isDark ? 2 : 3}
                          strokeDasharray="4 3"
                        />
                      )}
                      {isDark ? (
                        <circle
                          cx={0}
                          cy={-18}
                          r={12}
                          fill="#1C2029"
                          stroke={isSelected ? "#FFFFFF" : "rgba(255,255,255,0.45)"}
                          strokeWidth={isSelected ? 2.4 : 1.5}
                        />
                      ) : (
                        <>
                          <path
                            d="M0 0 C-10 -12 -15 -22 0 -30 C15 -22 10 -12 0 0 Z"
                            fill={cat.pinBg}
                            stroke="#FFFFFF"
                            strokeWidth={2.5}
                          />
                          <circle cx={0} cy={-18} r={9.5} fill="#FFFFFF" />
                        </>
                      )}
                      {!failedThumbIds[place.id] && getPlacePhotoSrc(place) ? (
                        <>
                          <defs>
                            <clipPath id={pinClipId}>
                              <circle cx={0} cy={-18} r={8.5} />
                            </clipPath>
                          </defs>
                          <image
                            href={getPlacePhotoSrc(place)}
                            x={-8.5}
                            y={-26.5}
                            width={17}
                            height={17}
                            clipPath={`url(#${pinClipId})`}
                            preserveAspectRatio="xMidYMid slice"
                            onError={() =>
                              setFailedThumbIds((prev) => ({ ...prev, [place.id]: true }))
                            }
                          />
                        </>
                      ) : (
                        <text
                          x={0}
                          y={-17}
                          textAnchor="middle"
                          dominantBaseline="central"
                          fontSize="12"
                        >
                          {displayEmoji}
                        </text>
                      )}
                      <g transform="translate(7.5, -10.5)">
                        <circle
                          r={5.5}
                          fill="#FFFFFF"
                          stroke={cat.borderHex}
                          strokeWidth={1.3}
                        />
                        <text
                          textAnchor="middle"
                          dominantBaseline="central"
                          y={0.5}
                          fontSize="7.5"
                        >
                          {displayEmoji}
                        </text>
                      </g>
                      {orderInfo && (
                        <g transform="translate(-8.5, -26.5)">
                          <circle
                            r={6.2}
                            fill={
                              DAY_BADGE_COLORS[
                                Math.max(0, orderInfo.dayNumber - 1) %
                                  DAY_BADGE_COLORS.length
                              ]
                            }
                            stroke="#FFFFFF"
                            strokeWidth={1.5}
                          />
                          <text
                            textAnchor="middle"
                            dominantBaseline="central"
                            y={0.5}
                            fill="#FFFFFF"
                            fontSize="7.5"
                            fontWeight="800"
                          >
                            {orderInfo.order}
                          </text>
                        </g>
                      )}
                      {placePhotoCount > 0 && (
                        <g transform="translate(12, -26)">
                          <rect
                            x={-13}
                            y={-7}
                            width={26}
                            height={14}
                            rx={7}
                            fill="#FFF9E6"
                            stroke="#F59E0B"
                            strokeWidth={1.3}
                          />
                          <text
                            textAnchor="middle"
                            dominantBaseline="central"
                            fill="#92400E"
                            fontSize="8"
                            fontWeight="800"
                          >
                            📷{placePhotoCount}
                          </text>
                        </g>
                      )}
                    </g>
                  );
                });
              })()}
          </svg>
        )}

        {/* Map Legend + Strictly ONLY + and - Zoom Buttons (10% step each) */}
        <div className="absolute bottom-2.5 left-2.5 right-2.5 z-[2] flex items-end justify-between gap-2 pointer-events-none">
          <div className="pointer-events-auto flex items-center gap-2.5 bg-white/95 px-3 py-1.5 rounded-full border border-[#F0D9E8] text-[11px] font-semibold shadow-sm">
            <span className="flex items-center gap-1">
              <span
                className={
                  isDark
                    ? "w-3 h-3 rounded-full bg-[#2D1017] inline-block border-[1.5px] border-[#FF4D26] shadow-[0_0_8px_rgba(255,42,26,0.9)]"
                    : "w-3 h-3 rounded-full bg-gradient-to-r from-[#FFB5CC] via-[#FFE699] to-[#A8DCFF] inline-block border border-white"
                }
              />
              พื้นที่ในทริป
            </span>
            <span className="flex items-center gap-1">
              <span
                className={
                  isDark
                    ? "w-3 h-3 rounded-full bg-[#12151B] inline-block border border-white/25"
                    : "w-3 h-3 rounded-full bg-gradient-to-r from-[#4A4E69] to-[#635F7E] inline-block border border-[#2D3047]"
                }
              />
              ยังไม่ไป
            </span>
          </div>

          <div className="pointer-events-auto flex flex-col gap-1.5">
            <button
              type="button"
              data-ui-sound="add"
              onClick={() => handleZoomStep(ZOOM_STEP)}
              disabled={zoom >= ZOOM_MAX}
              aria-label="ซูมเข้า"
              className="cartoon-btn w-8 h-8 rounded-full bg-white border-2 border-[#BCE0FD] shadow-[0_2px_0_#7CC6FE] text-[#075985] flex items-center justify-center cursor-pointer disabled:opacity-45"
            >
              <Plus className="w-4 h-4" />
            </button>
            <button
              type="button"
              onClick={() => handleZoomStep(-ZOOM_STEP)}
              disabled={zoom <= ZOOM_MIN}
              aria-label="ซูมออก"
              className="cartoon-btn w-8 h-8 rounded-full bg-white border-2 border-[#BCE0FD] shadow-[0_2px_0_#7CC6FE] text-[#075985] flex items-center justify-center cursor-pointer disabled:opacity-45"
            >
              <Minus className="w-4 h-4" />
            </button>
          </div>
        </div>
      </div>
    </div>
  );
});
