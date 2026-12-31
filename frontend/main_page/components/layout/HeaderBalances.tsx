"use client";

import { useEffect, useId, useLayoutEffect, useRef, useState } from "react";
import { usePathname } from "next/navigation";
import { useTranslations } from "next-intl";
import BalanceBadge from "./BalanceBadge";
import CoinHelpPopover from "./CoinHelpPopover";
import DiamondHelpPopover from "./DiamondHelpPopover";
import FlowerHelpPopover from "./FlowerHelpPopover";
import styles from "./HeaderBalances.module.css";

const assets = [
  { key: "coins", variant: "coin", icon: "/dashboard/coin.svg", Help: CoinHelpPopover },
  { key: "diamonds", variant: "diamond", icon: "/dashboard/dimond.svg", Help: DiamondHelpPopover },
  { key: "flowers", variant: "flower", icon: "/dashboard/flower.svg", Help: FlowerHelpPopover },
] as const;

type Asset = (typeof assets)[number]["key"];
type OpenHelp = { asset: Asset; mode: "hover" | "focus" | "pinned" };
type Props = Record<Asset, number> & { ready: boolean };

export default function HeaderBalances(balances: Props) {
  const t = useTranslations("dashboard");
  const pathname = usePathname();
  const group = useRef<HTMLDivElement>(null);
  const [open, setOpen] = useState<OpenHelp | null>(null);

  useEffect(() => setOpen(null), [pathname]);

  useEffect(() => {
    if (!open) return;
    const outside = (event: PointerEvent) => {
      if (!group.current?.contains(event.target as Node)) setOpen(null);
    };
    const escape = (event: KeyboardEvent) => {
      if (event.key === "Escape") setOpen(null);
    };
    document.addEventListener("pointerdown", outside, true);
    document.addEventListener("keydown", escape);
    return () => {
      document.removeEventListener("pointerdown", outside, true);
      document.removeEventListener("keydown", escape);
    };
  }, [open]);

  return (
    <div ref={group} data-balance-open={!!open} className="flex flex-wrap items-center justify-end gap-2 sm:flex-nowrap sm:gap-2 md:gap-3">
      {assets.map((asset) => (
        <BalanceHelpTrigger
          key={asset.key}
          asset={asset}
          label={t(asset.key)}
          value={balances[asset.key]}
          ready={balances.ready}
          open={open?.asset === asset.key}
          setOpen={setOpen}
        />
      ))}
    </div>
  );
}

function BalanceHelpTrigger({ asset, label, value, ready, open, setOpen }: {
  asset: (typeof assets)[number];
  label: string;
  value: number;
  ready: boolean;
  open: boolean;
  setOpen: React.Dispatch<React.SetStateAction<OpenHelp | null>>;
}) {
  const id = useId();
  const button = useRef<HTMLButtonElement>(null);
  const panel = useRef<HTMLDivElement>(null);
  const { key, icon, variant, Help } = asset;

  useLayoutEffect(() => {
    const trigger = button.current;
    const help = panel.current;
    if (!open || !trigger || !help) return;
    const position = () => {
      const rect = trigger.getBoundingClientRect();
      const center = rect.left + rect.width / 2;
      const width = help.offsetWidth;
      const left = Math.max(16, Math.min(center - width / 2, document.documentElement.clientWidth - width - 16));
      help.style.left = `${left}px`;
      help.style.top = `${rect.bottom}px`;
      help.style.setProperty("--balance-arrow", `${center - left}px`);
    };
    help.showPopover?.();
    position();
    const observer = new ResizeObserver(position);
    observer.observe(trigger);
    const header = trigger.closest("header");
    if (header) observer.observe(header);
    window.addEventListener("resize", position);
    return () => {
      observer.disconnect();
      window.removeEventListener("resize", position);
      help.hidePopover?.();
    };
  }, [open]);

  function preview(mode: "hover" | "focus") {
    setOpen((current) => {
      if (current?.mode === "pinned") return current;
      if (mode === "hover" && current?.asset === key && current.mode === "focus") return current;
      return { asset: key, mode };
    });
  }

  function leave(mode: "hover" | "focus") {
    setOpen((current) => current?.asset === key && current.mode === mode ? null : current);
  }

  return (
    <div
      onPointerEnter={(event) => {
        if (event.pointerType === "mouse") preview("hover");
      }}
      onPointerLeave={(event) => {
        if (event.pointerType === "mouse") leave("hover");
      }}
    >
      <button
        ref={button}
        type="button"
        aria-label={`${label} ${value}`}
        aria-controls={id}
        aria-expanded={open}
        aria-describedby={open ? id : undefined}
        className="rounded-full focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-sky-700"
        onFocus={(event) => {
          if (event.currentTarget.matches(":focus-visible")) preview("focus");
        }}
        onBlur={() => leave("focus")}
        onClick={() => setOpen((current) =>
          current?.asset === key && current.mode === "pinned" ? null : { asset: key, mode: "pinned" }
        )}
      >
        <BalanceBadge iconSrc={icon} iconAlt={label} value={value} variant={variant} highlight ready={ready} />
      </button>
      <div ref={panel} id={id} role="tooltip" {...{ popover: "manual" }}
        data-open={open} className={styles.panel}>
        <Help />
      </div>
    </div>
  );
}
