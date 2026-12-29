import type { ReactNode } from "react";
import PracticeResetButton from "./PracticeResetButton";

interface MemoryAnswerOptionsProps {
  children: ReactNode;
  onReset?: () => void;
  className?: string;
}

export default function MemoryAnswerOptions({ children, onReset, className = "" }: MemoryAnswerOptionsProps) {
  return (
    <div className={`${onReset ? "relative mx-auto grid w-fit max-w-full justify-items-start" : ""} ${className}`}>
      {onReset && (
        <PracticeResetButton
          onReset={onReset}
          className="max-[23rem]:col-start-1 max-[23rem]:row-start-2 min-[23rem]:absolute min-[23rem]:end-full min-[23rem]:top-1/2 min-[23rem]:me-3 min-[23rem]:-translate-y-1/2"
        />
      )}
      <div className="col-start-1 row-start-1 flex w-full flex-wrap items-center justify-center gap-x-6 gap-y-3 sm:gap-x-10">
        {children}
      </div>
    </div>
  );
}
