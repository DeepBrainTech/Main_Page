import type { UserNotificationData } from "@/services/notificationsApi";
import { NOTIFICATION_SOURCE_LABELS } from "@/config/notification-sources";
import { GAME_ACHIEVEMENT_GROUPS, getAchievementNameKey } from "@/config/game-achievements";

export type NotificationMessageParts = {
  before: string;
  highlight: string;
  after: string;
};

export type NotificationItem = {
  href?: string;
  id: number;
  type: string;
  title: string;
  message: string;
  messageParts: NotificationMessageParts | null;
  icon: string;
  time: string;
  iconSrc: string;
  iconAlt: string;
  iconBgClass: string;
  iconImgClass: string;
  unread: boolean;
};

export type NotificationTranslateFn = (
  key: string,
  values?: Record<string, string | number>,
) => string;

export function notificationIcon(
  icon: string,
  t: NotificationTranslateFn,
): {
  src: string;
  alt: string;
  bgClass: string;
  imgClass: string;
} {
  switch (icon) {
    case "achievement":
      return {
        src: "/notification/achievement.svg",
        alt: t("iconAchievement"),
        bgClass: "bg-amber-100",
        imgClass: "h-5 w-5",
      };
    case "course_expire":
      return {
        src: "/notification/course_expire.svg",
        alt: t("iconCourseExpire"),
        bgClass: "bg-purple-100",
        imgClass: "h-5 w-5",
      };
    case "purchase":
      return {
        src: "/notification/purchase.svg",
        alt: t("iconPurchase"),
        bgClass: "bg-rose-100",
        imgClass: "h-5 w-5",
      };
    case "subscription":
    default:
      return {
        src: "/notification/subscription.svg",
        alt: t("iconSubscription"),
        bgClass: "bg-blue-200",
        imgClass: "h-6 w-6",
      };
  }
}

export function parseMessageParts(metadata: Record<string, unknown>): NotificationMessageParts | null {
  const before = metadata.message_before;
  const highlight = metadata.message_highlight;
  const after = metadata.message_after;
  if (
    typeof before === "string" &&
    typeof highlight === "string" &&
    typeof after === "string"
  ) {
    return { before, highlight, after };
  }
  return null;
}

const PURCHASE_TITLE = "Purchase Successful";
const SUBSCRIPTION_ACTIVATED_TITLE = "Subscription Activated";
const SUBSCRIPTION_CANCELED_TITLE = "Subscription Canceled";
const SUBSCRIPTION_UPDATED_TITLE = "Subscription Updated";
const SUBSCRIPTION_RENEWED_TITLE = "Subscription Renewed";

function planLabelFromMetadata(
  metadata: Record<string, unknown>,
  t: NotificationTranslateFn,
): string {
  const plan = metadata.plan;
  if (plan === "pro" || plan === "elite") return t(`plans.${plan}`);
  if (plan === "plus") return t("plans.plus");
  if (plan === "premium") return t("plans.premium");
  return t("plans.membership");
}

