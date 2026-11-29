export const BRANCH_FIELDS = [
  { id: "name", label: "Nazwa sklepu" },
  { id: "street", label: "Ulica" },
  { id: "postalCode", label: "Kod pocztowy" },
  { id: "city", label: "Miasto" },
  { id: "latitude", label: "Szerokość (latitude)" },
  { id: "longitude", label: "Długość (longitude)" },
];

export const BRANCH_LABEL_PARTS = [
  { id: "name", label: "Nazwa sklepu" },
  { id: "street", label: "Ulica" },
  { id: "postalCode", label: "Kod pocztowy" },
  { id: "city", label: "Miasto" },
];

export const DEFAULT_LABEL_PARTS = BRANCH_LABEL_PARTS.map((part) => part.id);

export function labelPartsOf(settings) {
  const raw = settings?.labelParts;
  if (!Array.isArray(raw)) return DEFAULT_LABEL_PARTS;
  const picked = new Set(raw.map((id) => String(id)));
  const parts = DEFAULT_LABEL_PARTS.filter((id) => picked.has(id));
  return parts.length ? parts : DEFAULT_LABEL_PARTS;
}

export function emptyMapping() {
  return Object.fromEntries(BRANCH_FIELDS.map((field) => [field.id, ""]));
}

export function fold(value) {
  return String(value || "")
    .toLocaleLowerCase("pl")
    .normalize("NFD")
    .replace(/\p{M}/gu, "")
    .replace(/ł/g, "l");
}

export function branchLabel(branch, parts) {
  const selected = new Set(parts == null ? DEFAULT_LABEL_PARTS : labelPartsOf({ labelParts: parts }));
  const name = selected.has("name") ? String(branch?.name || "").trim() : "";
  const street = selected.has("street") ? String(branch?.street || "").trim() : "";
  const postal = selected.has("postalCode") ? String(branch?.postalCode || "").trim() : "";
  const city = selected.has("city") ? String(branch?.city || "").trim() : "";
  const place = [street, [postal, city].filter(Boolean).join(" ")].filter(Boolean).join(", ");
  if (name && place) return `${name} — ${place}`;
  return name || place;
}

function coordinate(value) {
  if (value == null || value === "") return null;
  const number = Number(value);
  return Number.isFinite(number) ? number : null;
}

export function publicBranch(row) {
  const branch = {
    id: String(row?.id || ""),
    name: String(row?.name || ""),
    street: String(row?.street || ""),
    postalCode: String(row?.postalCode || ""),
    city: String(row?.city || ""),
    lat: coordinate(row?.lat),
    lng: coordinate(row?.lng),
  };
  branch.label = String(row?.label || branchLabel(branch));
  return branch;
}

export function surveyUsesBranches(survey) {
  return (survey?.pages || []).some((page) => (page.questions || []).some((question) => question.type === "branch"));
}

export function attachBranchOptions(survey, branches) {
  if (!surveyUsesBranches(survey)) return survey;
  const rows = (Array.isArray(branches) ? branches : []).filter((branch) => branch?.id);
  return {
    ...survey,
    pages: (survey.pages || []).map((page) => ({
      ...page,
      questions: (page.questions || []).map((question) => {
        if (question.type !== "branch") return question;
        const parts = labelPartsOf(question.settings);
        const options = rows.map((branch) => ({
          id: String(branch.id),
          label: branchLabel(branch, parts) || branch.name || String(branch.id),
        }));
        return { ...question, options };
      }),
    })),
  };
}

