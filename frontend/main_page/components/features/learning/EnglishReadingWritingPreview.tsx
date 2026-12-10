"use client";

import { useTranslations } from "next-intl";
import CompleteProfileDialog from "@/components/features/profile/CompleteProfileDialog";
import { useAuth } from "@/hooks/useAuth";
import EnglishReadingWritingCourse from "./EnglishReadingWritingCourse";

export default function EnglishReadingWritingPreview() {
  const t = useTranslations("common");
  const { username, loading, needsProfileCompletion, refetch } = useAuth();

  if (loading) {
    return <div role="status" className="grid min-h-dvh place-items-center font-app-body text-[#555]">{t("loading")}</div>;
  }

  if (needsProfileCompletion) {
    return (
      <div className="grid min-h-dvh place-items-center p-4">
        <CompleteProfileDialog
          open
          initialUsername={username}
          onClose={() => {}}
          onSuccess={() => refetch()}
          required
        />
      </div>
    );
  }

  return <EnglishReadingWritingCourse />;
}