function localizeNotificationContent(
  notification: UserNotificationData,
  t: NotificationTranslateFn,
  tAchievements?: NotificationTranslateFn,
): { title: string; message: string; messageParts: NotificationMessageParts | null } {
  const metadata = notification.metadata ?? {};
  const achievement = getAchievement(notification);
  if (notification.type === "weekly_task_reward" && typeof metadata.diamonds === "number"
      && typeof metadata.flowers === "number") {
    return {
      title: t("events.weeklyTasks.title"),
      message: t("events.weeklyTasks.message", {
        diamonds: metadata.diamonds, flowers: metadata.flowers,
        diamondIcon: "[[asset:diamonds]]", flowerIcon: "[[asset:flowers]]",
      }),
      messageParts: null,
    };
  }
  if (notification.type === "game_level_reward" && typeof metadata.game_key === "string"
      && typeof metadata.level === "number" && typeof metadata.coins === "number") {
    const source = NOTIFICATION_SOURCE_LABELS[metadata.game_key.replace(/-/g, "")];
    const mode = metadata.mode;
    const hasMode = typeof mode === "string" && ["classic", "math_tour", "campaign", "word-hunt"].includes(mode);
    if (source) return {
      title: t("events.firstClear.title"),
      message: t("events.firstClear.message", {
        game: t(`sources.${source}`) + (hasMode ? " · " + t(`events.firstClear.${mode}`) : ""),
        level: metadata.level, coins: metadata.coins,
      }),
      messageParts: null,
    };
  }
  if (achievement && tAchievements) {
    return {
      title: t("events.gameAchievement.title"),
      message: t("events.gameAchievement.message", {
        game: t(`sources.${achievement.sourceLabel}`),
        achievement: tAchievements(`achievementNames.${achievement.nameKey}.${achievement.tier}`),
      }),
      messageParts: null,
    };
  }
  if (notification.type === "asset_spent") {
    const changes = metadata.changes;
    const parts: string[] = [];
    if (changes && typeof changes === "object") {
      const amounts = changes as Record<string, unknown>;
      for (const asset of ["coins", "diamonds", "flowers"] as const) {
        const amount = Math.abs(Number(amounts[asset] ?? 0));
        if (Number.isFinite(amount) && amount > 0) {
          parts.push(`${amount} [[asset:${asset}]]`);
        }
      }
    }
    const rawSource = typeof metadata.source === "string" ? metadata.source : "";
    if (rawSource.startsWith("quantumgo:flower-gift:")) {
      const flowers = Math.abs(Number((changes as Record<string, unknown> | undefined)?.flowers ?? 0));
      return {
        title: t("events.flowerGiftSent.title"),
        message: t("events.flowerGiftSent.message", {
          count: flowers,
          flowers: `[[asset:flowers]]`,
        }),
        messageParts: null,
      };
    }
    const sourceId = rawSource.trim().toLowerCase()
      .replace(/^(shop|course)\s*[:·]\s*/, "")
      .split(/[:·]/)[0]
      .replace(/[\s_-]/g, "");
    const sourceKey = Object.keys(NOTIFICATION_SOURCE_LABELS).find(
      (key) => sourceId === key || sourceId.startsWith(key),
    );
    const source = sourceKey ? t(`sources.${NOTIFICATION_SOURCE_LABELS[sourceKey]}`) : "";
    return {
      title: t("events.assetSpent.title"),
      message: t(source ? "events.assetSpent.message" : "events.assetSpent.messageWithoutSource", {
        assets: parts.join(t("events.assetSpent.separator")),
        source,
      }),
      messageParts: null,
    };
  }
  const diamonds =
    typeof metadata.diamonds === "number"
      ? metadata.diamonds
      : typeof metadata.diamonds === "string"
        ? Number(metadata.diamonds)
        : undefined;
  const plan = planLabelFromMetadata(metadata, t);

  if (notification.type === "purchase" && typeof metadata.coins === "number") {
    return {
      title: t("events.purchase.title"),
      message: t("events.purchase.coins", { coins: metadata.coins, coinIcon: "[[asset:coins]]" }),
      messageParts: null,
    };
  }
  if (notification.type === "purchase" && diamonds && typeof metadata.bonus_amount === "number" && metadata.bonus_amount > 0) {
    return {
      title: t("events.purchase.title"),
      message: t(metadata.bonus_type === "annual" ? "events.purchase.annual" : "events.purchase.first", {
        diamonds, bonus: metadata.bonus_amount, diamondIcon: "[[asset:diamonds]]",
      }),
      messageParts: null,
    };
  }

  switch (notification.title) {
    case PURCHASE_TITLE:
      return {
        title: t("events.purchase.title"),
        message: t("events.purchase.message", {
          diamonds: Number.isFinite(diamonds) ? diamonds! : 0,
          diamondIcon: "[[asset:diamonds]]",
        }),
        messageParts: null,
      };
    case SUBSCRIPTION_ACTIVATED_TITLE:
      return {
        title: t("events.subscriptionActivated.title"),
        message: t("events.subscriptionActivated.message", { plan }),
        messageParts: null,
      };
    case SUBSCRIPTION_CANCELED_TITLE:
      return {
        title: t("events.subscriptionCanceled.title"),
        message: t("events.subscriptionCanceled.message"),
        messageParts: null,
      };
    case SUBSCRIPTION_UPDATED_TITLE:
      return {
        title: t("events.subscriptionUpdated.title"),
        message: t("events.subscriptionUpdated.message", { plan }),
        messageParts: null,
      };
    case SUBSCRIPTION_RENEWED_TITLE:
      return {
        title: t("events.subscriptionRenewed.title"),
        message: t("events.subscriptionRenewed.message", { plan }),
        messageParts: null,
      };
    default:
      break;
  }

  if (notification.type === "purchase" && Number.isFinite(diamonds)) {
    return {
      title: t("events.purchase.title"),
      message: t("events.purchase.message", {
        diamonds: diamonds!,
        diamondIcon: "[[asset:diamonds]]",
      }),
      messageParts: null,
    };
  }

  if (notification.type === "subscription") {
    const msg = notification.message.toLowerCase();
    if (msg.includes("canceled")) {
      return {
        title: t("events.subscriptionCanceled.title"),
        message: t("events.subscriptionCanceled.message"),
        messageParts: null,
      };
    }
    if (msg.includes("active")) {
      return {
        title: t("events.subscriptionActivated.title"),
        message: t("events.subscriptionActivated.message", { plan }),
        messageParts: null,
      };
    }
    if (msg.includes("updated")) {
      return {
        title: t("events.subscriptionUpdated.title"),
        message: t("events.subscriptionUpdated.message", { plan }),
        messageParts: null,
      };
    }
    if (msg.includes("renewed")) {
      return {
        title: t("events.subscriptionRenewed.title"),
        message: t("events.subscriptionRenewed.message", { plan }),
        messageParts: null,
      };
    }
  }

  return {
    title: notification.title,
    message: notification.message,
    messageParts: parseMessageParts(metadata),
  };
}

