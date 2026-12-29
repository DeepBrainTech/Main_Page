import styles from "./Countdown.module.css";

export default function Countdown({ seconds }: { seconds: number }) {
  return (
    <div className={styles.countdown}>
      <svg aria-hidden="true" width="116" height="116" viewBox="0 0 116 116" fill="none">
        <circle cx="58" cy="58" r="56" strokeWidth="4" stroke="#E3EBF2" />
      </svg>
      <svg aria-hidden="true" width="115.999" height="116" viewBox="0 0 115.999 116" fill="none">
        <path
          className={styles.clockProgress}
          pathLength="1"
          d="M57.9994 2C72.8516 2 87.0954 7.89998 97.5974 18.402C108.099 28.9041 113.999 43.1479 113.999 58C113.999 72.8521 108.099 87.0959 97.5974 97.598C87.0954 108.1 72.8516 114 57.9994 114C43.1483 114 28.9054 108.1 18.4036 97.5995C7.90182 87.0986 2.00133 72.8562 2 58.005C1.99867 43.1538 7.89662 28.9103 18.3965 18.4075C28.8964 7.90471 43.1383 2.0028 57.9894 2"
          strokeWidth="4"
          strokeLinecap="round"
          stroke="#3487D9"
        />
      </svg>
      <span>{seconds}</span>
    </div>
  );
}
