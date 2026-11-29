"use client";

import { useMemo, useState } from "react";
import { Icon } from "@/components/icons";
import { branchLabel, branchMatches, distanceKm, formatDistance, labelPartsOf } from "@/lib/branchList";

export function BranchPicker({ branches = [], value = "", onChange, showAll = false, geolocation = false, labelParts, primary, t }) {
  const [query, setQuery] = useState("");
  const [open, setOpen] = useState(false);
  const [origin, setOrigin] = useState(null);
  const [geoError, setGeoError] = useState("");
  const [locating, setLocating] = useState(false);
  const parts = labelPartsOf({ labelParts });
  const text = (branch) => branchLabel(branch, parts) || branch?.label || branch?.name || branch?.id || "";
  const selected = branches.find((branch) => branch.id === value) || null;
  const canLocate = geolocation && branches.some((branch) => branch.lat != null && branch.lng != null);
  const border = { borderColor: "color-mix(in srgb, currentColor 18%, transparent)" };
  const picked = {
    borderColor: primary,
    background: `color-mix(in srgb, ${primary} 10%, transparent)`,
  };

  const matches = useMemo(() => {
    let list = branches.filter((branch) => branchMatches(branch, query));
    if (origin) {
      list = list
        .map((branch) => ({ ...branch, distance: distanceKm(origin, branch) }))
        .sort((left, right) => {
          if (left.distance == null && right.distance == null) return text(left).localeCompare(text(right), "pl");
          if (left.distance == null) return 1;
          if (right.distance == null) return -1;
          return left.distance - right.distance;
        });
    } else {
      list = [...list].sort((left, right) => text(left).localeCompare(text(right), "pl"));
    }
    if (showAll) return list;
    if (!query.trim() && !origin) return [];
    return list.slice(0, origin && !query.trim() ? 15 : 20);
  }, [branches, query, origin, showAll, parts]);

  const showList = showAll || (open && matches.length > 0);

  function locate() {
    if (!navigator.geolocation) {
      setGeoError(t("chrome.branch_geo_denied"));
      return;
    }
    setLocating(true);
    setGeoError("");
    navigator.geolocation.getCurrentPosition(
      (position) => {
        setOrigin({ lat: position.coords.latitude, lng: position.coords.longitude });
        setLocating(false);
        setOpen(true);
      },
      () => {
        setGeoError(t("chrome.branch_geo_denied"));
        setLocating(false);
      },
      { enableHighAccuracy: false, timeout: 10000, maximumAge: 60000 }
    );
  }

  return (
    <div className="space-y-2">
      {selected ? (
        <div className="flex items-start justify-between gap-3 rounded-xl border px-3 py-2.5 text-sm" style={picked}>
          <span>{text(selected)}</span>
          <button type="button" className="inline-flex shrink-0 items-center gap-1 text-xs underline" onClick={() => onChange("")}>
            <Icon name="x" className="h-3.5 w-3.5" />
            {t("chrome.branch_clear")}
          </button>
        </div>
      ) : value ? (
        <p className="text-sm">{t("chrome.branch_stale")}</p>
      ) : null}
      {!branches.length ? <p className="text-sm opacity-75">{t("chrome.branch_empty")}</p> : null}
      <input
        className="w-full rounded-lg border bg-transparent px-3 py-2 text-sm"
        style={border}
        value={query}
        placeholder={t("chrome.branch_search")}
        onChange={(event) => {
          setQuery(event.target.value);
          setOpen(true);
        }}
        onFocus={() => setOpen(true)}
        onBlur={() => setTimeout(() => setOpen(false), 150)}
      />
      {canLocate ? (
        <button type="button" className="inline-flex items-center gap-1.5 rounded-lg border px-3 py-1.5 text-xs font-medium" style={border} onClick={locate} disabled={locating}>
          <Icon name="map-pin" className="h-3.5 w-3.5" />
          {locating ? t("chrome.branch_geo_wait") : t("chrome.branch_geo")}
        </button>
      ) : null}
      {geoError ? <p className="text-sm text-rose-600">{geoError}</p> : null}
      {query.trim() && !matches.length ? <p className="text-sm opacity-75">{t("chrome.branch_none")}</p> : null}
      {showList ? (
        <ul className="max-h-80 space-y-1 overflow-auto">
          {matches.map((branch) => {
            const active = branch.id === value;
            return (
              <li key={branch.id}>
                <button
                  type="button"
                  className="flex w-full items-start justify-between gap-3 rounded-xl border px-3 py-2.5 text-left text-sm"
                  style={active ? picked : border}
                  onMouseDown={(event) => event.preventDefault()}
                  onClick={() => {
                    onChange(branch.id);
                    setQuery("");
                    setOpen(false);
                  }}
                >
                  <span>{text(branch)}</span>
                  {branch.distance != null ? <span className="shrink-0 text-xs opacity-70">{formatDistance(branch.distance)}</span> : null}
                </button>
              </li>
            );
          })}
        </ul>
      ) : null}
    </div>
  );
}
