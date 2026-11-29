"use client";

import React, { useEffect, useRef, useState } from "react";
import L from "leaflet";
import "leaflet/dist/leaflet.css";
import { Layers, LocateFixed, MapPin, Search, X } from "lucide-react";

interface LocationPickerMapProps {
  latitude: number | null;
  longitude: number | null;
  onSelectLocation: (lat: number, lng: number, resolvedAddress?: string) => void;
}

interface SearchPlaceResult {
  id: string;
  label: string;
  sublabel?: string;
  lat: number;
  lng: number;
}

type MapLayerMode = "roadmap" | "hybrid";

const DEFAULT_CENTER: [number, number] = [41.2995, 69.2401]; // Toshkent

function createGoogleTileLayer(mode: MapLayerMode): L.TileLayer {
  const lyrs = mode === "hybrid" ? "y" : "m";
  return L.tileLayer(
    `https://mt{s}.google.com/vt/lyrs=${lyrs}&hl=uz&x={x}&y={y}&z={z}`,
    {
      subdomains: ["0", "1", "2", "3"],
      maxZoom: 20,
      attribution: "&copy; Google Maps",
    }
  );
}

function createUserLocationIcon(): L.DivIcon {
  return L.divIcon({
    className: "",
    html: `<div style="position:relative;width:20px;height:20px;">
      <span style="position:absolute;inset:-8px;border-radius:9999px;background:rgba(37,99,235,0.25);animation:rivoPing 1.6s ease-in-out infinite;"></span>
      <span style="position:relative;display:block;width:20px;height:20px;border-radius:9999px;background:#2563eb;border:3px solid #fff;box-shadow:0 2px 10px rgba(37,99,235,0.55);"></span>
    </div>`,
    iconSize: [20, 20],
    iconAnchor: [10, 10],
  });
}

function createDeliveryPinIcon(): L.DivIcon {
  return L.divIcon({
    className: "",
    html: `<div style="display:flex;flex-direction:column;align-items:center;filter:drop-shadow(0 4px 8px rgba(249,115,22,0.55))">
      <svg width="36" height="44" viewBox="0 0 36 44" fill="none" xmlns="http://www.w3.org/2000/svg">
        <path d="M18 0C8.059 0 0 8.059 0 18c0 13.5 18 26 18 26S36 31.5 36 18C36 8.059 27.941 0 18 0z" fill="#f97316"/>
        <circle cx="18" cy="18" r="8" fill="white"/>
        <circle cx="18" cy="18" r="4" fill="#f97316"/>
      </svg>
    </div>`,
    iconSize: [36, 44],
    iconAnchor: [18, 44],
  });
}

async function reverseGeocode(lat: number, lng: number): Promise<string | undefined> {
  // 1) ArcGIS reverse geocode (fast, house/street-level precision)
  try {
    const res = await fetch(
      `https://geocode.arcgis.com/arcgis/rest/services/World/GeocodeServer/reverseGeocode?location=${lng},${lat}&langCode=UZ&f=json`
    );
    if (res.ok) {
      const data = (await res.json()) as {
        address?: { LongLabel?: string; Match_addr?: string };
      };
      const label = data.address?.LongLabel || data.address?.Match_addr;
      if (label) return label;
    }
  } catch {
    // fallback below
  }

  // 2) Photon reverse geocode fallback
  try {
    const res = await fetch(
      `https://photon.komoot.io/reverse?lat=${lat}&lon=${lng}`
    );
    if (res.ok) {
      const data = (await res.json()) as {
        features?: Array<{
          properties?: {
            name?: string;
            street?: string;
            housenumber?: string;
            district?: string;
            city?: string;
            country?: string;
          };
        }>;
      };
      const p = data.features?.[0]?.properties;
      if (p) {
        const parts = [
          p.name,
          [p.street, p.housenumber].filter(Boolean).join(" "),
          p.district,
          p.city,
        ].filter(Boolean);
        if (parts.length > 0) return Array.from(new Set(parts)).join(", ");
      }
    }
  } catch {
    // ignore
  }

  return undefined;
}

