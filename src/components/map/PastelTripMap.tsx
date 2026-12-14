"use client";

import React, { memo, useEffect, useMemo, useState } from "react";
import { geoMercator, geoNaturalEarth1, geoPath } from "d3-geo";
import { feature } from "topojson-client";
import type { Topology } from "topojson-specification";
import type { Feature, FeatureCollection, Geometry } from "geojson";
import { ArrowLeft, Sparkles } from "lucide-react";
import {
  MAP_PASTEL_PALETTE,
  PLACE_CATEGORIES,
  UNVISITED_MAP_FILL,
  UNVISITED_MAP_STROKE,
} from "@/lib/constants/categories";
import { safeDecodeText } from "@/lib/utils/decode-text";
import type { Place } from "@/types/trip";

interface PastelTripMapProps {
  places: Place[];
  tripCountries: string[];
  selectedPlaceId: string | null;
  onSelectPlace: (placeId: string) => void;
}

type MapProps = Record<string, unknown>;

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
): { code: string; label: string } {
  if (country === "TH") {
    return {
      code: String(props.pro_code || ""),
      label: String(props.pro_th || props.pro_en || ""),
    };
  }
  if (country === "JP") {
    const idStr = String(props.id || "").padStart(2, "0");
    return {
      code: idStr,
      label: String(props.nam || props.nam_ja || ""),
    };
  }
  return {
    code: String(props.name || ""),
    label: String(props.name || ""),
  };
}

function getDistrictInfo(
  country: string,
  props: MapProps
): { code: string; label: string } {
  if (country === "TH") {
    return {
      code: String(props.amp_code || ""),
      label: String(props.amp_th || props.amp_en || ""),
    };
  }
  return {
    code: String(props.N03_007 || props.N03_004 || ""),
    label: String(props.N03_004 || props.N03_003 || ""),
  };
}

