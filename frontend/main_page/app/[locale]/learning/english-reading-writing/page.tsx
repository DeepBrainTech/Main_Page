import type { Metadata } from "next";
import EnglishReadingWritingPreview from "@/components/features/learning/EnglishReadingWritingPreview";

export const metadata: Metadata = {
  title: "English Reading & Writing",
};

export default function EnglishReadingWritingPage() {
  return <EnglishReadingWritingPreview />;
}