async function searchPlaces(
  query: string,
  biasCoords?: [number, number] | null
): Promise<SearchPlaceResult[]> {
  const q = query.trim();
  if (!q) return [];

  const [biasLat, biasLng] = biasCoords ?? DEFAULT_CENTER;
  const results: SearchPlaceResult[] = [];
  const seen = new Set<string>();

  const addResult = (item: SearchPlaceResult) => {
    const key = `${item.lat.toFixed(4)}:${item.lng.toFixed(4)}:${item.label.toLowerCase()}`;
    if (seen.has(key)) return;
    seen.add(key);
    results.push(item);
  };

  // Query Photon & ArcGIS in parallel for comprehensive house/street/landmark coverage
  const photonUrl = `https://photon.komoot.io/api/?q=${encodeURIComponent(
    q
  )}&lat=${biasLat}&lon=${biasLng}&limit=6`;
  const arcgisUrl = `https://geocode.arcgis.com/arcgis/rest/services/World/GeocodeServer/findAddressCandidates?SingleLine=${encodeURIComponent(
    q
  )}&location=${biasLng},${biasLat}&f=json&maxLocations=6&outFields=Match_addr,PlaceName,City,Region,CountryCode`;

  const [photonRes, arcgisRes] = await Promise.allSettled([
    fetch(photonUrl).then((r) => (r.ok ? r.json() : null)),
    fetch(arcgisUrl).then((r) => (r.ok ? r.json() : null)),
  ]);

  if (arcgisRes.status === "fulfilled" && arcgisRes.value?.candidates) {
    for (const c of arcgisRes.value.candidates as Array<{
      address?: string;
      location?: { x?: number; y?: number };
      attributes?: { PlaceName?: string; City?: string; Region?: string };
    }>) {
      if (
        typeof c.location?.y === "number" &&
        typeof c.location?.x === "number" &&
        c.address
      ) {
        addResult({
          id: `arc-${c.location.y}-${c.location.x}-${c.address}`,
          label: c.attributes?.PlaceName || c.address,
          sublabel: c.address,
          lat: c.location.y,
          lng: c.location.x,
        });
      }
    }
  }

  if (photonRes.status === "fulfilled" && photonRes.value?.features) {
    for (const f of photonRes.value.features as Array<{
      geometry?: { coordinates?: [number, number] };
      properties?: {
        osm_id?: number;
        name?: string;
        street?: string;
        housenumber?: string;
        district?: string;
        city?: string;
        state?: string;
        country?: string;
      };
    }>) {
      const coords = f.geometry?.coordinates;
      const p = f.properties;
      if (!coords || coords.length < 2 || !p) continue;
      const [lng, lat] = coords;
      const streetHouse = [p.street, p.housenumber].filter(Boolean).join(" ");
      const primary = p.name || streetHouse || p.district || p.city;
      if (!primary) continue;
      const subParts = [streetHouse, p.district, p.city, p.state, p.country].filter(
        (v): v is string => Boolean(v && v !== primary)
      );
      addResult({
        id: `ph-${p.osm_id ?? ""}-${lat}-${lng}`,
        label: primary,
        sublabel: Array.from(new Set(subParts)).join(", "),
        lat,
        lng,
      });
    }
  }

  return results.slice(0, 8);
}

