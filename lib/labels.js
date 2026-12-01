export const QUESTION_TYPES = [
  { id: "single", label: "Jeden wybór", description: "Jedna odpowiedź z listy." },
  { id: "multi", label: "Wiele wyborów", description: "Kilka odpowiedzi z listy." },
  { id: "dropdown", label: "Lista rozwijana", description: "Jedna odpowiedź z rozwijanej listy." },
  { id: "branch", label: "Wybierz oddział", description: "Wybór oddziału z katalogu firmy." },
  { id: "short_text", label: "Tekst krótki", description: "Krótka odpowiedź w jednym wierszu." },
  { id: "long_text", label: "Tekst długi", description: "Dłuższa wypowiedź." },
  { id: "probe", label: "Pogłębienie odpowiedzi AI", description: "Dopytuje, gdy odpowiedź jest zbyt krótka." },
  { id: "rating", label: "Ocena", description: "Ocena na skali gwiazdek." },
  { id: "nps", label: "NPS", description: "Skala od 0 do 10." },
  { id: "matrix", label: "Macierz", description: "Te same odpowiedzi dla wielu wierszy." },
  { id: "ranking", label: "Ranking", description: "Ułożenie opcji od najważniejszej." },
  { id: "maxdiff", label: "MaxDiff", description: "Najważniejsza i najmniej ważna cecha." },
  { id: "date", label: "Data", description: "Wybór daty." },
  { id: "email", label: "E-mail", description: "Adres e-mail." },
  { id: "number", label: "Liczba", description: "Odpowiedź liczbowa." },
  { id: "audio", label: "Audio", description: "Nagranie głosu." },
  { id: "video", label: "Wideo", description: "Nagranie obrazu i głosu." },
  { id: "file", label: "Plik", description: "Wysłanie pliku." },
  { id: "html", label: "HTML", description: "Własny HTML, CSS i JavaScript." },
  { id: "text", label: "Paragraf", description: "Tytuł i opis na stronie." },
];

export const TYPE_IDS = new Set(QUESTION_TYPES.map((item) => item.id));

export function isContentBlock(type) {
  return type === "html" || type === "text";
}
export const CHOICE_TYPES = new Set(["single", "multi", "dropdown", "ranking"]);

export const ROLE_LABELS = {
  owner: "Właściciel",
  editor: "Edytor",
  viewer: "Obserwator",
};

export const STATUS_LABELS = {
  draft: "Wyłączone",
  open: "Włączone",
  closed: "Wyłączone",
};

export const RECIPIENT_LABELS = {
  pending: "Nie wysłano",
  sent: "Wysłano",
  opened: "Otwarto",
  rejected: "Odrzucono",
  started: "Rozpoczęto",
  completed: "Ukończono",
};

export const CAMPAIGN_PHASES = {
  draft: "Szkic",
  scheduled: "Zaplanowana",
  sending: "W trakcie",
  sent: "Wysłana",
  paused: "Wstrzymana",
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
