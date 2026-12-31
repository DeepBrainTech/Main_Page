"use client";

import { useTranslations } from "next-intl";
import BalanceHelpPopover from "./BalanceHelpPopover";

export default function FlowerHelpPopover() {
  const t = useTranslations("nav");
  const tHome = useTranslations("dashboard");
  return (
    <BalanceHelpPopover
      title={t("flowerHelpTitle")}
      rewardIconSrc="/dashboard/flower.svg"
      rewardIconAlt={tHome("flowers")}
      rows={[
        { label: t("flowerHelpAllDailyTasks"), value: 3 },
        { label: t("flowerHelpMembershipRewards") },
      ]}
    />
  );
}
