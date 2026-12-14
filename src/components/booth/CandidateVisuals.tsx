import {
  Award,
  Bike,
  BookOpen,
  Compass,
  Crown,
  Feather,
  Flag,
  Flame,
  Flower2,
  Lamp,
  Scale,
  Shield,
  Sparkles,
  Star,
  Sun,
  Trees,
  Umbrella,
  User,
} from "lucide-react";
import type { ReactNode } from "react";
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
  // Deterministic civic palette from party name hash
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
  highContrast = false,
  className,
}: {
  partyName: string;
  highContrast?: boolean;
  className?: string;
}) {
  const { top, mid, bottom, isIndependent } = resolveFlagStripes(partyName);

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

function resolveSymbolIcon(symbolName: string): ReactNode {
  const s = symbolName.trim().toLowerCase();
  if (s.includes("scale") || s.includes("tarazu") || s.includes("ترازو")) return <Scale className="size-5" />;
  if (s.includes("book") || s.includes("kitab") || s.includes("کتاب")) return <BookOpen className="size-5" />;
  if (s.includes("star") || s.includes("sitara") || s.includes("ستارہ")) return <Star className="size-5" />;
  if (s.includes("tree") || s.includes("darakht") || s.includes("درخت")) return <Trees className="size-5" />;
  if (s.includes("lamp") || s.includes("lantern") || s.includes("چراغ") || s.includes("لالٹین"))
    return <Lamp className="size-5" />;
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
  if (s.includes("bat") || s.includes("بلا")) {
    return (
      <svg viewBox="0 0 24 24" className="size-5 fill-none stroke-current" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
        <path d="M18.5 3.5L20.5 5.5L11 15L9 13L18.5 3.5Z" />
        <path d="M9 13L5.5 16.5C4.7 17.3 4.7 18.6 5.5 19.4C6.3 20.2 7.6 20.2 8.4 19.4L11.5 16.3" />
      </svg>
    );
  }
  if (s.includes("arrow") || s.includes("teer") || s.includes("تیر")) {
    return (
      <svg viewBox="0 0 24 24" className="size-5 fill-none stroke-current" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
        <path d="M5 19L19 5" />
        <path d="M13 5H19V11" />
        <path d="M5 15V19H9" />
      </svg>
    );
  }
  if (s.includes("lion") || s.includes("tiger") || s.includes("sher") || s.includes("شیر")) {
    return <Award className="size-5" />;
  }
  return <Sparkles className="size-5" />;
}

export function ElectoralSymbolBadge({
  symbolName,
  highContrast = false,
  selected = false,
}: {
  symbolName: string;
  highContrast?: boolean;
  selected?: boolean;
}) {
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
