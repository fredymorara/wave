import DOMPurify from "isomorphic-dompurify";

const ALLOWED_TAGS = [
  "p",
  "br",
  "i",
  "em",
  "b",
  "strong",
  "u",
  "ul",
  "ol",
  "li",
  "blockquote",
  "a",
];

const ALLOWED_ATTR = ["href", "target", "rel"];

/**
 * Sanitizes upstream AniList HTML descriptions using DOMPurify with an
 * explicit tag/attribute allowlist and https?-only URI policy.
 */
export function sanitizeAnimeHtml(html?: string | null): string {
  if (!html) return "";

  return DOMPurify.sanitize(html, {
    ALLOWED_TAGS,
    ALLOWED_ATTR,
    ALLOWED_URI_REGEXP: /^https?:\/\//i,
    ALLOW_DATA_ATTR: false,
  });
}