export default memo(function PastelTripMap({
  places,
  tripCountries,
  selectedPlaceId,
  onSelectPlace,
}: PastelTripMapProps) {
  const availableTabs = useMemo(() => {
    const set = new Set<string>(tripCountries);
    for (const p of places) {
      set.add(p.countryCode === "TH" || p.countryCode === "JP" ? p.countryCode : "OTHER");
    }
    if (set.size === 0) set.add("TH");
    return Array.from(set);
  }, [places, tripCountries]);

  const [selectedCountry, setSelectedCountry] = useState<string>(
    availableTabs[0] || "TH"
  );
  const activeCountry = availableTabs.includes(selectedCountry)
    ? selectedCountry
    : availableTabs[0] || "TH";

  const [selectedProvince, setSelectedProvince] = useState<{
    code: string;
    label: string;
  } | null>(null);

  const [countryGeoState, setCountryGeoState] = useState<{
    key: string;
    fc: FeatureCollection<Geometry, MapProps> | null;
  }>({ key: "", fc: null });
  const [districtGeoState, setDistrictGeoState] = useState<{
    key: string;
    fc: FeatureCollection<Geometry, MapProps> | null;
  }>({ key: "", fc: null });
  const [hoveredName, setHoveredName] = useState<string | null>(null);

  const countryGeo = countryGeoState.key === activeCountry ? countryGeoState.fc : null;
  const districtKey = selectedProvince
    ? `${activeCountry}:${selectedProvince.code}`
    : "";
  const districtGeo =
    districtKey && districtGeoState.key === districtKey ? districtGeoState.fc : null;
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
      return places.filter((p) => p.countryCode !== "TH" && p.countryCode !== "JP");
    }
    return places.filter((p) => p.countryCode === activeCountry);
  }, [places, activeCountry]);

  const placesByProvince = useMemo(() => {
    const map = new Map<string, Place[]>();
    for (const p of countryPlaces) {
      const key = p.provinceId || p.provinceName || "UNKNOWN";
      const list = map.get(key) || [];
      list.push(p);
      map.set(key, list);
    }
    return map;
  }, [countryPlaces]);

  const activeFeatureCollection = selectedProvince && districtGeo ? districtGeo : countryGeo;

  const { projection, pathGen, computedFeatures } = useMemo(() => {
    if (!activeFeatureCollection) {
      return {
        projection: null,
        pathGen: null,
        computedFeatures: [] as Array<{
          feat: Feature<Geometry, MapProps>;
          dPath: string;
          centroid: [number, number];
        }>,
      };
    }
    const width = 600;
    const height = 620;
    const pad = selectedProvince ? 34 : 20;

    const proj =
      activeCountry === "OTHER" && !selectedProvince
        ? geoNaturalEarth1().fitExtent(
            [
              [14, 40],
              [width - 14, height - 40],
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
      .map((feat) => ({
        feat,
        dPath: pg(feat) || "",
        centroid: pg.centroid(feat),
      }))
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

  return (
    <div className="cartoon-card p-3 sm:p-4 flex flex-col h-full bg-gradient-to-b from-[#E6F4FF]/90 via-[#FFF9F0]/95 to-[#FFEBF3]/80">
      {/* Top Country Switcher & Breadcrumb */}
      <div className="flex flex-wrap items-center justify-between gap-2 mb-2.5">
        <div className="flex flex-wrap items-center gap-1.5">
          {availableTabs.map((code) => {
            const count =
              code === "OTHER"
                ? places.filter((p) => p.countryCode !== "TH" && p.countryCode !== "JP").length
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
                  setSelectedCountry(code);
                  setSelectedProvince(null);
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
            onClick={() => setSelectedProvince(null)}
            className="cartoon-btn px-3 py-1.5 rounded-full text-xs font-bold bg-[#FFF3B0] text-[#7A4E00] border-2 border-[#F59E0B] shadow-[0_3px_0_#F59E0B] flex items-center gap-1 cursor-pointer"
          >
            <ArrowLeft className="w-3.5 h-3.5" />
            กลับภาพรวมประเทศ
          </button>
        ) : null}
      </div>

      {/* Sub-header Layer Info */}
      <div className="flex items-center justify-between text-xs mb-2 px-1">
        <div className="flex items-center gap-1.5 font-bold text-[#4A3B52]">
          <Sparkles className="w-4 h-4 text-[#FF8FAB]" />
          {selectedProvince ? (
            <span>
              <span className="text-[#D6336C]">{selectedProvince.label}</span> (
              {provincePlaces.length})
            </span>
          ) : (
            <span>
              {activeCountry === "TH" ? "ประเทศไทย" : activeCountry === "JP" ? "ญี่ปุ่น" : "แผนที่โลก"}
            </span>
          )}
        </div>
        {hoveredName && (
          <span className="bg-[#4A3B52] text-white px-2.5 py-0.5 rounded-full text-[11px] animate-pop-in">
            {hoveredName}
          </span>
        )}
      </div>

      {/* Interactive SVG Canvas */}
      <div className="relative flex-1 min-h-[340px] sm:min-h-[430px] rounded-2xl border-2 border-[#BCE0FD] bg-gradient-to-br from-[#DDF1FF] via-[#EFF8FF] to-[#FFF6FB] overflow-hidden shadow-inner">
        {/* Cute decorative clouds in the sea */}
        <div className="pointer-events-none absolute top-3 left-3 text-xl opacity-60 animate-float-cloud">
          ☁️
        </div>
        <div className="pointer-events-none absolute bottom-4 right-4 text-xl opacity-60 animate-float-cloud">
          ⛵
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
            className="w-full h-full select-none"
            role="img"
            aria-label="Interactive Pastel Travel Map"
          >
            <g>
              {computedFeatures.map(({ feat, dPath }, idx) => {
                const props = feat.properties || {};

                if (!selectedProvince) {
                  // LAYER 1: COUNTRY -> PROVINCES
                  const { code, label } = getFeatureProvinceCode(activeCountry, props);
                  const matchedPlaces = placesByProvince.get(code) || [];
                  const hasPlaces = matchedPlaces.length > 0;
                  const pastelFill =
                    MAP_PASTEL_PALETTE[
                      (Number(code) || idx) % MAP_PASTEL_PALETTE.length
                    ];

                  return (
                    <g
                      key={`${code}-${idx}`}
                      className={
                        activeCountry === "TH" || activeCountry === "JP"
                          ? "cursor-pointer"
                          : ""
                      }
                      onMouseEnter={() =>
                        setHoveredName(
                          hasPlaces ? `${label} (${matchedPlaces.length})` : label
                        )
                      }
                      onMouseLeave={() => setHoveredName(null)}
                      onClick={() => {
                        if (activeCountry === "TH" || activeCountry === "JP") {
                          setSelectedProvince({ code, label });
                          setHoveredName(null);
                        }
                      }}
                    >
                      <path
                        d={dPath}
                        fill={hasPlaces ? pastelFill : UNVISITED_MAP_FILL}
                        fillOpacity={hasPlaces ? 0.96 : 0.78}
                        stroke={hasPlaces ? "#FFFFFF" : UNVISITED_MAP_STROKE}
                        strokeWidth={hasPlaces ? 1.5 : 0.7}
                        className="hover:opacity-90"
                      />
                    </g>
                  );
                }

                // LAYER 2: PROVINCE -> DISTRICTS
                const dist = getDistrictInfo(activeCountry, props);
                const hasVisited =
                  visitedDistrictKeys.has(dist.code) ||
                  visitedDistrictKeys.has(dist.label);
                const pastelFill =
                  MAP_PASTEL_PALETTE[idx % MAP_PASTEL_PALETTE.length];

                return (
                  <g
                    key={`${dist.code}-${idx}`}
                    onMouseEnter={() => setHoveredName(dist.label)}
                    onMouseLeave={() => setHoveredName(null)}
                  >
                    <path
                      d={dPath}
                      fill={hasVisited ? pastelFill : "#565A75"}
                      fillOpacity={hasVisited ? 0.92 : 0.65}
                      stroke="#FFFFFF"
                      strokeWidth={1.1}
                      className="hover:fill-opacity-100"
                    />
                  </g>
                );
              })}
            </g>

            {/* LAYER 1 BADGES: Cute Icons on Provinces with Places */}
            {!selectedProvince &&
              computedFeatures.map(({ feat, centroid }, idx) => {
                const props = feat.properties || {};
                const { code, label } = getFeatureProvinceCode(activeCountry, props);
                const matched = placesByProvince.get(code);
                if (!matched || matched.length === 0) return null;

                if (!centroid || Number.isNaN(centroid[0]) || Number.isNaN(centroid[1])) {
                  return null;
                }
                const iconPlace = matched.find((p) => p.iconUrl) || matched[0];
                const topCategory = PLACE_CATEGORIES[iconPlace.category];
                const clipId = `prov-icon-${code}-${idx}`.replace(/[^a-zA-Z0-9_-]/g, "_");

                return (
                  <g
                    key={`badge-${code}-${idx}`}
                    transform={`translate(${centroid[0]}, ${centroid[1]})`}
                    className="cursor-pointer"
                    onClick={() => {
                      if (activeCountry === "TH" || activeCountry === "JP") {
                        setSelectedProvince({ code, label });
                      }
                    }}
                  >
                    <circle
                      r={16}
                      fill="#FFFFFF"
                      stroke={topCategory.borderHex}
                      strokeWidth={2.5}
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
                      <circle r={8.5} fill="#FF5D8F" stroke="#FFFFFF" strokeWidth={1.5} />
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
              (selectedProvince ? provincePlaces : countryPlaces).map((place, i) => {
                const pt = projection([place.lng, place.lat]);
                if (!pt) return null;
                const cat = PLACE_CATEGORIES[place.category];
                const isSelected = selectedPlaceId === place.id;
                // Gentle radial offset if multiple pins overlap closely
                const offsetX = (i % 3) * 3 - 3;
                const offsetY = Math.floor(i / 3) * 3 - 2;
                const pinClipId = `pin-icon-${place.id}`.replace(/[^a-zA-Z0-9_-]/g, "_");
                const displayEmoji = place.customEmoji || cat.emoji;

                return (
                  <g
                    key={place.id}
                    transform={`translate(${pt[0] + offsetX}, ${pt[1] + offsetY})`}
                    className="cursor-pointer"
                    onMouseEnter={() =>
                      setHoveredName(
                        `${displayEmoji} ${safeDecodeText(place.name)}${place.districtName ? ` • ${place.districtName}` : ""}`
                      )
                    }
                    onMouseLeave={() => setHoveredName(null)}
                    onClick={() => onSelectPlace(place.id)}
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
              })}
          </svg>
        )}

        {/* Map Legend */}
        <div className="absolute bottom-2.5 left-2.5 right-2.5 flex flex-wrap items-center justify-between gap-2 pointer-events-none">
          <div className="pointer-events-auto flex items-center gap-2.5 bg-white/95 px-3 py-1.5 rounded-full border border-[#F0D9E8] text-[11px] font-semibold shadow-sm">
            <span className="flex items-center gap-1">
              <span className="w-3 h-3 rounded-full bg-[#FFB5CC] inline-block border border-white" />
              จังหวัดในทริป
            </span>
            <span className="flex items-center gap-1">
              <span className="w-3 h-3 rounded-full bg-[#4A4E69] inline-block border border-[#2D3047]" />
              ยังไม่ไป
            </span>
          </div>
        </div>
      </div>
    </div>
  );
});
