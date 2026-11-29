export const QUESTION_TYPES = [
  { id: "single", label: "Jeden wybór" },
  { id: "multi", label: "Wiele wyborów" },
  { id: "dropdown", label: "Lista rozwijana" },
  { id: "branch", label: "Wybierz oddział" },
  { id: "short_text", label: "Tekst krótki" },
  { id: "long_text", label: "Tekst długi" },
  { id: "rating", label: "Ocena" },
  { id: "nps", label: "NPS" },
  { id: "matrix", label: "Macierz" },
  { id: "ranking", label: "Ranking" },
  { id: "maxdiff", label: "MaxDiff" },
  { id: "date", label: "Data" },
  { id: "email", label: "E-mail" },
  { id: "number", label: "Liczba" },
];

export const TYPE_IDS = new Set(QUESTION_TYPES.map((item) => item.id));
export const CHOICE_TYPES = new Set(["single", "multi", "dropdown", "ranking"]);

export const ROLE_LABELS = {
  owner: "Właściciel",
  editor: "Edytor",
  viewer: "Obserwator",
};

export const STATUS_LABELS = {
  draft: "Szkic",
  open: "Otwarta",
  closed: "Zamknięta",
};

export const RECIPIENT_LABELS = {
  pending: "Oczekuje",
  sent: "Wysłano",
  opened: "Otwarto",
  completed: "Wypełniono",
};

export const COLLECTOR_LABELS = {
  link: "Link",
  email: "Email",
  embed: "Iframe",
  widget: "Widget",
};

export function typeLabel(type) {
  return QUESTION_TYPES.find((item) => item.id === type)?.label || "Pytanie";
}

export function statusLabel(status) {
  return STATUS_LABELS[status] || status;
}

export function roleLabel(role) {
  return ROLE_LABELS[role] || role;
}

export function formatDate(value) {
  if (!value) return "—";
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return "—";
  return new Intl.DateTimeFormat("pl-PL", {
    dateStyle: "medium",
    timeStyle: "short",
  }).format(date);
}
