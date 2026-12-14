"use client";

import React, { memo, useEffect, useMemo, useRef, useState } from "react";
import { geoMercator, geoNaturalEarth1, geoPath } from "d3-geo";
import { feature } from "topojson-client";
import type { Topology } from "topojson-specification";
import type { Feature, FeatureCollection, Geometry } from "geojson";
import { ArrowLeft, Sparkles } from "lucide-react";
import { CloudMascot } from "@/components/cartoon/Mascots";
import {
  CartoonBalloon,
  CartoonBird,
  CartoonMountain,
  CartoonSailboat,
  CartoonSun,
  CartoonTree,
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
import { playEarthShiftSound } from "@/lib/utils/map-sound";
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
}: PastelTripMapProps) {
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

  const setSelectedProvince = (prov: MapSelectedProvince | null) => {
    setSelectedProvinceState(
      prov ? { country: activeCountry, code: prov.code, label: prov.label } : null
    );
    onProvinceChange?.(prov);
  };

  const selectCountry = (code: string) => {
    setInternalCountry(code);
    onCountryChange?.(code);
    setSelectedProvince(null);
    setHoveredKey(null);
    setPressedKey(null);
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
  const [pressedKey, setPressedKey] = useState<string | null>(null);
  const holdTimerRef = useRef<number | null>(null);
  const longPressFiredRef = useRef(false);

  // Release held state if pointer leaves window / cancels anywhere
  useEffect(() => {
    const clearPress = () => {
      if (holdTimerRef.current) {
        window.clearTimeout(holdTimerRef.current);
        holdTimerRef.current = null;
      }
      setPressedKey(null);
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
            fill: getDistinctRegionColor(code || rawLabel, idx, hasPlaces),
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
          fill: getDistinctRegionColor(code || rawLabel, idx, hasPlaces),
          hasPlaces,
          matchedPlaces: matched,
        };
      }
    );
  }, [
    activeCountry,
    computedFeatures,
    placesByProvince,
    provincePlaces,
    selectedProvince,
    visitedDistrictKeys,
  ]);

  // Regions in Layer 1 that have places permanently protrude slightly in 3D!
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

  const isPressedLift = Boolean(pressedKey && pressedKey === activeElevatedKey);
  const activeLiftY = isPressedLift ? -12.5 : -9;
  const activeScale = isPressedLift ? 1.06 : 1.042;
  const inTripBaseLiftY = -4.5;
  const inTripBaseScale = 1.018;

  return (
    <div className="cartoon-card p-3 sm:p-4 flex flex-col h-full bg-gradient-to-b from-[#E6F4FF]/90 via-[#FFF9F0]/95 to-[#FFEBF3]/80">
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
      <div className="relative flex-1 min-h-[340px] sm:min-h-[430px] rounded-2xl border-2 border-[#BCE0FD] bg-gradient-to-br from-[#D8F0FF] via-[#EFF9FF] to-[#FFF6FB] overflow-hidden shadow-inner">
        {/* Decorative Animated Cartoon Scenery (Clouds, Sun, Birds, Mountains, Balloon, Trees, Boat) */}
        <div className="pointer-events-none absolute top-2.5 left-2.5 flex items-center gap-1 opacity-90">
          <CloudMascot className="w-12 h-8" />
          <CartoonBird className="w-7 h-6 animate-fly-plane -mt-3" color="#FFD166" />
        </div>
        <div className="pointer-events-none absolute top-2.5 right-3 flex items-center gap-1.5 opacity-95">
          <CartoonBird className="w-6 h-5 animate-bounce-soft mt-2" color="#FFB5CC" />
          <CartoonSun className="w-10 h-10 animate-wiggle-cute" />
        </div>
        <div className="pointer-events-none absolute top-20 left-3 opacity-80 animate-bounce-soft">
          <CartoonBalloon className="w-8 h-10" />
        </div>
        <div className="pointer-events-none absolute top-24 right-2.5 opacity-75 animate-float-cloud">
          <CloudMascot className="w-10 h-7" />
        </div>
        <div className="pointer-events-none absolute bottom-11 left-2.5 flex items-end gap-0.5 opacity-90">
          <CartoonMountain className="w-14 h-11" />
          <CartoonTree className="w-6 h-8 -ml-2 animate-wiggle-cute" />
        </div>
        <div className="pointer-events-none absolute bottom-11 right-2.5 flex items-end gap-1 opacity-90">
          <CartoonBird className="w-6 h-5 animate-fly-plane mb-4" color="#A8DCFF" />
          <CartoonSailboat className="w-11 h-10 animate-float-cloud" />
        </div>

        {loading && (
          <div className="absolute inset-0 z-20 flex flex-col items-center justify-center bg-white/75">
            <div className="text-3xl">🗺️✨</div>
            <p className="text-xs font-bold text-[#6E5A78] mt-1">
              กำลังวาดแผนที่พาสเทล...
            </p>
          </div>
        )}

        {pathGen && projection && (
          <svg
            viewBox="0 0 600 620"
            className="w-full h-full select-none relative z-[1]"
            style={{ touchAction: "manipulation" }}
            role="img"
            aria-label="Interactive Pastel Travel Map"
          >
            <defs>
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
                  dy="4.5"
                  stdDeviation="2.6"
                  floodColor="#3F2E56"
                  floodOpacity="0.34"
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
                  dy="9"
                  stdDeviation="4.8"
                  floodColor="#2D2338"
                  floodOpacity="0.48"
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
                  floodOpacity="0.32"
                />
              </filter>
            </defs>

            {/* BASE REGION TILES (Distinct color per cell + hit targets + hardcoded labels) */}
            <g>
              {regions.map((region) => {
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
                    <path
                      d={region.dPath}
                      fill={region.fill}
                      fillOpacity={region.hasPlaces ? 0.96 : 0.86}
                      stroke={
                        region.hasPlaces ? "#FFFFFF" : "rgba(255,255,255,0.45)"
                      }
                      strokeWidth={region.hasPlaces ? 1.5 : 0.85}
                    />
                    {showInlineLabel && (
                      <text
                        x={region.centroid[0]}
                        y={region.centroid[1]}
                        textAnchor="middle"
                        dominantBaseline="central"
                        fontSize={selectedProvince ? 7.5 : 6.8}
                        fontWeight="700"
                        fill={region.hasPlaces ? "#4A3B52" : "#F8FAFC"}
                        stroke={
                          region.hasPlaces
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

            {/* PERMANENTLY RAISED 3D IN-TRIP PROVINCES (Layer 1) */}
            {inTripRaisedRegions.map((region) => {
              if (region.key === activeElevatedKey) return null;
              const [cx, cy] = region.centroid;
              if (Number.isNaN(cx) || Number.isNaN(cy)) return null;
              return (
                <g key={`raised-trip-${region.key}`} className="pointer-events-none">
                  <g
                    transform={`translate(${cx}, ${cy + 0.5}) scale(${inTripBaseScale}) translate(${-cx}, ${-cy})`}
                    filter="url(#tile-intrip-shadow)"
                  >
                    <path
                      d={region.dPath}
                      fill="#3B2B4B"
                      fillOpacity={0.42}
                      stroke="#3B2B4B"
                      strokeWidth={1.8}
                    />
                  </g>
                  <g
                    transform={`translate(${cx}, ${cy + inTripBaseLiftY}) scale(${inTripBaseScale}) translate(${-cx}, ${-cy})`}
                  >
                    <path
                      d={region.dPath}
                      fill={region.fill}
                      fillOpacity={0.99}
                      stroke="#FFFFFF"
                      strokeWidth={2.1}
                    />
                    <text
                      x={cx}
                      y={cy + 20}
                      textAnchor="middle"
                      dominantBaseline="central"
                      fontSize={7.2}
                      fontWeight="800"
                      fill="#4A3B52"
                      stroke="rgba(255,255,255,0.95)"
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
                    {/* 3D dark plinth beneath raised land */}
                    <g
                      transform={`translate(${cx}, ${cy + 1}) scale(${activeScale}) translate(${-cx}, ${-cy})`}
                      filter="url(#tile-extrude-shadow)"
                    >
                      <path
                        d={activeElevatedRegion.dPath}
                        fill="#2A2036"
                        fillOpacity={0.58}
                        stroke="#2A2036"
                        strokeWidth={2.5}
                      />
                    </g>

                    {/* Elevated landmass tile */}
                    <g
                      transform={`translate(${cx}, ${cy + activeLiftY}) scale(${activeScale}) translate(${-cx}, ${-cy})`}
                      style={{
                        transition:
                          "transform 160ms cubic-bezier(0.22, 1.4, 0.36, 1)",
                      }}
                    >
                      <path
                        d={activeElevatedRegion.dPath}
                        fill={activeElevatedRegion.fill}
                        fillOpacity={1}
                        stroke={isPinnedHighlight ? "#FFD166" : "#FFFFFF"}
                        strokeWidth={isPinnedHighlight ? 3.2 : 2.6}
                      />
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
                        fill={activeElevatedRegion.hasPlaces ? "#4A3B52" : "#FFFFFF"}
                        stroke={
                          activeElevatedRegion.hasPlaces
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
                    {iconPlace.iconUrl ? (
                      <>
                        <defs>
                          <clipPath id={clipId}>
                            <circle cx={0} cy={0} r={14} />
                          </clipPath>
                        </defs>
                        <image
                          href={iconPlace.iconUrl}
                          x={-14}
                          y={-14}
                          width={28}
                          height={28}
                          clipPath={`url(#${clipId})`}
                          preserveAspectRatio="xMidYMid slice"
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
                  </g>
                );
              })}

            {/* LAYER 2 (OR WORLD FALLBACK) PLACE PINS */}
            {(selectedProvince || activeCountry === "OTHER") &&
              (selectedProvince ? provincePlaces : countryPlaces).map(
                (place, i) => {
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
                        playEarthShiftSound("thud");
                        onSelectPlace(place.id);
                      }}
                    >
                      {isSelected && (
                        <circle
                          r={23}
                          fill="none"
                          stroke="#FF5D8F"
                          strokeWidth={3}
                          strokeDasharray="4 3"
                        />
                      )}
                      <path
                        d="M0 0 C-10 -12 -15 -22 0 -30 C15 -22 10 -12 0 0 Z"
                        fill={cat.pinBg}
                        stroke="#FFFFFF"
                        strokeWidth={2.5}
                      />
                      <circle cx={0} cy={-18} r={9.5} fill="#FFFFFF" />
                      {place.iconUrl ? (
                        <>
                          <defs>
                            <clipPath id={pinClipId}>
                              <circle cx={0} cy={-18} r={8.5} />
                            </clipPath>
                          </defs>
                          <image
                            href={place.iconUrl}
                            x={-8.5}
                            y={-26.5}
                            width={17}
                            height={17}
                            clipPath={`url(#${pinClipId})`}
                            preserveAspectRatio="xMidYMid slice"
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
                    </g>
                  );
                }
              )}
          </svg>
        )}

        {/* Map Legend (Sound always active — toggle removed as requested) */}
        <div className="absolute bottom-2.5 left-2.5 right-2.5 z-[2] flex flex-wrap items-center justify-between gap-2 pointer-events-none">
          <div className="pointer-events-auto flex items-center gap-2.5 bg-white/95 px-3 py-1.5 rounded-full border border-[#F0D9E8] text-[11px] font-semibold shadow-sm">
            <span className="flex items-center gap-1">
              <span className="w-3 h-3 rounded-full bg-gradient-to-r from-[#FFB5CC] via-[#FFE699] to-[#A8DCFF] inline-block border border-white" />
              พื้นที่ในทริป
            </span>
            <span className="flex items-center gap-1">
              <span className="w-3 h-3 rounded-full bg-gradient-to-r from-[#4A4E69] to-[#635F7E] inline-block border border-[#2D3047]" />
              ยังไม่ไป
            </span>
          </div>
        </div>
      </div>
    </div>
  );
});
