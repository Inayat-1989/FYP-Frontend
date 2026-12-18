import {
  Bell,
  Bike,
  Clock,
  Compass,
  Crown,
  Feather,
  Flag,
  Flame,
  Flower2,
  KeyRound,
  Lock,
  Scale,
  Shield,
  Sun,
  Trees,
  Umbrella,
  User,
} from "lucide-react";
import { useState, type ReactNode } from "react";
import { cn } from "@/lib/cn";

/**
 * Deterministic, institutional party flag color palettes for Pakistani & general parties.
 * Uses subtle civic tones — never flashy gradients — and gracefully falls back for Independent candidates.
 */
function resolveFlagStripes(partyName: string): { top: string; mid: string; bottom: string; isIndependent: boolean } {
  const normalized = partyName.trim().toLowerCase();
  if (!normalized || normalized === "independent" || normalized.includes("آزاد")) {
    return { top: "#667085", mid: "#E4E7EC", bottom: "#475467", isIndependent: true };
  }
  if (normalized.includes("pti") || normalized.includes("insaf") || normalized.includes("انصاف")) {
    return { top: "#B42318", mid: "#046A38", bottom: "#046A38", isIndependent: false };
  }
  if (normalized.includes("pml") || normalized.includes("muslim league") || normalized.includes("مسلم لیگ")) {
    return { top: "#046A38", mid: "#FFFFFF", bottom: "#046A38", isIndependent: false };
  }
  if (normalized.includes("ppp") || normalized.includes("peoples") || normalized.includes("پیپلز")) {
    return { top: "#101828", mid: "#B42318", bottom: "#046A38", isIndependent: false };
  }
  if (normalized.includes("ji") || normalized.includes("jamaat") || normalized.includes("جماعت")) {
    return { top: "#0284C7", mid: "#FFFFFF", bottom: "#0284C7", isIndependent: false };
  }
  if (normalized.includes("mqm") || normalized.includes("muttahida")) {
    return { top: "#B42318", mid: "#FFFFFF", bottom: "#046A38", isIndependent: false };
  }
  if (normalized.includes("anp") || normalized.includes("awami")) {
    return { top: "#B42318", mid: "#B42318", bottom: "#991B1B", isIndependent: false };
  }
  if (normalized.includes("jui") || normalized.includes("jamiat")) {
    return { top: "#101828", mid: "#FFFFFF", bottom: "#101828", isIndependent: false };
  }
  let hash = 0;
  for (let i = 0; i < normalized.length; i += 1) {
    hash = (hash * 31 + normalized.charCodeAt(i)) >>> 0;
  }
  const palettes = [
    { top: "#046A38", mid: "#ECFDF3", bottom: "#03542C" },
    { top: "#1D4ED8", mid: "#EFF6FF", bottom: "#1E40AF" },
    { top: "#B45309", mid: "#FFFBEB", bottom: "#92400E" },
    { top: "#0F766E", mid: "#F0FDFA", bottom: "#115E59" },
    { top: "#6D28D9", mid: "#F5F3FF", bottom: "#5B21B6" },
  ];
  return { ...palettes[hash % palettes.length], isIndependent: false };
}

