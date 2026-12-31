import type { MembershipPlan } from "@/types/membership";

export type PlanConfig = {
  key: MembershipPlan;
  monthly: string;
  annual: string;
  perDay: string;
  perMonth: string;
  regularAnnual: string;
  diamonds: number;
  coins: number;
  bonus: number;
  flowers: number;
  courses: "limited" | "one" | "unlimited";
  reviews: number;
  aiMultiplierVsPlus: number | null;
};

export const planConfigs: PlanConfig[] = [
  {
    key: "free", monthly: "0", annual: "0", perDay: "0", perMonth: "0", regularAnnual: "0",
    diamonds: 0, coins: 0, bonus: 0, flowers: 0,
    courses: "limited", reviews: 0, aiMultiplierVsPlus: null,
  },
  {
    key: "plus", monthly: "5.99", annual: "59.99", perDay: "0.20", perMonth: "4.99", regularAnnual: "71.88",
    diamonds: 10, coins: 5000, bonus: 10, flowers: 10,
    courses: "limited", reviews: 2, aiMultiplierVsPlus: 1,
  },
  {
    key: "pro", monthly: "7.99", annual: "79.99", perDay: "0.27", perMonth: "6.66", regularAnnual: "95.88",
    diamonds: 15, coins: 7500, bonus: 10, flowers: 20,
    courses: "one", reviews: 3, aiMultiplierVsPlus: 2,
  },
  {
    key: "premium", monthly: "9.99", annual: "99.99", perDay: "0.34", perMonth: "8.33", regularAnnual: "119.88",
    diamonds: 20, coins: 10000, bonus: 15, flowers: 35,
    courses: "unlimited", reviews: 5, aiMultiplierVsPlus: 3,
  },
  {
    key: "elite", monthly: "14.99", annual: "149.99", perDay: "0.50", perMonth: "12.50", regularAnnual: "179.88",
    diamonds: 30, coins: 15000, bonus: 25, flowers: 50,
    courses: "unlimited", reviews: 10, aiMultiplierVsPlus: 5,
  },
];
