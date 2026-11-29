export function AttributeTags({ keys }) {
  if (!keys?.length) return null;
  const shown = keys.slice(0, 12);
  return (
    <p className="text-xs text-muted">
      Znaczniki kontaktu: {shown.map((key) => `{{${key}}}`).join(", ")}
      {keys.length > shown.length ? "…" : ""}
    </p>
  );
}
