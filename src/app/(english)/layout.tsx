import type { Metadata } from "next";
import { RootDocument, rootDocumentMetadata } from "@/components/RootDocument";

export const metadata: Metadata = rootDocumentMetadata;

export default function EnglishRootLayout({
  children,
}: Readonly<{ children: React.ReactNode }>) {
  return <RootDocument locale="en">{children}</RootDocument>;
}
