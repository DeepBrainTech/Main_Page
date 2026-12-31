import { activityHeadingClass } from "./englishReadingTypography";
import { useId, type Ref } from "react";
import { useTranslations } from "next-intl";
import {
  ENGLISH_READING_SELF_ASSESSMENT_CHOICES,
  type EnglishReadingSelfAssessmentChoice,
} from "@/config/english-reading-writing/selfAssessment";

type Props = {
  headingRef: Ref<HTMLHeadingElement>;
  goals: readonly { id: string; label: string }[];
  getChoice: (goal: string) => string;
  onChoose: (goal: string, choice: EnglishReadingSelfAssessmentChoice) => void;
};

export default function EnglishReadingSelfAssessment({ headingRef, goals, getChoice, onChoose }: Props) {
  const t = useTranslations("learning.home.lessonSelfAssessmentMatrix");
  const id = useId();
  const instructionId = `${id}-instructions`;
  const home = useTranslations("learning.home");
  const title = home("lessonActivityTitle", { number: "8.2", title: home("lessonSelfAssessment") });

  return (
    <section className="@container mx-auto w-full max-w-[55rem] space-y-7 text-[#333] sm:space-y-10">
      <div className="space-y-4 text-lg leading-6">
        <h2 ref={headingRef} tabIndex={-1} className={`mb-10 ${activityHeadingClass}`}>{title}</h2>
        <p className="font-medium">{t("intro")}</p>
        <p id={instructionId} className="pt-2">{t("instructions")}</p>
      </div>
      <div className="overflow-hidden rounded-3xl border-2 border-[#BFD7EB]">
        <table aria-describedby={instructionId} className="w-full table-fixed border-collapse text-left text-sm leading-5 sm:text-base sm:leading-6 [&_tr>*]:border-r [&_tr>*]:border-b [&_tr>*]:border-[#BFD7EB] [&_tr>*:last-child]:border-r-0 [&_tbody_tr:last-child>*]:border-b-0">
          <caption className="sr-only">{title}</caption>
          <colgroup>
            <col className="w-[min(52%,calc(100%_-_8.4375rem))] @sm:w-[68.5%]" />
            <col span={3} />
          </colgroup>
          <thead className="bg-[#EDF4FC] text-[#045E96]">
            <tr>
              <th scope="col" className="h-[3.375rem] px-3 font-medium sm:px-4">{t("goalHeading")}</th>
              {ENGLISH_READING_SELF_ASSESSMENT_CHOICES.map((choice) => (
                <th key={choice} id={`${id}-${choice}`} scope="col" className="px-0.5 text-center text-xs font-medium sm:px-2 sm:text-base">
                  {t(`choices.${choice}`)}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {goals.map((goal) => {
              const rowId = `${id}-${goal.id}`;
              const selected = getChoice(goal.id);
              return (
                <tr key={goal.id}>
                  <th id={rowId} scope="row" className="h-[4.5rem] break-words bg-[#EDF4FC] p-3 font-medium sm:p-4">
                    {goal.label}
                  </th>
                  {ENGLISH_READING_SELF_ASSESSMENT_CHOICES.map((choice) => (
                    <td key={choice} className="bg-white p-0">
                      <label className="flex min-h-11 cursor-pointer items-center justify-center">
                        <input
                          type="radio"
                          name={rowId}
                          value={choice}
                          aria-labelledby={`${rowId} ${id}-${choice}`}
                          checked={selected === choice}
                          onChange={() => onChoose(goal.id, choice)}
                          className="size-5 cursor-pointer accent-[#045E96] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#045E96]"
                        />
                      </label>
                    </td>
                  ))}
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
    </section>
  );
}
