import { getLocale, getTranslations } from "next-intl/server";
import FinalTrainingCta from "@/components/landing/final_training/FinalTrainingCta";
import LandingFooter from "@/components/landing/footer/LandingFooter";
import LandingHeader from "@/components/landing/hero/LandingHeader";
import BrainGamesArticle from "@/components/landing/blog/BrainGamesArticle";

export async function generateMetadata() {
  const t = await getTranslations("figmaHome.article");
  const locale = await getLocale();
  const title = t("title");
  return {
    title,
    alternates: {
      canonical: `/${locale}/blog`,
      languages: { en: "/en/blog", zh: "/zh/blog", "x-default": "/en/blog" },
    },
  };
}

export default function BlogPage() {
  return (
    <div className="min-h-screen bg-white">
      <LandingHeader />
      <main>
        <BrainGamesArticle />
        <FinalTrainingCta variant="blog" />
      </main>
      <LandingFooter />
    </div>
  );
}
