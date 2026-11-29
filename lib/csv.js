function delimiterOf(headerLine) {
  let semi = 0;
  let comma = 0;
  let quoted = false;
  for (let index = 0; index < headerLine.length; index += 1) {
    const char = headerLine[index];
    if (char === '"') {
      if (quoted && headerLine[index + 1] === '"') {
        index += 1;
        continue;
      }
      quoted = !quoted;
    } else if (!quoted && char === ";") semi += 1;
    else if (!quoted && char === ",") comma += 1;
  }
  return semi >= comma ? ";" : ",";
}

export function parseCsvTable(text) {
  const clean = String(text || "").replace(/^\uFEFF/, "");
  if (!clean.trim()) return [];
  let headerEnd = clean.length;
  let quoted = false;
  for (let index = 0; index < clean.length; index += 1) {
    const char = clean[index];
    if (char === '"') {
      if (quoted && clean[index + 1] === '"') {
        index += 1;
        continue;
      }
      quoted = !quoted;
    } else if (!quoted && (char === "\n" || char === "\r")) {
      headerEnd = index;
      break;
    }
  }
  const delimiter = delimiterOf(clean.slice(0, headerEnd));
  const rows = [];
  let row = [];
  let cell = "";
  quoted = false;
  for (let index = 0; index < clean.length; index += 1) {
    const char = clean[index];
    if (quoted) {
      if (char === '"') {
        if (clean[index + 1] === '"') {
          cell += '"';
          index += 1;
        } else quoted = false;
      } else cell += char;
    } else if (char === '"') quoted = true;
    else if (char === delimiter) {
      row.push(cell);
      cell = "";
    } else if (char === "\n" || char === "\r") {
      if (char === "\r" && clean[index + 1] === "\n") index += 1;
      row.push(cell);
      rows.push(row);
      row = [];
      cell = "";
    } else cell += char;
  }
  if (cell.length || row.length) {
    row.push(cell);
    rows.push(row);
  }
  return rows.filter((item) => item.some((value) => String(value).trim()));
}
