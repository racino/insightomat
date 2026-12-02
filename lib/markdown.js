const MAX_DEPTH = 8;

function safeUrl(value) {
  const href = String(value || "").trim();
  if (href.startsWith("/") && !href.startsWith("//") && !href.startsWith("/\\")) return href;
  try {
    const url = new URL(href);
    if (url.protocol === "http:" || url.protocol === "https:" || url.protocol === "mailto:") return href;
  } catch {
    // adres nie jest linkiem
  }
  return "";
}

function boundary(char, marker) {
  if (!char) return false;
  if (marker === "_") return /[\p{L}\p{N}_]/u.test(char);
  return /[\p{L}\p{N}]/u.test(char);
}

function wrap(text, index, marker) {
  if (!text.startsWith(marker, index)) return null;
  if (boundary(text[index - 1], marker[0])) return null;
  const start = index + marker.length;
  const end = text.indexOf(marker, start);
  if (end <= start) return null;
  const inner = text.slice(start, end);
  if (!inner.trim() || inner.includes("\n") || /^\s|\s$/.test(inner)) return null;
  const next = end + marker.length;
  if (boundary(text[next], marker[0])) return null;
  return { inner, next };
}

function autolink(text, index) {
  const match = /^https?:\/\/[^\s<>]+/.exec(text.slice(index));
  if (!match) return null;
  const href = match[0].replace(/[.,;:!?)]+$/, "");
  if (!safeUrl(href)) return null;
  return { href, next: index + href.length };
}

function parseInlines(text, depth = 0) {
  const nodes = [];
  let buffer = "";
  let index = 0;
  function flush() {
    if (!buffer) return;
    nodes.push({ type: "text", text: buffer });
    buffer = "";
  }
  while (index < text.length) {
    const rest = text.slice(index);
    if (text[index] === "\n") {
      flush();
      nodes.push({ type: "break" });
      index += 1;
      continue;
    }
    if (text[index] === "`") {
      const end = text.indexOf("`", index + 1);
      if (end > index + 1 && !text.slice(index + 1, end).includes("\n")) {
        flush();
        nodes.push({ type: "code", text: text.slice(index + 1, end) });
        index = end + 1;
        continue;
      }
    }
    if (depth < MAX_DEPTH) {
      const strong = wrap(text, index, "**") || wrap(text, index, "__");
      if (strong) {
        flush();
        nodes.push({ type: "strong", children: parseInlines(strong.inner, depth + 1) });
        index = strong.next;
        continue;
      }
      const em = wrap(text, index, "*") || wrap(text, index, "_");
      if (em) {
        flush();
        nodes.push({ type: "em", children: parseInlines(em.inner, depth + 1) });
        index = em.next;
        continue;
      }
    }
    const link = /^\[([^\]\n]+)\]\(([^)\s]+)\)/.exec(rest);
    if (link) {
      const href = safeUrl(link[2]);
      if (href) {
        flush();
        nodes.push({ type: "link", href, children: parseInlines(link[1], depth + 1) });
        index += link[0].length;
        continue;
      }
    }
    const url = autolink(text, index);
    if (url) {
      flush();
      nodes.push({ type: "link", href: url.href, children: [{ type: "text", text: url.href }] });
      index = url.next;
      continue;
    }
    buffer += text[index];
    index += 1;
  }
  flush();
  return nodes;
}

function fence(lines, index) {
  const open = lines[index].match(/^\s{0,3}```([\w-]*)\s*$/);
  if (!open) return null;
  const body = [];
  let next = index + 1;
  while (next < lines.length && !/^\s{0,3}```\s*$/.test(lines[next])) {
    body.push(lines[next]);
    next += 1;
  }
  if (next < lines.length) next += 1;
  return { block: { type: "code", text: body.join("\n") }, next };
}

function listMarker(line) {
  const match = /^(\s*)([-*+]|\d+[.)])\s+(.*)$/.exec(line);
  if (!match) return null;
  return { indent: match[1].replace(/\t/g, "  ").length, ordered: /\d/.test(match[2]), text: match[3] };
}

