import type { MembershipPlan } from "@/types/membership";

type PlanFeature = {
  titleKey: string;
  descriptionKey?: string;
  enabled: boolean;
  marker?: "check" | "lock" | "notIncluded";
  icon?: "diamond" | "coin";
};

export type PlanConfig = {
  key: MembershipPlan;
  bestValue?: boolean;
  features: PlanFeature[];
};

export const planConfigs: PlanConfig[] = [
  {
    key: "free",
    features: [
      { titleKey: "features.noDailyDiamonds.title", descriptionKey: "features.noDailyDiamonds.description", enabled: false, marker: "notIncluded" },
      { titleKey: "features.payPerCourse.title", descriptionKey: "features.payPerCourse.description", enabled: true, marker: "lock" },
    ],
  },
  {
    key: "plus",
    features: [
      { titleKey: "features.dailyDiamonds.title", descriptionKey: "features.dailyDiamonds.description", enabled: true, icon: "diamond" },
      { titleKey: "features.paymentCoins.plus", descriptionKey: "features.paymentCoins.description", enabled: true, icon: "coin" },
      { titleKey: "features.payPerCourse.title", descriptionKey: "features.payPerCourse.description", enabled: true, marker: "lock" },
      { titleKey: "features.catchUp.title", descriptionKey: "features.catchUp.description", enabled: true },
    ],
  },
  {
    key: "premium",
    bestValue: true,
    features: [
      { titleKey: "features.premiumRewards.title", descriptionKey: "features.dailyDiamonds.description", enabled: true, icon: "diamond" },
      { titleKey: "features.paymentCoins.premium", descriptionKey: "features.paymentCoins.description", enabled: true, icon: "coin" },
      { titleKey: "features.allContent.title", descriptionKey: "features.allContent.description", enabled: true },
      { titleKey: "features.catchUp.title", descriptionKey: "features.catchUp.description", enabled: true },
    ],
  },
];

export const planDisplayPrices: Record<MembershipPlan, { monthly: string; annual: string }> = {
  free: { monthly: "$0", annual: "$0" },
  plus: { monthly: "$4.99", annual: "$49.99" },
  premium: { monthly: "$6.99", annual: "$69.99" },
};

export const annualRegularPrices: Record<MembershipPlan, string | null> = {
  free: null,
  plus: "$59.88",
  premium: "$83.88",
};

export const planStyles = {
  free: {
    card: "border-slate-200 bg-white text-sky-700",
    title: "text-cyan-950",
    price: "text-sky-700",
    subtext: "text-sky-700/75",
    featureTitle: "text-[#045E96]",
    featureDescription: "text-[#106FAA]",
    button: "bg-indigo-50 text-sky-700",
  },
  plus: {
    card: "border-sky-400 bg-[linear-gradient(135deg,#38ACFF_0%,#2D88F3_100%)] text-white shadow-xl shadow-sky-300/35",
    title: "text-white",
    price: "text-white",
    subtext: "text-white/80",
    featureTitle: "text-white",
    featureDescription: "text-white/80",
    button: "bg-white text-[#2D88F3] shadow-lg shadow-sky-800/20",
  },
  premium: {
    card: "border-sky-700 bg-[linear-gradient(135deg,#106FAA_0%,#0075FF_100%)] text-white shadow-xl shadow-sky-700/25",
    title: "text-white",
    price: "text-white",
    subtext: "text-white/80",
    featureTitle: "text-white",
    featureDescription: "text-white/80",
    button: "bg-white text-[#0373D3] shadow-lg shadow-sky-950/20",
  },
};

export const landingPlanStyles = {
  free: {
    card: "border-[#e0ecf5] bg-white text-[#045e96]",
    title: "text-[#002c42]",
    price: "text-[#045e96]",
    subtext: "text-[#106faa]",
    featureTitle: "text-[#045e96]",
    featureDescription: "text-[#106faa]",
    button: "bg-indigo-50 text-sky-700",
  },
  plus: {
    card: "border-transparent bg-[linear-gradient(127deg,#38acff_0%,#2d88f3_100%)] text-white",
    title: "text-white",
    price: "text-white",
    subtext: "text-white/90",
    featureTitle: "text-white",
    featureDescription: "text-white/80",
    button: "bg-white text-[#2d88f3]",
  },
  premium: {
    card: "border-transparent bg-[linear-gradient(127deg,#106faa_0%,#0075ff_100%)] text-white",
    title: "text-white",
    price: "text-white",
    subtext: "text-white/90",
    featureTitle: "text-white",
    featureDescription: "text-white/80",
    button: "bg-white text-[#0373d3]",
  },
};
