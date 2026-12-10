import Image from "next/image";
import { useId } from "react";
import { useTranslations } from "next-intl";
import Modal from "@/components/ui/Modal";

const checklistItems = ["position", "reasons", "examples", "connection", "length"] as const;
const buttonClass = "min-h-12 flex-1 rounded-full border-2 px-3 py-2 font-medium focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#045E96] sm:text-xl";

type Props = {
  onClose: () => void;
  onSubmit: () => void;
};

export default function EnglishReadingInitialEssayChecklist({ onClose, onSubmit }: Props) {
  const t = useTranslations("learning.home.initialEssay.checklist");
  const common = useTranslations("common");
  const id = useId();
  const titleId = `${id}-title`;

  return (
    <Modal
      labelledBy={titleId}
      onClose={onClose}
      className="max-w-[34rem] rounded-3xl font-app-body shadow-[0_20px_20px_rgba(0,0,0,0.2)]"
      backdropClassName="backdrop:bg-black/30"
    >
      <div className="relative space-y-5 p-4 sm:p-8 sm:pb-7">
        <button type="button" aria-label={common("close")} onClick={onClose} className="absolute end-1.5 top-1.5 grid size-11 cursor-pointer place-items-center rounded-full hover:bg-[#EDF4FC] focus-visible:outline-2 focus-visible:outline-[#045E96]">
          <Image src="/learning/english-reading-writing/reading-dialog-close.svg" alt="" width={13.4142} height={13.4142} />
        </button>
        <h2 id={titleId} className="pe-9 text-2xl leading-[1.5] font-semibold sm:text-[1.75rem]">{t("title")}</h2>
        <form
          className="space-y-6"
          onSubmit={(event) => {
            event.preventDefault();
            onSubmit();
          }}
        >
          <div className="overflow-hidden rounded-3xl border-2 border-[#BFD7EB]">
            <table className="w-full table-fixed border-separate border-spacing-0 text-start text-base leading-5 [&_tr>*]:border-b [&_tr>*]:border-[#BFD7EB] [&_tr>*:first-child]:border-e [&_tbody_tr:last-child>*]:border-b-0">
              <thead className="bg-[#EDF4FC]">
                <tr className="h-[3.375rem]">
                  <th scope="col" className="px-4 py-2 text-start font-medium">{t("itemsHeading")}</th>
                  <th scope="col" className="w-1/5 min-w-12 p-1 text-center font-medium">{t("checkHeading")}</th>
                </tr>
              </thead>
              <tbody>
                {checklistItems.map((item, index) => {
                  const inputId = `${id}-${item}`;
                  return (
                    <tr key={item} className="h-[4.5rem]">
                      <th scope="row" className="bg-[#EDF4FC] text-start font-medium text-[#333]">
                        <label htmlFor={inputId} className="block cursor-pointer px-4 py-3">{t(`items.${item}`)}</label>
                      </th>
                      <td className="text-center align-middle">
                        <div className="grid place-items-center">
                          <input
                            id={inputId}
                            type="checkbox"
                            required
                            data-modal-autofocus={index === 0 ? "" : undefined}
                            className="grid size-5 cursor-pointer appearance-none place-content-center rounded-full border-[1.5px] border-[#717182] bg-white before:size-2 before:scale-0 before:rounded-full before:bg-[#045E96] checked:border-[#045E96] checked:before:scale-100 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#045E96]"
                          />
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
          <div className="flex gap-3">
            <button type="button" onClick={onClose} className={`${buttonClass} cursor-pointer border-[#BFD7EB] hover:bg-[#F2F7FC]`}>{t("notYet")}</button>
            <button type="submit" className={`${buttonClass} cursor-pointer border-[#045E96] bg-[#045E96] text-white hover:bg-[#106FAA]`}>{t("submit")}</button>
          </div>
        </form>
      </div>
    </Modal>
  );
}