function headerFold(header) {
  return fold(header)
    .replace(/[_./-]+/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

function resolveColumn(column, headers) {
  const wanted = String(column || "").trim();
  if (!wanted) return "";
  if (headers.includes(wanted)) return wanted;
  const folded = fold(wanted);
  return headers.find((header) => fold(header) === folded) || "";
}

export function acceptMapping(input, headers) {
  const source = input?.mapping && typeof input.mapping === "object" ? input.mapping : input;
  const mapping = emptyMapping();
  const used = new Set();
  for (const field of BRANCH_FIELDS) {
    const column = resolveColumn(source?.[field.id], headers);
    if (!column || used.has(column)) continue;
    mapping[field.id] = column;
    used.add(column);
  }
  return mapping;
}

export function fillMapping(primary, fallback) {
  const mapping = emptyMapping();
  const used = new Set();
  for (const field of BRANCH_FIELDS) {
    const column = primary?.[field.id] || "";
    if (!column || used.has(column)) continue;
    mapping[field.id] = column;
    used.add(column);
  }
  for (const field of BRANCH_FIELDS) {
    if (mapping[field.id]) continue;
    const column = fallback?.[field.id] || "";
    if (!column || used.has(column)) continue;
    mapping[field.id] = column;
    used.add(column);
  }
  return mapping;
}

export function normalizeMapping(input, headers) {
  const allowed = new Set(headers);
  const used = new Set();
  const mapping = emptyMapping();
  const source = input && typeof input === "object" ? input : {};
  for (const field of BRANCH_FIELDS) {
    const column = String(source[field.id] ?? "").trim();
    if (!column) continue;
    if (!allowed.has(column)) return { error: `Kolumna „${column}” nie występuje w pliku` };
    if (used.has(column)) return { error: "Każdą kolumnę można przypisać tylko do jednego pola" };
    used.add(column);
    mapping[field.id] = column;
  }
  if (!mapping.name) return { error: "Wskaż kolumnę z nazwą sklepu" };
  return { mapping };
}

const HEADER_CHECKS = {
  latitude: (text) => text === "lat" || text === "latitude" || text.includes("szerokosc") || text.includes("szer geogr"),
  longitude: (text) => ["lng", "lon", "long", "longitude"].includes(text) || text.includes("dlugosc") || text.includes("dl geogr"),
  postalCode: (text) => text === "kod" || text === "zip" || text.includes("kod poczt") || text.includes("postal") || text.includes("zip code"),
  city: (text) => text === "miasto" || text === "city" || text.includes("miejscowosc"),
  street: (text) => text === "ulica" || text === "street" || text === "adres" || text === "address" || text.startsWith("ulica ") || text.startsWith("adres "),
};

const NAME_TIERS = [
  (text) => text.includes("nazwa sklepu") || text.includes("nazwa oddzialu") || text.includes("store name"),
  (text) => text === "nazwa" || text === "sklep" || text === "oddzial" || text === "store" || text === "name" || text === "placowka",
  (text) => text.includes("sklep") || text.includes("oddzial") || text.includes("placowka"),
];

export function heuristicMapping(headers) {
  const mapping = emptyMapping();
  const used = new Set();
  const folded = (Array.isArray(headers) ? headers : []).map((header) => ({ header, text: headerFold(header) }));
  const take = (field, test) => {
    if (mapping[field]) return;
    const match = folded.find((item) => !used.has(item.header) && test(item.text));
    if (!match) return;
    mapping[field] = match.header;
    used.add(match.header);
  };
  for (const field of ["latitude", "longitude", "postalCode", "city", "street"]) take(field, HEADER_CHECKS[field]);
  for (const test of NAME_TIERS) take("name", test);
  return mapping;
}

export function branchHaystack(branch) {
  return fold([branch?.name, branch?.street, branch?.postalCode, branch?.city, branch?.label].filter(Boolean).join(" "));
}

export function branchMatches(branch, query) {
  const tokens = fold(query).split(/\s+/).filter(Boolean);
  if (!tokens.length) return true;
  const haystack = branchHaystack(branch);
  return tokens.every((token) => haystack.includes(token));
}

export function distanceKm(from, to) {
  const lat1 = Number(from?.lat);
  const lng1 = Number(from?.lng);
  const lat2 = Number(to?.lat);
  const lng2 = Number(to?.lng);
  if (![lat1, lng1, lat2, lng2].every(Number.isFinite)) return null;
  const rad = (deg) => (deg * Math.PI) / 180;
  const dLat = rad(lat2 - lat1);
  const dLng = rad(lng2 - lng1);
  const a = Math.sin(dLat / 2) ** 2 + Math.cos(rad(lat1)) * Math.cos(rad(lat2)) * Math.sin(dLng / 2) ** 2;
  const clamped = Math.min(1, Math.max(0, a));
  return 6371 * 2 * Math.atan2(Math.sqrt(clamped), Math.sqrt(1 - clamped));
}

export function formatDistance(km) {
  if (km == null || Number.isNaN(km)) return "";
  if (km < 1) {
    const meters = Math.max(1, Math.round(km * 1000));
    return `${meters.toLocaleString("pl-PL")} m`;
  }
  return `${km.toLocaleString("pl-PL", { maximumFractionDigits: km < 10 ? 1 : 0 })} km`;
}
