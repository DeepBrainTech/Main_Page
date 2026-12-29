import { forwardRef, type ComponentPropsWithoutRef } from "react";
import { fullScreenGoldButtonClass, fullScreenMainButtonClass, fullScreenReadyButtonClass } from "./testTheme";
import styles from "./CognitiveTestReadyButton.module.css";

type CognitiveTestReadyButtonProps = Pick<ComponentPropsWithoutRef<"button">, "children" | "disabled" | "onClick">;

const CognitiveTestReadyButton = forwardRef<HTMLButtonElement, CognitiveTestReadyButtonProps>(
  function CognitiveTestReadyButton({ children, disabled, onClick }, ref) {
    return (
      <button
        ref={ref}
        type="button"
        className={`${fullScreenMainButtonClass} ${disabled ? fullScreenGoldButtonClass : fullScreenReadyButtonClass} ${styles.button}`}
        disabled={disabled}
        onClick={onClick}
      >
        {children}
        {!disabled && <span className={styles.ring} aria-hidden="true" />}
      </button>
    );
  },
);

export default CognitiveTestReadyButton;