export function formatNotificationTime(value: string | null, t: NotificationTranslateFn): string {
  if (!value) {
    return "";
  }

  const createdAt = new Date(value);
  const elapsedMs = Date.now() - createdAt.getTime();
  if (!Number.isFinite(elapsedMs)) {
    return "";
  }

  const minute = 60 * 1000;
  const hour = 60 * minute;
  const day = 24 * hour;
  if (elapsedMs < minute) {
    return t("timeJustNow");
  }
  if (elapsedMs < hour) {
    const minutes = Math.max(1, Math.floor(elapsedMs / minute));
    return t("timeMinutesAgo", { count: minutes });
  }
  if (elapsedMs < day) {
    const hours = Math.floor(elapsedMs / hour);
    return t("timeHoursAgo", { count: hours });
  }
  if (elapsedMs < 2 * day) {
    return t("timeYesterday");
  }
  const days = Math.floor(elapsedMs / day);
  return t("timeDaysAgo", { count: days });
}

function getAchievement(notification: UserNotificationData) {
  const metadata = notification.metadata ?? {};
  const gameKey = metadata.game_key;
  if (notification.type !== "game_achievement" || typeof gameKey !== "string") return null;
  const group = GAME_ACHIEVEMENT_GROUPS.find((item) => item.key === metadata.group);
  const nameKey = group && getAchievementNameKey(gameKey, group.key);
  const sourceLabel = NOTIFICATION_SOURCE_LABELS[gameKey.replace(/-/g, "")];
  const tier = metadata.tier;
  return group && nameKey && sourceLabel && typeof tier === "number" && Number.isInteger(tier) && tier >= 0 && tier < group.icons.length
    ? { group, tier, sourceLabel, nameKey } : null;
}

function courseNotice(row: UserNotificationData, t: NotificationTranslateFn, locale: string, course: NotificationTranslateFn) {
  const data = row.metadata ?? {};
  if (data.course_key !== "english_reading_writing") return;
  const purchase = row.type === "course_unlocked" || row.type === "course_renewed";
  const expired = row.type === "course_expired";
  if (!purchase && !expired && row.type !== "course_expiring") return;
  const lifetime = purchase && data.tier === "lifetime";
  const date = new Date(String(data.expires_at));
  if (!lifetime && !Number.isFinite(date.getTime())) return;
  const event = lifetime ? "lifetime" : row.type === "course_renewed" ? "renewed"
    : purchase ? "unlocked" : expired ? "expired" : data.stage === "1d" ? "lastDay" : "week";
  return {
    href: "/learning/english-reading-writing" + (expired ? "?courseNotice=expired" : ""),
    title: t(`events.course.${event}.title`),
    message: t(`events.course.${event}.message`, {
      course: course("englishReadingWritingCourseTitle"),
      cost: Number(data.diamonds ?? 0), days: Number(data.duration_days ?? 0), diamond: "[[asset:diamonds]]",
      date: lifetime ? "" : new Intl.DateTimeFormat(locale, { dateStyle: "medium", timeStyle: "short" }).format(date),
    }),
    messageParts: null,
    icon: {
      src: purchase ? "/learning/english-reading-writing/unlock.svg"
        : expired ? "/learning/english-reading-writing/lock.svg" : "/notification/course_expire.svg",
      bgClass: expired ? "bg-rose-100" : row.type === "course_renewed" ? "bg-blue-100" :
        purchase ? "bg-emerald-100" : data.stage === "1d" ? "bg-orange-100" : "bg-amber-100",
      alt: "", imgClass: "h-5 w-5",
    },
  };
}