export function PartyFlagBadge({
  partyName,
  flagImageUrl,
  highContrast = false,
  className,
}: {
  partyName: string;
  flagImageUrl?: string | null;
  highContrast?: boolean;
  className?: string;
}) {
  const [imgFailed, setImgFailed] = useState(false);
  const { top, mid, bottom, isIndependent } = resolveFlagStripes(partyName);

  if (flagImageUrl && !imgFailed) {
    return (
      <span
        aria-hidden="true"
        title={partyName}
        className={cn(
          "inline-flex h-6 w-9 shrink-0 items-center justify-center overflow-hidden rounded-[4px] border bg-white",
          highContrast ? "border-white" : "border-border-strong",
          className,
        )}
      >
        <img
          src={flagImageUrl}
          alt=""
          className="h-full w-full object-cover"
          loading="lazy"
          onError={() => setImgFailed(true)}
        />
      </span>
    );
  }

  if (isIndependent) {
    return (
      <span
        aria-hidden="true"
        title="Independent"
        className={cn(
          "inline-flex h-6 w-9 shrink-0 items-center justify-center rounded-[var(--radius-control)] border",
          highContrast ? "border-white bg-black text-white" : "border-hairline bg-subtle text-ink-muted",
          className,
        )}
      >
        <User className="size-3.5" />
      </span>
    );
  }

  return (
    <span
      aria-hidden="true"
      title={partyName}
      className={cn(
        "inline-flex h-6 w-9 shrink-0 overflow-hidden rounded-[4px] border",
        highContrast ? "border-white" : "border-border-strong",
        className,
      )}
    >
      <svg viewBox="0 0 36 24" className="h-full w-full">
        <rect x="0" y="0" width="36" height="8" fill={top} />
        <rect x="0" y="8" width="36" height="8" fill={mid} />
        <rect x="0" y="16" width="36" height="8" fill={bottom} />
      </svg>
    </span>
  );
}

/**
 * Authentic custom vector SVGs for Pakistani electoral symbols (Book, Lantern, Lion/Tiger,
 * Cricket Bat, Arrow, Kite, Crescent, Star, Boat, Scale, etc.) so every candidate badge displays
 * the exact recognizable electoral symbol rather than a generic icon.
 */
