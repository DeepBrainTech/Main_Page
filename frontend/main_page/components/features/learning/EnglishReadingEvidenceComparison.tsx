import { useId } from "react";
import { useTranslations } from "next-intl";
import { EVIDENCE_COMPARISON_COLUMNS, EVIDENCE_COMPARISON_ROWS } from "@/lib/englishReadingQuestions";
import { EnglishReadingResponseLength, EnglishReadingSentenceFrames, EnglishReadingWritingInput, EnglishReadingWritingTip } from "./EnglishReadingWritingControls";

type Props = {
  name: string;
  valueFor: (key: string) => string;
  onChange: (key: string, value: string) => void;
};

export default function EnglishReadingEvidenceComparison({ name, valueFor, onChange }: Props) {
  const t = useTranslations("learning.home");
  const id = useId();
  const instructionsId = `${id}-instructions`;
  const captionId = `${id}-caption`;

  return (
    <div className="space-y-6 text-base leading-6 text-[#333] sm:space-y-10 lg:text-lg">
      <div className="space-y-4">
        <div id={instructionsId} className="space-y-4">
          <p>{t("lessonCompareExamples.instructions")}</p>
          <EnglishReadingResponseLength range="1–2" perCell />
          <ul className="list-disc space-y-1 ps-6">
            {EVIDENCE_COMPARISON_ROWS.map(({ id: row, labelKey }) => (
              <li key={row}>
                <strong className="font-medium">{t(labelKey)}</strong>{" "}{t(`lessonCompareExamples.rowInstructions.${row}`)}
              </li>
            ))}
          </ul>
          <EnglishReadingSentenceFrames
            frames={["myExample", "authorExample", "myReasoning", "authorReasoning"].map((frame) => t(`lessonCompareExamples.frames.${frame}`))}
          />
        </div>
        <EnglishReadingWritingTip label={t("lessonWritingTip")}>
          <p>{t("lessonCompareExamples.tip")}</p>
        </EnglishReadingWritingTip>
      </div>

      <div role="region" aria-labelledby={captionId} tabIndex={0} className="overflow-x-auto scroll-ps-28 rounded-3xl border-2 border-[#BFD7EB] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#045E96]">
        <table className="w-full min-w-[30rem] table-fixed border-separate border-spacing-0 text-start text-base leading-6 [&_tr>*]:border-e-2 [&_tr>*]:border-b-2 [&_tr>*]:border-[#BFD7EB] [&_tr>*:last-child]:border-e-0 [&_tbody_tr:last-child>*]:border-b-0">
          <caption id={captionId} className="sr-only">{t("lessonCompareExamples.title")}</caption>
          <colgroup><col className="w-[21%]" /><col /><col /></colgroup>
          <thead className="bg-[#EDF4FC] text-[#045E96]">
            <tr>
              <th scope="col" className="sticky start-0 z-10 h-[4.5rem] bg-[#EDF4FC] p-4 font-medium">{t("lessonCompareExamples.comparisonColumn")}</th>
              {EVIDENCE_COMPARISON_COLUMNS.map(({ id: column, labelKey }) => (
                <th key={column} id={`${id}-${column}`} scope="col" className="p-4 font-medium">{t(labelKey)}</th>
              ))}
            </tr>
          </thead>
          <tbody>
            {EVIDENCE_COMPARISON_ROWS.map(({ id: row, labelKey }) => (
              <tr key={row}>
                <th id={`${id}-${row}`} scope="row" className="sticky start-0 z-10 bg-[#EDF4FC] p-4 font-medium">{t(labelKey)}</th>
                {EVIDENCE_COMPARISON_COLUMNS.map(({ id: column }) => {
                  const key = `${row}.${column}`;
                  return (
                    <td key={column} className="p-2 align-top">
                      <EnglishReadingWritingInput
                        name={`${name}.${key}`}
                        rows={3}
                        tableCell
                        required
                        aria-labelledby={`${id}-${row} ${id}-${column}`}
                        aria-describedby={instructionsId}
                        placeholder={t("lessonCompareExamples.placeholder")}
                        value={valueFor(key)}
                        onChange={(event) => onChange(key, event.target.value)}
                      />
                    </td>
                  );
                })}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}
