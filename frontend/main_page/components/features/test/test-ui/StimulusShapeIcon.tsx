import { stimulusShapes, type StimulusShape } from "./stimulusShapes";
import styles from "./StimulusShapeIcon.module.css";

export default function StimulusShapeIcon({ shape, color }: { shape: StimulusShape; color?: string }) {
  const maskImage = `url(${stimulusShapes[shape]})`;

  return (
    <span
      className={styles.shape}
      style={{ color, maskImage, WebkitMaskImage: maskImage }}
      data-stimulus-shape={shape}
      aria-hidden="true"
    />
  );
}