function resolveSymbolIcon(symbolName: string): ReactNode {
  const s = symbolName.trim().toLowerCase();

  // Traditional Hurricane Lantern / Laltain (لالٹین / چراغ)
  if (s.includes("lantern") || s.includes("lamp") || s.includes("laltain") || s.includes("لالٹین") || s.includes("چراغ")) {
    return (
      <svg viewBox="0 0 24 24" className="size-6 fill-none stroke-current" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round">
        <circle cx="12" cy="3.5" r="1.5" />
        <path d="M8.5 7.5C8.5 6 10 5 12 5C14 5 15.5 6 15.5 7.5" />
        <path d="M7.5 7.5H16.5" />
        <path d="M8.5 7.5C7 10 7 14 8.5 16.5H15.5C17 14 17 10 15.5 7.5" />
        <path d="M12 10.2C12.9 11.4 13.3 12.2 13.3 13C13.3 13.8 12.7 14.4 12 14.4C11.3 14.4 10.7 13.8 10.7 13C10.7 12.2 11.1 11.4 12 10.2Z" fill="currentColor" stroke="none" />
        <path d="M7 16.5H17L18 20H6L7 16.5Z" />
        <path d="M6.5 9.5C5.2 10.8 5.2 13.2 6.5 14.5" />
        <path d="M17.5 9.5C18.8 10.8 18.8 13.2 17.5 14.5" />
      </svg>
    );
  }

  // Open Book / Kitab (کتاب)
  if (s.includes("book") || s.includes("kitab") || s.includes("کتاب")) {
    return (
      <svg viewBox="0 0 24 24" className="size-6 fill-none stroke-current" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round">
        <path d="M2.5 6.5C5.2 5.4 8.8 5.4 12 7.2C15.2 5.4 18.8 5.4 21.5 6.5V18.5C18.8 17.4 15.2 17.4 12 19.2C8.8 17.4 5.2 17.4 2.5 18.5V6.5Z" />
        <path d="M12 7.2V19.2" />
        <path d="M5.5 10H9.2" />
        <path d="M5.5 13H9.2" />
        <path d="M14.8 10H18.5" />
        <path d="M14.8 13H18.5" />
      </svg>
    );
  }

  // Cricket Bat / Balla (بلا)
  if (s.includes("bat") || s.includes("balla") || s.includes("بلا")) {
    return (
      <svg viewBox="0 0 24 24" className="size-6 fill-none stroke-current" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round">
        <path d="M17.2 3.5L20.5 6.8L10.8 16.5L7.5 13.2L17.2 3.5Z" />
        <path d="M12.2 8.5L15.5 11.8" />
        <path d="M8.8 14.5L4.5 18.8C3.9 19.4 3.9 20.3 4.5 20.9C5.1 21.5 6 21.5 6.6 20.9L10.9 16.6" />
      </svg>
    );
  }

  // Feathered Arrow / Teer (تیر)
  if (s.includes("arrow") || s.includes("teer") || s.includes("تیر")) {
    return (
      <svg viewBox="0 0 24 24" className="size-6 fill-none stroke-current" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
        <path d="M4.5 19.5L19.5 4.5" />
        <path d="M13 4.5H19.5V11" />
        <path d="M4.5 15.5V19.5H8.5" />
        <path d="M7.5 12.5V16.5H11.5" />
      </svg>
    );
  }

  // Lion / Tiger / Sher (شیر) — bold heraldic big-cat head silhouette
  if (s.includes("lion") || s.includes("tiger") || s.includes("sher") || s.includes("شیر")) {
    return (
      <svg viewBox="0 0 24 24" className="size-6 fill-none stroke-current" strokeWidth="1.65" strokeLinecap="round" strokeLinejoin="round">
        <path d="M5.5 8.5L4 5.5L7.5 6.2C9 5.3 10.4 5 12 5C13.6 5 15 5.3 16.5 6.2L20 5.5L18.5 8.5C19.8 10.2 20 12.8 18.8 15.2C17.6 17.6 15.2 19.5 12 20.5C8.8 19.5 6.4 17.6 5.2 15.2C4 12.8 4.2 10.2 5.5 8.5Z" />
        <circle cx="9.2" cy="11.2" r="0.9" fill="currentColor" stroke="none" />
        <circle cx="14.8" cy="11.2" r="0.9" fill="currentColor" stroke="none" />
        <path d="M10.4 14.3H13.6L12 16L10.4 14.3Z" fill="currentColor" />
        <path d="M9.5 17.2C10.5 18 13.5 18 14.5 17.2" />
      </svg>
    );
  }

  // Kite / Patang (پتنگ)
  if (s.includes("kite") || s.includes("patang") || s.includes("پتنگ")) {
    return (
      <svg viewBox="0 0 24 24" className="size-6 fill-none stroke-current" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round">
        <polygon points="12,3 19,10 12,18 5,10" />
        <path d="M12 3V18" />
        <path d="M5 10H19" />
        <path d="M12 18C13.5 19.5 11.5 21 14 22" />
      </svg>
    );
  }

  // Crescent / Moon (چاند / ہلال)
  if (s.includes("crescent") || s.includes("moon") || s.includes("hilal") || s.includes("چاند") || s.includes("ہلال")) {
    return (
      <svg viewBox="0 0 24 24" className="size-6 fill-current">
        <path d="M15.4 4.2A8 8 0 1 0 19.8 16.5A6.6 6.6 0 1 1 15.4 4.2Z" />
      </svg>
    );
  }

  // 5-Pointed Star / Sitara (ستارہ)
  if (s.includes("star") || s.includes("sitara") || s.includes("ستارہ")) {
    return (
      <svg viewBox="0 0 24 24" className="size-6 fill-none stroke-current" strokeWidth="1.7" strokeLinejoin="round">
        <polygon points="12,3 14.8,8.7 21,9.6 16.5,14 17.6,20.2 12,17.2 6.4,20.2 7.5,14 3,9.6 9.2,8.7" />
      </svg>
    );
  }

  // Boat / Kashti (کشتی)
  if (s.includes("boat") || s.includes("kashti") || s.includes("کشتی")) {
    return (
      <svg viewBox="0 0 24 24" className="size-6 fill-none stroke-current" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round">
        <path d="M12 4V14" />
        <path d="M12 4L18 12H12" />
        <path d="M3.5 15H20.5L18.2 19.5H5.8L3.5 15Z" />
      </svg>
    );
  }

  if (s.includes("scale") || s.includes("tarazu") || s.includes("ترازو")) return <Scale className="size-5" />;
  if (s.includes("tree") || s.includes("darakht") || s.includes("درخت")) return <Trees className="size-5" />;
  if (s.includes("cycle") || s.includes("bike") || s.includes("سائیکل")) return <Bike className="size-5" />;
  if (s.includes("flower") || s.includes("rose") || s.includes("پھول")) return <Flower2 className="size-5" />;
  if (s.includes("sun") || s.includes("سورج")) return <Sun className="size-5" />;
  if (s.includes("crown") || s.includes("تاج")) return <Crown className="size-5" />;
  if (s.includes("umbrella") || s.includes("چھتری")) return <Umbrella className="size-5" />;
  if (s.includes("torch") || s.includes("flame") || s.includes("مشعل")) return <Flame className="size-5" />;
  if (s.includes("pen") || s.includes("feather") || s.includes("قلم")) return <Feather className="size-5" />;
  if (s.includes("shield") || s.includes("ڈھال")) return <Shield className="size-5" />;
  if (s.includes("compass") || s.includes("قطب")) return <Compass className="size-5" />;
  if (s.includes("flag") || s.includes("جھنڈا")) return <Flag className="size-5" />;
  if (s.includes("key") || s.includes("chabi") || s.includes("چابی")) return <KeyRound className="size-5" />;
  if (s.includes("bell") || s.includes("ghanti") || s.includes("گھنٹی")) return <Bell className="size-5" />;
  if (s.includes("clock") || s.includes("watch") || s.includes("ghari") || s.includes("گھڑی")) return <Clock className="size-5" />;
  if (s.includes("lock") || s.includes("tala") || s.includes("تالا")) return <Lock className="size-5" />;

  // Clean Civic Ballot Stamp fallback (instead of generic sparkles)
  return (
    <svg viewBox="0 0 24 24" className="size-5 fill-none stroke-current" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round">
      <rect x="4" y="10" width="16" height="10" rx="2" />
      <path d="M8 10V6.5C8 5.7 8.7 5 9.5 5H14.5C15.3 5 16 5.7 16 6.5V10" />
      <path d="M9 14.5L11 16.5L15 12.5" />
    </svg>
  );
}

