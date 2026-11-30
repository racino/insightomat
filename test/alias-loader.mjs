import { stat } from "node:fs/promises";
import { fileURLToPath } from "node:url";

export async function resolve(specifier, context, nextResolve) {
  if (specifier.startsWith("@/")) {
    const bare = specifier.slice(2);
    const file = bare.endsWith(".js") ? bare : `${bare}.js`;
    const fileUrl = new URL(`../${file}`, import.meta.url);
    try {
      await stat(fileURLToPath(fileUrl));
      return nextResolve(fileUrl.href, context);
    } catch {
      return nextResolve(new URL(`../${bare}/index.js`, import.meta.url).href, context);
    }
  }
  return nextResolve(specifier, context);
}