export default function LocationPickerMap({
  latitude,
  longitude,
  onSelectLocation,
}: LocationPickerMapProps) {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const mapRef = useRef<L.Map | null>(null);
  const tileLayerRef = useRef<L.TileLayer | null>(null);
  const deliveryMarkerRef = useRef<L.Marker | null>(null);
  const userMarkerRef = useRef<L.Marker | null>(null);
  const onSelectRef = useRef(onSelectLocation);
  onSelectRef.current = onSelectLocation;
  const searchTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  const [userCoords, setUserCoords] = useState<[number, number] | null>(null);
  const [locating, setLocating] = useState(false);
  const [geoStatus, setGeoStatus] = useState<string>(
    "Joriy joylashuvingiz aniqlanmoqda..."
  );
  const [layerMode, setLayerMode] = useState<MapLayerMode>("roadmap");

  // Search / filter state
  const [searchQuery, setSearchQuery] = useState("");
  const [searchResults, setSearchResults] = useState<SearchPlaceResult[]>([]);
  const [searching, setSearching] = useState(false);
  const [showDropdown, setShowDropdown] = useState(false);

  const updateDeliveryMarker = async (
    lat: number,
    lng: number,
    shouldReverseGeocode = true
  ) => {
    const map = mapRef.current;
    if (!map) return;

    if (!deliveryMarkerRef.current) {
      const marker = L.marker([lat, lng], {
        icon: createDeliveryPinIcon(),
        draggable: true,
      }).addTo(map);
      marker.bindTooltip("Yetkazib berish nuqtasi", {
        direction: "top",
        offset: [0, -40],
      });
      marker.on("dragend", async () => {
        const pos = marker.getLatLng();
        const addr = await reverseGeocode(pos.lat, pos.lng);
        onSelectRef.current(
          Number(pos.lat.toFixed(6)),
          Number(pos.lng.toFixed(6)),
          addr
        );
      });
      deliveryMarkerRef.current = marker;
    } else {
      deliveryMarkerRef.current.setLatLng([lat, lng]);
    }

    const addr = shouldReverseGeocode ? await reverseGeocode(lat, lng) : undefined;
    onSelectRef.current(Number(lat.toFixed(6)), Number(lng.toFixed(6)), addr);
  };

  const handleSearchInput = (value: string) => {
    setSearchQuery(value);
    setShowDropdown(Boolean(value.trim()));
    if (searchTimerRef.current) clearTimeout(searchTimerRef.current);
    if (!value.trim()) {
      setSearchResults([]);
      setSearching(false);
      return;
    }
    searchTimerRef.current = setTimeout(async () => {
      setSearching(true);
      const results = await searchPlaces(value, userCoords);
      setSearchResults(results);
      setSearching(false);
    }, 350);
  };

  const handleSelectResult = async (result: SearchPlaceResult) => {
    const lat = Number(result.lat.toFixed(6));
    const lng = Number(result.lng.toFixed(6));
    const fullLabel = result.sublabel
      ? `${result.label}, ${result.sublabel}`
      : result.label;
    setSearchQuery(fullLabel);
    setShowDropdown(false);
    setSearchResults([]);

    const map = mapRef.current;
    if (map) {
      map.setView([lat, lng], 17, { animate: true });
      await updateDeliveryMarker(lat, lng, false);
      onSelectRef.current(lat, lng, fullLabel);
    }
  };

  const handleSearchSubmit = async () => {
    const q = searchQuery.trim();
    if (!q) return;
    setSearching(true);
    setShowDropdown(true);
    const results = await searchPlaces(q, userCoords);
    setSearchResults(results);
    setSearching(false);
    if (results.length > 0) {
      await handleSelectResult(results[0]);
    }
  };

  const switchLayerMode = (mode: MapLayerMode) => {
    setLayerMode(mode);
    const map = mapRef.current;
    if (!map) return;
    if (tileLayerRef.current) {
      map.removeLayer(tileLayerRef.current);
    }
    tileLayerRef.current = createGoogleTileLayer(mode).addTo(map);
  };

  const locateUser = (centerAndSelectIfEmpty: boolean) => {
    if (typeof navigator === "undefined" || !navigator.geolocation) {
      setGeoStatus("Brauzeringiz geolokatsiyani qo'llab-quvvatlamaydi");
      return;
    }
    setLocating(true);
    navigator.geolocation.getCurrentPosition(
      async (pos) => {
        const lat = Number(pos.coords.latitude.toFixed(6));
        const lng = Number(pos.coords.longitude.toFixed(6));
        setUserCoords([lat, lng]);
        setGeoStatus("Siz turgan joy aniqlandi");
        setLocating(false);
        const map = mapRef.current;
        if (!map) return;
        if (!userMarkerRef.current) {
          userMarkerRef.current = L.marker([lat, lng], {
            icon: createUserLocationIcon(),
            interactive: true,
          })
            .addTo(map)
            .bindTooltip("Siz turgan joy", { direction: "top" });
        } else {
          userMarkerRef.current.setLatLng([lat, lng]);
        }
        if (centerAndSelectIfEmpty) {
          map.setView([lat, lng], 16, { animate: true });
          await updateDeliveryMarker(lat, lng, true);
        }
      },
      async () => {
        try {
          const res = await fetch("https://ipwho.is/");
          if (res.ok) {
            const data = (await res.json()) as {
              success?: boolean;
              latitude?: number;
              longitude?: number;
            };
            if (
              data.success &&
              typeof data.latitude === "number" &&
              typeof data.longitude === "number"
            ) {
              const lat = Number(data.latitude.toFixed(6));
              const lng = Number(data.longitude.toFixed(6));
              setUserCoords([lat, lng]);
              setGeoStatus(
                "Taxminiy joylashuvingiz aniqlandi — aniqroq bo'lishi uchun xaritadan belgilang"
              );
              setLocating(false);
              const map = mapRef.current;
              if (map) {
                if (!userMarkerRef.current) {
                  userMarkerRef.current = L.marker([lat, lng], {
                    icon: createUserLocationIcon(),
                    interactive: true,
                  })
                    .addTo(map)
                    .bindTooltip("Siz turgan joy (taxminiy)", {
                      direction: "top",
                    });
                } else {
                  userMarkerRef.current.setLatLng([lat, lng]);
                }
                if (centerAndSelectIfEmpty) {
                  map.setView([lat, lng], 13, { animate: true });
                  await updateDeliveryMarker(lat, lng, true);
                }
              }
              return;
            }
          }
        } catch {
          // ignore
        }
        setGeoStatus(
          "Joriy joylashuvga ruxsat berilmadi — xaritadan qo'lda belgilang"
        );
        setLocating(false);
      },
      { enableHighAccuracy: true, timeout: 10000, maximumAge: 30000 }
    );
  };

  useEffect(() => {
    if (!containerRef.current || mapRef.current) return;
    const initialCenter: [number, number] =
      latitude !== null && longitude !== null
        ? [latitude, longitude]
        : DEFAULT_CENTER;

    const map = L.map(containerRef.current, {
      center: initialCenter,
      zoom: latitude !== null && longitude !== null ? 16 : 13,
      zoomControl: false,
    });

    tileLayerRef.current = createGoogleTileLayer("roadmap").addTo(map);
    L.control.zoom({ position: "bottomright" }).addTo(map);

    map.on("click", (e: L.LeafletMouseEvent) => {
      void updateDeliveryMarker(e.latlng.lat, e.latlng.lng, true);
    });
    mapRef.current = map;

    if (latitude !== null && longitude !== null) {
      void updateDeliveryMarker(latitude, longitude, false);
    }
    locateUser(latitude === null || longitude === null);

    if (!document.getElementById("rivo-map-styles")) {
      const style = document.createElement("style");
      style.id = "rivo-map-styles";
      style.textContent = `@keyframes rivoPing{0%,100%{transform:scale(1);opacity:.7}50%{transform:scale(1.8);opacity:0}}`;
      document.head.appendChild(style);
    }

    return () => {
      map.remove();
      mapRef.current = null;
      tileLayerRef.current = null;
      deliveryMarkerRef.current = null;
      userMarkerRef.current = null;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  return (
    <div className="space-y-2.5">
      {/* Tepasidagi qidiruv filtri (Google Maps uslubida) */}
      <div className="relative z-[1000]">
        <div className="flex items-center gap-2 rounded-2xl border border-zinc-200 bg-white p-1.5 pl-3.5 shadow-sm focus-within:border-orange-500 dark:border-zinc-700 dark:bg-zinc-900">
          <Search className="h-4 w-4 shrink-0 text-orange-500" />
          <input
            type="text"
            value={searchQuery}
            onChange={(e) => handleSearchInput(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === "Enter") {
                e.preventDefault();
                void handleSearchSubmit();
              }
            }}
            onFocus={() => searchQuery.trim() && setShowDropdown(true)}
            onBlur={() => setTimeout(() => setShowDropdown(false), 200)}
            placeholder="Joy, ko'cha, tuman yoki uy raqamini yozib qidiring..."
            className="min-w-0 flex-1 bg-transparent py-1.5 text-sm outline-none placeholder:text-zinc-400 dark:text-white"
          />
          {searching && (
            <span className="h-4 w-4 shrink-0 animate-spin rounded-full border-2 border-orange-400 border-t-transparent" />
          )}
          {searchQuery && !searching && (
            <button
              type="button"
              aria-label="Tozalash"
              onClick={() => {
                setSearchQuery("");
                setSearchResults([]);
                setShowDropdown(false);
              }}
              className="rounded-lg p-1 text-zinc-400 hover:bg-zinc-100 hover:text-zinc-700 dark:hover:bg-zinc-800 dark:hover:text-zinc-200"
            >
              <X className="h-4 w-4" />
            </button>
          )}
          <button
            type="button"
            onClick={() => void handleSearchSubmit()}
            disabled={!searchQuery.trim() || searching}
            className="shrink-0 rounded-xl border border-orange-500/45 bg-orange-500/15 px-3.5 py-1.5 text-xs font-semibold text-orange-600 backdrop-blur-md transition hover:border-orange-500/75 hover:bg-orange-500/25 disabled:opacity-50 dark:border-orange-400/40 dark:text-orange-300"
          >
            Qidirish
          </button>
        </div>

        {/* Qidiruv natijalari */}
        {showDropdown && searchResults.length > 0 && (
          <div className="absolute left-0 right-0 top-full z-[9999] mt-1.5 max-h-60 overflow-y-auto rounded-2xl border border-zinc-200 bg-white shadow-2xl dark:border-zinc-700 dark:bg-zinc-900">
            {searchResults.map((r) => (
              <button
                key={r.id}
                type="button"
                onMouseDown={() => void handleSelectResult(r)}
                className="flex w-full items-start gap-2.5 border-b border-zinc-100 px-4 py-2.5 text-left text-sm last:border-b-0 hover:bg-orange-50 dark:border-zinc-800 dark:hover:bg-zinc-800"
              >
                <MapPin className="mt-0.5 h-4 w-4 shrink-0 text-orange-500" />
                <div className="min-w-0">
                  <div className="truncate font-medium text-zinc-800 dark:text-zinc-100">
                    {r.label}
                  </div>
                  {r.sublabel && (
                    <div className="truncate text-xs text-zinc-500 dark:text-zinc-400">
                      {r.sublabel}
                    </div>
                  )}
                </div>
              </button>
            ))}
          </div>
        )}
        {showDropdown && !searching && searchQuery.trim() && searchResults.length === 0 && (
          <div className="absolute left-0 right-0 top-full z-[9999] mt-1.5 rounded-2xl border border-zinc-200 bg-white px-4 py-3 text-sm text-zinc-500 shadow-2xl dark:border-zinc-700 dark:bg-zinc-900">
            Hech narsa topilmadi — boshqa nom yoki tuman nomini qo‘shib yozing
          </div>
        )}
      </div>

      {/* Status + Layer switch + Locate button */}
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2 text-xs text-zinc-500 dark:text-zinc-400">
          <MapPin className="h-3.5 w-3.5 shrink-0 text-orange-500" />
          <span>{geoStatus}</span>
        </div>
        <div className="flex items-center gap-2">
          <div className="inline-flex items-center rounded-xl border border-zinc-200 bg-white p-0.5 text-xs dark:border-zinc-700 dark:bg-zinc-900">
            <button
              type="button"
              onClick={() => switchLayerMode("roadmap")}
              className={`inline-flex items-center gap-1 rounded-lg px-2.5 py-1 font-medium transition ${
                layerMode === "roadmap"
                  ? "bg-orange-500/20 text-orange-600 dark:text-orange-300"
                  : "text-zinc-500 hover:text-zinc-800 dark:text-zinc-400 dark:hover:text-zinc-200"
              }`}
            >
              <Layers className="h-3 w-3" />
              Xarita
            </button>
            <button
              type="button"
              onClick={() => switchLayerMode("hybrid")}
              className={`rounded-lg px-2.5 py-1 font-medium transition ${
                layerMode === "hybrid"
                  ? "bg-orange-500/20 text-orange-600 dark:text-orange-300"
                  : "text-zinc-500 hover:text-zinc-800 dark:text-zinc-400 dark:hover:text-zinc-200"
              }`}
            >
              Sun’iy yo‘ldosh
            </button>
          </div>
          <button
            type="button"
            disabled={locating}
            onClick={() => locateUser(true)}
            className="inline-flex items-center gap-1.5 rounded-xl border border-orange-500/45 bg-orange-500/15 px-3 py-1.5 text-xs font-semibold text-orange-600 backdrop-blur-md transition hover:border-orange-500/75 hover:bg-orange-500/25 disabled:opacity-50 dark:border-orange-400/40 dark:text-orange-300"
          >
            <LocateFixed className="h-3.5 w-3.5" />
            {locating ? "Aniqlanmoqda..." : "Mening joylashuvim"}
          </button>
        </div>
      </div>

      {/* Map container */}
      <div
        ref={containerRef}
        className="h-64 w-full overflow-hidden rounded-2xl border border-zinc-200 sm:h-80 lg:h-96 dark:border-zinc-800"
        style={{ zIndex: 1 }}
      />

      {/* Legend */}
      <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] text-zinc-500 dark:text-zinc-400">
        <div className="flex items-center gap-4">
          <span className="inline-flex items-center gap-1.5">
            <span className="inline-block h-2.5 w-2.5 rounded-full bg-blue-600 ring-2 ring-blue-500/30" />
            Siz turgan joy {userCoords ? `(${userCoords[0]}, ${userCoords[1]})` : ""}
          </span>
          <span className="inline-flex items-center gap-1.5">
            <span className="inline-block h-2.5 w-2.5 rounded-full bg-orange-500" />
            Yetkazib berish nuqtasi
          </span>
        </div>
        {latitude !== null && longitude !== null ? (
          <span className="font-mono text-zinc-700 dark:text-zinc-300">
            {latitude.toFixed(5)}, {longitude.toFixed(5)}
          </span>
        ) : (
          <span className="text-amber-600 dark:text-amber-400">
            Xaritadan yetkazib berish nuqtasini bosing
          </span>
        )}
      </div>
    </div>
  );
}
