import sanitizeHtml from "sanitize-html";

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
 * Sanitizes upstream AniList HTML descriptions with an explicit
 * tag/attribute allowlist and https?-only URI policy.
 */
export function sanitizeAnimeHtml(html?: string | null): string {
  if (!html) return "";

  return sanitizeHtml(html, {
    allowedTags: ALLOWED_TAGS,
    allowedAttributes: { a: ALLOWED_ATTR },
    allowedSchemes: ["http", "https"],
    allowedSchemesAppliedToAttributes: ["href"],
    allowProtocolRelative: false,
    transformTags: {
      a: (tagName, attributes) => {
        const safeAttributes = { ...attributes };
        if (!/^https?:\/\//i.test(safeAttributes.href ?? "")) {
          delete safeAttributes.href;
        }
        if (safeAttributes.target === "_blank") {
          safeAttributes.rel = "noopener noreferrer";
        }
        return { tagName, attribs: safeAttributes };
      },
    },
  });
}