export function ElectoralSymbolBadge({
  symbolName,
  symbolImageUrl,
  highContrast = false,
  selected = false,
}: {
  symbolName: string;
  symbolImageUrl?: string | null;
  highContrast?: boolean;
  selected?: boolean;
}) {
  const [imgFailed, setImgFailed] = useState(false);

  if (symbolImageUrl && !imgFailed) {
    return (
      <span
        aria-hidden="true"
        title={symbolName}
        className={cn(
          "flex size-10 shrink-0 items-center justify-center overflow-hidden rounded-[var(--radius-control)] border bg-white p-1 transition-colors",
          highContrast
            ? selected
              ? "border-2 border-[#FFD60A]"
              : "border-white/70"
            : selected
              ? "border-2 border-brand ring-1 ring-brand/30"
              : "border-hairline",
        )}
      >
        <img
          src={symbolImageUrl}
          alt=""
          className="h-full w-full object-contain"
          loading="lazy"
          onError={() => setImgFailed(true)}
        />
      </span>
    );
  }

  return (
    <span
      aria-hidden="true"
      title={symbolName}
      className={cn(
        "flex size-10 shrink-0 items-center justify-center rounded-[var(--radius-control)] border transition-colors",
        highContrast
          ? selected
            ? "border-[#FFD60A] bg-[#FFD60A] text-black"
            : "border-white/70 bg-black text-white"
          : selected
            ? "border-brand bg-brand text-brand-fg"
            : "border-hairline bg-subtle text-ink",
      )}
    >
      {resolveSymbolIcon(symbolName)}
    </span>
  );
}
