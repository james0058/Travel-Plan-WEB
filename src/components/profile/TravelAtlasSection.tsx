"use client";

import React, { useMemo, useState } from "react";
import Link from "next/link";
import { Compass, ExternalLink, Globe2, MapPin, Sparkles } from "lucide-react";
import { TravelBearMascot } from "@/components/cartoon/Mascots";
import PastelTripMap, {
  type MapSelectedProvince,
} from "@/components/map/PastelTripMap";
import {
  JP_DISTRICTS,
  JP_PREFECTURES,
  TH_DISTRICTS,
  TH_PROVINCES,
} from "@/lib/maps/catalog-helpers";
import { HARDCODED_WORLD_COUNTRIES } from "@/lib/maps/hardcoded-regions";
import { safeDecodeText } from "@/lib/utils/decode-text";
import type { Place, Trip } from "@/types/trip";

interface TravelAtlasSectionProps {
  myTrips: Trip[];
  allPlaces: Place[];
}

interface CountryOptionMeta {
  code: "TH" | "JP" | "OTHER";
  flag: string;
  label: string;
  subtitle: string;
}

const SYSTEM_COUNTRIES: CountryOptionMeta[] = [
  {
    code: "TH",
    flag: "🇹🇭",
    label: "ประเทศไทย",
    subtitle: `${TH_PROVINCES.length} จังหวัด • ${TH_DISTRICTS.length.toLocaleString()} อำเภอ`,
  },
  {
    code: "JP",
    flag: "🇯🇵",
    label: "ประเทศญี่ปุ่น",
    subtitle: `${JP_PREFECTURES.length} จังหวัด • ${JP_DISTRICTS.length.toLocaleString()} เมือง/เขต`,
  },
  {
    code: "OTHER",
    flag: "🌍",
    label: "ประเทศอื่นๆ ทั่วโลก",
    subtitle: `${Object.keys(HARDCODED_WORLD_COUNTRIES).length} ประเทศ`,
  },
];

function uniqueCount(values: Array<string | undefined>): number {
  const set = new Set<string>();
  for (const v of values) {
    const clean = (v || "").trim();
    if (clean) set.add(clean);
  }
  return set.size;
}

