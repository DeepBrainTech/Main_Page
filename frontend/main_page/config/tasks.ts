export interface TaskConfig {
  id: string;
  labelKey: string;
  rewardCoins: number;
}

export const DAILY_TASKS: TaskConfig[] = [
  { id: "daily-1", labelKey: "dailyGame", rewardCoins: 200 },
  { id: "daily-learning", labelKey: "dailyLearning", rewardCoins: 300 },
  { id: "daily-test", labelKey: "dailyTest", rewardCoins: 200 },
];

export const DAILY_BONUS: TaskConfig = {
  id: "daily-bonus",
  labelKey: "dailyBonus",
  rewardCoins: 100,
};
