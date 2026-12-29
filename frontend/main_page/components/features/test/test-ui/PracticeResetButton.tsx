import { useTranslations } from "next-intl";

interface PracticeResetButtonProps {
  onReset: () => void;
  className?: string;
}

export default function PracticeResetButton({ onReset, className = "" }: PracticeResetButtonProps) {
  const t = useTranslations("test.memory");

  return (
    <button
      type="button"
      className={`min-h-11 min-w-11 font-medium text-[#a05d29] hover:underline active:scale-[0.97] focus-visible:outline-2 focus-visible:outline-offset-3 focus-visible:outline-[#7c421b] ${className}`}
      onClick={onReset}
    >
      {t("resetPractice")}
    </button>
  );
}
