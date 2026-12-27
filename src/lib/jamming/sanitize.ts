// Allow-list sanitiser for the description editor (bold, italic, underline, lists).
// Every tag is rebuilt from its name alone, so no attribute can survive.

const ALLOWED = new Set(["b", "strong", "i", "em", "u", "ul", "ol", "li", "br", "div", "p"]);
const TAG = /(<\/?[a-zA-Z][^<>]*>)/g;

const escapeText = (text: string) => text.replace(/</g, "&lt;").replace(/>/g, "&gt;");

export function sanitizeDescription(value?: string | null): string | null {
  if (!value) return null;
  const clean = value
    .replace(/<(script|style)\b[\s\S]*?<\/\1>/gi, "")
    .replace(/<!--[\s\S]*?-->/g, "")
    .split(TAG)
    .map((part, index) => {
      // split() with a capture group puts tags at the odd positions
      if (index % 2 === 0) return escapeText(part);
      const match = /^<(\/?)([a-zA-Z0-9]+)/.exec(part);
      if (!match) return "";
      const name = match[2].toLowerCase();
      return ALLOWED.has(name) ? `<${match[1]}${name}>` : "";
    })
    .join("")
    .trim();

  return plainText(clean) ? clean : null;
}

export function plainText(html?: string | null): string {
  return (html ?? "")
    .replace(/<[^>]*>/g, " ")
    .replace(/&nbsp;/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}