export default function TravelAtlasSection({
  myTrips,
  allPlaces,
}: TravelAtlasSectionProps) {
  const [country, setCountry] = useState<string>("TH");
  const [selectedProvince, setSelectedProvince] =
    useState<MapSelectedProvince | null>(null);
  const [selectedPlaceId, setSelectedPlaceId] = useState<string | null>(null);

  const myTripMap = useMemo(
    () => new Map(myTrips.map((t) => [t.id, t])),
    [myTrips]
  );

  const myPlaces = useMemo(
    () => allPlaces.filter((p) => myTripMap.has(p.tripId)),
    [allPlaces, myTripMap]
  );

  const placesByCountry = useMemo(() => {
    const th = myPlaces.filter((p) => p.countryCode === "TH");
    const jp = myPlaces.filter((p) => p.countryCode === "JP");
    const other = myPlaces.filter(
      (p) => p.countryCode !== "TH" && p.countryCode !== "JP"
    );
    return { TH: th, JP: jp, OTHER: other };
  }, [myPlaces]);

  const countryStats = useMemo(() => {
    const thProvVisited = uniqueCount(
      placesByCountry.TH.map((p) => p.provinceId || p.provinceName)
    );
    const thDistVisited = uniqueCount(
      placesByCountry.TH.map((p) => p.districtId || p.districtName)
    );
    const jpPrefVisited = uniqueCount(
      placesByCountry.JP.map((p) => p.provinceId || p.provinceName)
    );
    const jpDistVisited = uniqueCount(
      placesByCountry.JP.map((p) => p.districtId || p.districtName)
    );
    const worldCountriesVisited = uniqueCount(
      placesByCountry.OTHER.map((p) => p.countryName || p.countryCode)
    );

    return {
      TH: {
        provincesVisited: thProvVisited,
        provincesTotal: TH_PROVINCES.length,
        districtsVisited: thDistVisited,
        districtsTotal: TH_DISTRICTS.length,
        placesCount: placesByCountry.TH.length,
      },
      JP: {
        provincesVisited: jpPrefVisited,
        provincesTotal: JP_PREFECTURES.length,
        districtsVisited: jpDistVisited,
        districtsTotal: JP_DISTRICTS.length,
        placesCount: placesByCountry.JP.length,
      },
      OTHER: {
        countriesVisited: worldCountriesVisited,
        countriesTotal: Object.keys(HARDCODED_WORLD_COUNTRIES).length,
        placesCount: placesByCountry.OTHER.length,
      },
    };
  }, [placesByCountry]);

  const activeProvinceDistrictStats = useMemo(() => {
    if (!selectedProvince) return null;
    if (country === "TH") {
      const total = TH_DISTRICTS.filter(
        (d) => d.proCode === selectedProvince.code
      ).length;
      const matchingPlaces = placesByCountry.TH.filter(
        (p) => p.provinceId === selectedProvince.code
      );
      const visited = uniqueCount(
        matchingPlaces.map((p) => p.districtId || p.districtName)
      );
      return {
        label: "อำเภอ/เขต",
        visited,
        total,
        placesCount: matchingPlaces.length,
      };
    }
    if (country === "JP") {
      const total = JP_DISTRICTS.filter(
        (d) => d.prefCode === selectedProvince.code
      ).length;
      const matchingPlaces = placesByCountry.JP.filter(
        (p) => p.provinceId === selectedProvince.code
      );
      const visited = uniqueCount(
        matchingPlaces.map((p) => p.districtId || p.districtName)
      );
      return {
        label: "เมือง/เขต",
        visited,
        total,
        placesCount: matchingPlaces.length,
      };
    }
    return null;
  }, [country, placesByCountry, selectedProvince]);

  const selectedPlace = selectedPlaceId
    ? myPlaces.find((p) => p.id === selectedPlaceId) || null
    : null;
  const selectedPlaceTrip = selectedPlace
    ? myTripMap.get(selectedPlace.tripId) || null
    : null;

  const pct = (v: number, t: number) =>
    t > 0 ? Math.min(100, Math.round((v / t) * 100)) : 0;

  return (
    <section className="cartoon-card p-4 sm:p-6 bg-white/95 space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2.5">
          <TravelBearMascot className="w-11 h-11 shrink-0" />
          <div>
            <h2 className="text-lg sm:text-xl font-extrabold text-[#4A3B52] flex items-center gap-1.5">
              <Globe2 className="w-5 h-5 text-[#7CC6FE]" />
              แผนที่รวมสถานที่จากทุกทริปของฉัน
            </h2>
            <p className="text-xs text-[#6E5A78]">
              เลือกประเทศในระบบเพื่อดูภาพรวมที่เคยไป หรือกดเข้าไปดูได้ครบทุกจังหวัด & ทุกอำเภอ!
            </p>
          </div>
        </div>
      </div>

      {/* System Country Selector List */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
        {SYSTEM_COUNTRIES.map((item) => {
          const isActive = country === item.code;
          const badgeText =
            item.code === "TH"
              ? `${countryStats.TH.provincesVisited}/${countryStats.TH.provincesTotal} จ.`
              : item.code === "JP"
                ? `${countryStats.JP.provincesVisited}/${countryStats.JP.provincesTotal} จ.`
                : `${countryStats.OTHER.countriesVisited}/${countryStats.OTHER.countriesTotal} ประเทศ`;
          return (
            <button
              key={item.code}
              type="button"
              onClick={() => {
                setCountry(item.code);
                setSelectedProvince(null);
                setSelectedPlaceId(null);
              }}
              className={`p-3 rounded-2xl border-2 text-left transition-all cursor-pointer flex items-center justify-between gap-2 ${
                isActive
                  ? "bg-gradient-to-r from-[#FFF3F8] to-[#EEF8FF] border-[#FF8FAB] shadow-[0_3px_0_#FF8FAB]"
                  : "bg-[#FFFDF9] border-[#F0D9E8] hover:border-[#FFB5CC]"
              }`}
            >
              <div className="min-w-0">
                <p className="text-xs sm:text-sm font-extrabold text-[#4A3B52] flex items-center gap-1.5">
                  <span>{item.flag}</span>
                  <span className="truncate">{item.label}</span>
                </p>
                <p className="text-[11px] text-[#6E5A78] mt-0.5 truncate">
                  {item.subtitle}
                </p>
              </div>
              <span
                className={`px-2.5 py-1 rounded-full text-[11px] font-extrabold shrink-0 ${
                  isActive
                    ? "bg-[#FF8FAB] text-white"
                    : "bg-[#FFE3EC] text-[#9D2B54]"
                }`}
              >
                {badgeText}
              </span>
            </button>
          );
        })}
      </div>

      {/* Layer-specific Statistics Banner */}
      {selectedProvince && activeProvinceDistrictStats ? (
        /* Province-level ONLY: show district count in this province */
        <div className="p-3.5 rounded-2xl bg-gradient-to-r from-[#FFF7EC] to-[#FFE8D6] border-2 border-[#D4A373] space-y-2">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <p className="text-xs sm:text-sm font-extrabold text-[#5C361B] flex items-center gap-1.5">
              <Compass className="w-4 h-4 text-[#B67B52]" />
              {activeProvinceDistrictStats.label}ใน {selectedProvince.label}
            </p>
            <div className="flex items-center gap-2">
              <span className="text-sm sm:text-base font-extrabold text-[#8C522B]">
                {activeProvinceDistrictStats.visited} /{" "}
                {activeProvinceDistrictStats.total} {activeProvinceDistrictStats.label}
              </span>
              <span className="px-2 py-0.5 rounded-full bg-white border border-[#D4A373] text-[10px] font-extrabold text-[#7A4B2C]">
                {pct(
                  activeProvinceDistrictStats.visited,
                  activeProvinceDistrictStats.total
                )}
                %
              </span>
            </div>
          </div>
          <div className="h-2.5 rounded-full bg-white/90 overflow-hidden border border-[#DFB995]">
            <div
              className="h-full rounded-full bg-gradient-to-r from-[#C68B59] to-[#FF8FAB] transition-all duration-300"
              style={{
                width: `${pct(
                  activeProvinceDistrictStats.visited,
                  activeProvinceDistrictStats.total
                )}%`,
              }}
            />
          </div>
        </div>
      ) : country === "OTHER" ? (
        /* World-level stats */
        <div className="p-3.5 rounded-2xl bg-gradient-to-r from-[#EEF8FF] to-[#F4EEFF] border-2 border-[#7CC6FE] space-y-2">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <p className="text-xs sm:text-sm font-extrabold text-[#075985]">
              🌍 ประเทศอื่นๆ ที่เคยปักหมุดแล้ว
            </p>
            <span className="text-sm sm:text-base font-extrabold text-[#075985]">
              {countryStats.OTHER.countriesVisited} /{" "}
              {countryStats.OTHER.countriesTotal} ประเทศ (
              {countryStats.OTHER.placesCount} สถานที่)
            </span>
          </div>
          <div className="h-2.5 rounded-full bg-white overflow-hidden border border-[#BCE0FD]">
            <div
              className="h-full rounded-full bg-gradient-to-r from-[#7CC6FE] to-[#B185DB] transition-all duration-300"
              style={{
                width: `${pct(
                  countryStats.OTHER.countriesVisited,
                  countryStats.OTHER.countriesTotal
                )}%`,
              }}
            />
          </div>
        </div>
      ) : (
        /* Country-level (TH or JP): show Province count + National District count */
        (() => {
          const stat = country === "TH" ? countryStats.TH : countryStats.JP;
          const provLabel = country === "TH" ? "จังหวัด" : "จังหวัด / มณฑล";
          const distLabel = country === "TH" ? "อำเภอ / เขต" : "เมือง / เขต";
          return (
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div className="p-3.5 rounded-2xl bg-[#FFF6FA] border-2 border-[#FFB5CC] space-y-2">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-xs font-extrabold text-[#9D2B54]">
                    🗺️ {provLabel}ที่ไปใน{country === "TH" ? "ไทย" : "ญี่ปุ่น"}
                  </span>
                  <span className="text-sm font-extrabold text-[#9D2B54]">
                    {stat.provincesVisited} / {stat.provincesTotal} (
                    {pct(stat.provincesVisited, stat.provincesTotal)}%)
                  </span>
                </div>
                <div className="h-2.5 rounded-full bg-white overflow-hidden border border-[#FFD6E8]">
                  <div
                    className="h-full rounded-full bg-gradient-to-r from-[#FF8FAB] to-[#FFD166] transition-all duration-300"
                    style={{
                      width: `${pct(stat.provincesVisited, stat.provincesTotal)}%`,
                    }}
                  />
                </div>
              </div>

              <div className="p-3.5 rounded-2xl bg-[#EEF8FF] border-2 border-[#7CC6FE] space-y-2">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-xs font-extrabold text-[#075985]">
                    📍 {distLabel}ที่ไปใน{country === "TH" ? "ไทย" : "ญี่ปุ่น"}
                  </span>
                  <span className="text-sm font-extrabold text-[#075985]">
                    {stat.districtsVisited} / {stat.districtsTotal.toLocaleString()} (
                    {pct(stat.districtsVisited, stat.districtsTotal)}%)
                  </span>
                </div>
                <div className="h-2.5 rounded-full bg-white overflow-hidden border border-[#BCE0FD]">
                  <div
                    className="h-full rounded-full bg-gradient-to-r from-[#7CC6FE] to-[#6EE7B7] transition-all duration-300"
                    style={{
                      width: `${pct(stat.districtsVisited, stat.districtsTotal)}%`,
                    }}
                  />
                </div>
              </div>
            </div>
          );
        })()
      )}

      {/* Interactive Explore-All-Layers Map */}
      <div className="h-[480px] sm:h-[560px]">
        <PastelTripMap
          places={myPlaces}
          tripCountries={["TH", "JP", "OTHER"]}
          alwaysShowSystemCountries
          allowExploreAllRegions
          controlledCountry={country}
          onCountryChange={(c) => {
            setCountry(c);
            setSelectedPlaceId(null);
          }}
          onProvinceChange={setSelectedProvince}
          selectedPlaceId={selectedPlaceId}
          onSelectPlace={setSelectedPlaceId}
        />
      </div>

      {/* Selected Pin quick info bar */}
      {selectedPlace && selectedPlaceTrip && (
        <div className="p-3 rounded-2xl bg-[#FFF7FB] border-2 border-[#FF8FAB] flex flex-wrap items-center justify-between gap-2 animate-pop-in">
          <div className="min-w-0">
            <p className="text-xs sm:text-sm font-extrabold text-[#4A3B52] flex items-center gap-1.5 truncate">
              <MapPin className="w-4 h-4 text-[#FF5D8F] shrink-0" />
              {safeDecodeText(selectedPlace.name)}
            </p>
            <p className="text-[11px] text-[#6E5A78]">
              {selectedPlace.provinceName || selectedPlace.countryName}
              {selectedPlace.districtName ? ` • ${selectedPlace.districtName}` : ""} • จากทริป{" "}
              <span className="font-bold text-[#9D2B54]">
                {selectedPlaceTrip.title}
              </span>
            </p>
          </div>
          <Link
            href={`/?tripId=${selectedPlaceTrip.id}`}
            className="cartoon-btn px-3 py-1.5 rounded-full bg-[#7CC6FE] text-white text-xs font-bold border-2 border-[#3B9AE1] shadow-[0_2px_0_#3B9AE1] inline-flex items-center gap-1 shrink-0"
          >
            <Sparkles className="w-3.5 h-3.5" />
            เปิดดูทริปนี้
            <ExternalLink className="w-3 h-3" />
          </Link>
        </div>
      )}
    </section>
  );
}
