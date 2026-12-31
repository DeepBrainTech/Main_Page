import type { Metadata } from "next";
import EnglishReadingWritingCourse from "@/components/features/learning/EnglishReadingWritingCourse";

export const metadata: Metadata = {
  title: "English Reading & Writing",
};

export default function EnglishReadingWritingPage() {
  return <EnglishReadingWritingCourse />;
}