export function mapNotification(
  notification: UserNotificationData,
  t: NotificationTranslateFn,
  tAchievements?: NotificationTranslateFn,
  learning?: { locale: string; t: NotificationTranslateFn },
): NotificationItem {
  const course = learning && courseNotice(notification, t, learning.locale, learning.t);
  const icon = course?.icon ?? notificationIcon(notification.icon, t);
  const achievement = getAchievement(notification);
  if (achievement) {
    icon.src = `/game-details/${achievement.group.icons[achievement.tier]}.png`;
    icon.imgClass = "h-8 w-8 shrink-0 object-contain";
    icon.alt = t("iconAchievement");
  }
  const { title, message, messageParts } = course ?? localizeNotificationContent(notification, t, tAchievements);
  // Localize current and legacy game names only when rendering;
  // preserve the original notification, ledger and source IDs for compatibility.
  const displayText = (value: string) =>
    value
      .replace(/\b(?:Chess[ _-]?Mater|Freefall\s+Chess)\b|棋艺大师|自由落体国际象棋/gi, () => t("sources.chessMater"))
      .replace(/\b(?:Chess[ _-]?Tourmaster|Tourmaster|Knightours\s+Chess)\b|棋境之旅|棋旅大师/gi, () => t("sources.chessTourmaster"));
  return {
    id: notification.id,
    href: course?.href,
    type: notification.type,
    title: displayText(title),
    message: displayText(message),
    messageParts: messageParts ? {
      before: displayText(messageParts.before),
      highlight: displayText(messageParts.highlight),
      after: displayText(messageParts.after),
    } : null,
    icon: notification.icon,
    iconSrc: icon.src,
    iconAlt: icon.alt,
    iconBgClass: icon.bgClass,
    iconImgClass: icon.imgClass,
    time: formatNotificationTime(notification.created_at, t),
    unread: !notification.is_read,
  };
}

export const NOTIFICATION_VISIBLE_LIMIT = 4;
export const NOTIFICATION_TOAST_DURATION_MS = 6_000;
export const NOTIFICATION_TOAST_VISIBLE_LIMIT = 4;
export const NOTIFICATION_LIST_GAP_PX = 12;
export const NOTIFICATION_LIST_PADDING_Y_PX = 24;
export const NOTIFICATION_FALLBACK_ITEM_HEIGHT_PX = 104;
export const NOTIFICATION_PANEL_WIDTH = 465;

export function measureNotificationListCap(listRoot: HTMLElement): number | null {
  const items = Array.from(listRoot.querySelectorAll<HTMLElement>("[data-notification-item]"));
  if (items.length <= NOTIFICATION_VISIBLE_LIMIT) {
    return null;
  }

  let contentHeight = 0;
  for (let i = 0; i < NOTIFICATION_VISIBLE_LIMIT; i += 1) {
    if (i > 0) {
      contentHeight += NOTIFICATION_LIST_GAP_PX;
    }
    const measured = items[i].getBoundingClientRect().height || items[i].offsetHeight;
    contentHeight += measured;
  }

  if (contentHeight <= 0) {
    contentHeight =
      NOTIFICATION_VISIBLE_LIMIT * NOTIFICATION_FALLBACK_ITEM_HEIGHT_PX +
      (NOTIFICATION_VISIBLE_LIMIT - 1) * NOTIFICATION_LIST_GAP_PX;
  }

  return Math.ceil(contentHeight);
}