function parseList(lines, index) {
  const first = listMarker(lines[index]);
  if (!first) return null;
  const { ordered, indent } = first;
  const items = [];
  let next = index;
  while (next < lines.length) {
    const marker = listMarker(lines[next]);
    if (!marker || marker.indent < indent) break;
    if (marker.indent > indent) {
      if (!items.length) break;
      const nested = parseList(lines, next);
      if (!nested) break;
      items[items.length - 1].children = nested.block;
      next = nested.next;
      continue;
    }
    if (marker.ordered !== ordered) break;
    const task = /^\[([ xX])\]\s+(.*)$/.exec(marker.text);
    items.push({
      checked: task ? task[1].toLowerCase() === "x" : null,
      inlines: parseInlines(task ? task[2] : marker.text),
      children: null,
    });
    next += 1;
  }
  if (!items.length) return null;
  return { block: { type: "list", ordered, items }, next };
}

function splitRow(line) {
  let value = line.trim();
  if (value.startsWith("|")) value = value.slice(1);
  if (value.endsWith("|")) value = value.slice(0, -1);
  return value.split("|").map((cell) => parseInlines(cell.trim()));
}

function tableSeparator(line) {
  return /^\s*\|?\s*:?-{3,}:?\s*(\|\s*:?-{3,}:?\s*)+\|?\s*$/.test(line);
}

function table(lines, index) {
  if (!lines[index].includes("|") || !tableSeparator(lines[index + 1] || "")) return null;
  const header = splitRow(lines[index]);
  const rows = [];
  let next = index + 2;
  while (next < lines.length && lines[next].trim() && lines[next].includes("|") && !tableSeparator(lines[next])) {
    const row = splitRow(lines[next]);
    while (row.length < header.length) row.push([]);
    rows.push(row.slice(0, header.length));
    next += 1;
  }
  return { block: { type: "table", header, rows }, next };
}

function quote(lines, index) {
  const body = [];
  let next = index;
  while (next < lines.length && /^>\s?/.test(lines[next])) {
    body.push(lines[next].replace(/^>\s?/, ""));
    next += 1;
  }
  return { block: { type: "quote", inlines: parseInlines(body.join("\n")) }, next };
}

function isBlockStart(line) {
  return /^\s{0,3}```/.test(line)
    || /^\s{0,3}#{1,3}\s+\S/.test(line)
    || /^(?:---+|\*\*\*+)\s*$/.test(line.trim())
    || /^>\s?/.test(line)
    || Boolean(listMarker(line));
}

export function parseMarkdown(source) {
  const lines = String(source ?? "").replace(/\r\n?/g, "\n").split("\n");
  const blocks = [];
  let index = 0;
  while (index < lines.length) {
    const line = lines[index];
    if (!line.trim()) {
      index += 1;
      continue;
    }
    const code = fence(lines, index);
    if (code) {
      blocks.push(code.block);
      index = code.next;
      continue;
    }
    const heading = line.match(/^\s{0,3}(#{1,3})\s+(.+?)\s*#*\s*$/);
    if (heading && heading[2].trim()) {
      blocks.push({ type: "heading", level: heading[1].length, inlines: parseInlines(heading[2].trim()) });
      index += 1;
      continue;
    }
    if (/^(?:---+|\*\*\*+)\s*$/.test(line.trim())) {
      blocks.push({ type: "rule" });
      index += 1;
      continue;
    }
    if (/^>\s?/.test(line)) {
      const block = quote(lines, index);
      blocks.push(block.block);
      index = block.next;
      continue;
    }
    const list = parseList(lines, index);
    if (list) {
      blocks.push(list.block);
      index = list.next;
      continue;
    }
    const grid = table(lines, index);
    if (grid) {
      blocks.push(grid.block);
      index = grid.next;
      continue;
    }
    const paragraph = [];
    while (index < lines.length && lines[index].trim() && !isBlockStart(lines[index])) {
      paragraph.push(lines[index]);
      index += 1;
    }
    if (paragraph.length) blocks.push({ type: "paragraph", inlines: parseInlines(paragraph.join("\n")) });
  }
  return blocks;
}
