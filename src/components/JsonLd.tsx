/**
 * JSON-LD must never be able to close its own script tag. Escaping "<" as
 * "\u003c" keeps the JSON valid and prevents a "</script>" inside any
 * payload string from ending the block early.
 */
function safeJsonLd(data: unknown): string {
  return JSON.stringify(data).replace(/</g, "\\u003c");
}

export function JsonLd({ data }: { data: unknown }) {
  return (
    <script
      type="application/ld+json"
      dangerouslySetInnerHTML={{ __html: safeJsonLd(data) }}
    />
  );
}
