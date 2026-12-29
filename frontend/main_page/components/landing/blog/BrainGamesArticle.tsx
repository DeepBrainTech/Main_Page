import Image from "next/image";
import { useTranslations } from "next-intl";

const sections = [
  { key: "intro", image: "games" },
  { key: "challenge" },
  { key: "freefall", image: "freefall" },
  { key: "classic", image: "classic-tour", position: "top" },
  { key: "math", image: "math-tour", position: "top" },
  { key: "numblast", image: "numblast" },
] as const;

export default function BrainGamesArticle() {
  const t = useTranslations("figmaHome.article");

  return (
    <article className="font-app-body mx-auto w-full max-w-[79rem] px-5 py-12 text-lg leading-8 text-black sm:px-8 lg:pb-32 lg:pt-[5.375rem] lg:text-xl">
      <header className="font-figma-heading mb-12 lg:mb-20">
        <h1 className="text-[clamp(2rem,1.25rem+2vw,3.25rem)] font-bold leading-[1.1]">
          {t("title")}
        </h1>
        <div className="mt-8 flex flex-wrap items-center gap-x-5 gap-y-1 text-base leading-normal sm:text-lg">
          <time dateTime="2026-12-31" className="font-semibold">{t("date")}</time>
          <span>{t("author")}</span>
          <span className="text-[#737373]">{t("readingTime")}</span>
        </div>
      </header>
      <div className="space-y-10 lg:space-y-[3.75rem]">
        {sections.map((section) => (
          <div key={section.key}>
            {section.key !== "math" && (
              <h2 className="mb-6 text-2xl font-semibold leading-normal">{t(`${section.key}.heading`)}</h2>
            )}
            <div className="space-y-5">
              {t(`${section.key}.body`).split("\n").map((paragraph) => (
                <p key={paragraph}>{paragraph}</p>
              ))}
            </div>
            {"image" in section && (
              <div className={`relative mt-10 overflow-hidden rounded-[1.25rem] lg:mt-[3.75rem] ${
                section.key === "intro" ? "aspect-[2527/1102]" : "aspect-[40/19]"
              }`}>
                <Image
                  src={`/landing/blog/${section.image}.png`}
                  alt={t(`${section.key}.alt`)}
                  fill
                  sizes="(max-width: 1264px) 100vw, 1200px"
                  className="object-cover"
                  style={{ objectPosition: "position" in section ? section.position : "center" }}
                />
              </div>
            )}
          </div>
        ))}
        <section>
          <h2 className="mb-6 text-2xl font-semibold leading-normal">{t("faq.heading")}</h2>
          <dl className="space-y-6">
            {(["chess", "strategy", "words"] as const).map((key) => (
              <div key={key}>
                <dt className="mb-2 font-medium">{t(`faq.${key}.question`)}</dt>
                <dd>{t(`faq.${key}.answer`)}</dd>
              </div>
            ))}
          </dl>
        </section>
      </div>
    </article>
  );
}
