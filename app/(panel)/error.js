"use client";

export default function PanelError({ error }) {
  const message = error?.message || "";
  const text = message.includes("MONGODB_URI") || message.includes("AUTH_SECRET")
    ? message
    : "Odśwież stronę albo sprawdź połączenie z bazą.";
  return (
    <div className="mx-auto max-w-lg rounded-2xl border border-line bg-card p-6">
      <h1 className="text-lg font-semibold">Coś poszło nie tak</h1>
      <p className="mt-2 text-sm text-muted">{text}</p>
    </div>
  );
}
