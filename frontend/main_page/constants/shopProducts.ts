export type DiamondBundleId =
  | "diamonds100"
  | "diamonds210"
  | "diamonds550"
  | "diamonds1150"
  | "diamonds2400";

export type CoinBundleId = "coins7000" | "coins15000" | "coins40000" | "coins85000" | "coins180000";

export type ShopBundleId = DiamondBundleId | CoinBundleId;

export interface ShopProduct {
  id: ShopBundleId;
  titleKey: string;
  priceKey: string;
  iconSrc: string;
  badgeKey?: string;
  kind: "diamond" | "coin";
}

export const shopProducts: ShopProduct[] = [
  {
    id: "diamonds100",
    titleKey: "products.diamonds100.title",
    priceKey: "products.diamonds100.price",
    iconSrc: "/shop/10diamonds.svg",
    kind: "diamond",
  },
  {
    id: "diamonds210",
    titleKey: "products.diamonds210.title",
    priceKey: "products.diamonds210.price",
    iconSrc: "/shop/25diamonds.svg",
    kind: "diamond",
  },
  {
    id: "diamonds550",
    titleKey: "products.diamonds550.title",
    priceKey: "products.diamonds550.price",
    iconSrc: "/shop/70diamonds.svg",
    kind: "diamond",
  },
  {
    id: "diamonds1150",
    titleKey: "products.diamonds1150.title",
    priceKey: "products.diamonds1150.price",
    iconSrc: "/shop/200diamonds.svg",
    kind: "diamond",
  },
  {
    id: "diamonds2400",
    titleKey: "products.diamonds2400.title",
    priceKey: "products.diamonds2400.price",
    iconSrc: "/shop/300diamonds.svg",
    badgeKey: "badges.bestValue",
    kind: "diamond",
  },
  {
    id: "coins7000",
    titleKey: "products.coins7000.title",
    priceKey: "products.coins7000.price",
    iconSrc: "/shop/100coins.svg",
    kind: "coin",
  },
  {
    id: "coins15000",
    titleKey: "products.coins15000.title",
    priceKey: "products.coins15000.price",
    iconSrc: "/shop/250coins.svg",
    kind: "coin",
  },
  {
    id: "coins40000",
    titleKey: "products.coins40000.title",
    priceKey: "products.coins40000.price",
    iconSrc: "/shop/800coins.svg",
    kind: "coin",
  },
  {
    id: "coins85000",
    titleKey: "products.coins85000.title",
    priceKey: "products.coins85000.price",
    iconSrc: "/shop/1500coins.svg",
    kind: "coin",
  },
  {
    id: "coins180000",
    titleKey: "products.coins180000.title",
    priceKey: "products.coins180000.price",
    iconSrc: "/shop/2500coins.svg",
    badgeKey: "badges.bestValue",
    kind: "coin",
  },
];
