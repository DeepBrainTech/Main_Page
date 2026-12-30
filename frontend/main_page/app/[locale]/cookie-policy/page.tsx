import { getTranslations } from "next-intl/server";
import LegalPage from "@/components/LegalPage";

export async function generateMetadata() {
  const t = await getTranslations("settings");
  return { title: t("cookiePolicy"), robots: { index: false } };
}

export default function Page() {
  return <LegalPage policy="cookies" />;
}
