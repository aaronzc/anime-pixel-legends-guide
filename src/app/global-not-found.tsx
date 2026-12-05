import type { Metadata } from "next";
import Link from "next/link";
import { RootDocument, rootDocumentMetadata } from "@/components/RootDocument";
import { getMessages } from "@/lib/i18n/messages";

const copy = getMessages("en").common.notFound;

export const metadata: Metadata = {
  ...rootDocumentMetadata,
  title: copy.title,
  robots: { index: false, follow: true },
};

/**
 * The export needs one 404 document, and this site has TWO root layouts (one
 * per route group) because <html lang> differs per locale. A global not-found
 * document is the supported way to give the shared 404 the same head, icons
 * and ownership tags as every other page.
 */
export default function GlobalNotFound() {
  return (
    <RootDocument locale="en">
      <main className="mx-auto min-h-[60vh] max-w-3xl px-4 py-16 md:px-6">
        <h1 className="font-display text-3xl font-extrabold text-foam">{copy.h1}</h1>
        <p className="mt-4 text-base text-ink-muted">{copy.body}</p>
        <p className="mt-6">
          <Link href="/" className="inline-link">
            {copy.home}
          </Link>
        </p>
      </main>
    </RootDocument>
  );
}
