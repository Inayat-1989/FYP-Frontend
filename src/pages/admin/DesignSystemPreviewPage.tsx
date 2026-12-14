import {
  ArrowLeft,
  Bell,
  Bot,
  CheckCircle2,
  Command as CommandIcon,
  Component,
  CornerDownLeft,
  Fingerprint,
  HelpCircle,
  Inbox,
  LayoutDashboard,
  Lock,
  Mic,
  Moon,
  Palette,
  RotateCcw,
  Search,
  ShieldCheck,
  Sparkles,
  Sun,
  Users,
  Volume2,
  Vote,
  X,
} from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { Link } from "react-router-dom";
import { toast } from "sonner";
import { playEarcon, type EarconKind } from "@/accessibility/earcons";
import { SttVoiceEngine, type SttSnapshot } from "@/accessibility/sttEngine";
import { TtsQueueEngine, type TtsEngineSnapshot } from "@/accessibility/ttsEngine";
import { AdminSidebarPreview } from "@/components/admin/AdminSidebarPreview";
import {
  ChartCard,
  CivicBarChart,
  CivicDonutChart,
  TurnoutAreaChart,
  type CategoryMetric,
  type TurnoutPoint,
} from "@/components/admin/ChartCard";
import { CommandPalette } from "@/components/admin/CommandPalette";
import { DataTable, type DataTableColumn } from "@/components/admin/DataTable";
import { HealthPopover } from "@/components/admin/HealthPopover";
import { KpiStatCard } from "@/components/admin/KpiStatCard";
import { BiometricScanRing, type BiometricRingState } from "@/components/booth/BiometricScanRing";
import { BoothHeader } from "@/components/booth/BoothHeader";
import { TactileKeybar } from "@/components/booth/TactileKeybar";
import { TtsCaptionStrip } from "@/components/booth/TtsCaptionStrip";
import { VoiceAssistantSheet } from "@/components/booth/VoiceAssistantSheet";
import { Badge } from "@/components/ui/Badge";
import { Button } from "@/components/ui/Button";
import { Card, CardContent, CardDescription, CardFooter, CardHeader, CardTitle } from "@/components/ui/Card";
import { CopyButton } from "@/components/ui/CopyButton";
import { Dialog, DialogClose, DialogContent, DialogTrigger } from "@/components/ui/Dialog";
import { Drawer } from "@/components/ui/Drawer";
import { EmptyState } from "@/components/ui/EmptyState";
import { Input } from "@/components/ui/Input";
import { Kbd } from "@/components/ui/Kbd";
import { SegmentedCodeInput } from "@/components/ui/SegmentedCodeInput";
import { Select } from "@/components/ui/Select";
import { KpiSkeleton, TableSkeleton } from "@/components/ui/Skeleton";
import { Switch } from "@/components/ui/Switch";
import { SegmentedTabs, TabsContent } from "@/components/ui/Tabs";
import { Tooltip } from "@/components/ui/Tooltip";
import { useBoothAccessibility } from "@/context/BoothAccessibilityContext";
import { useAdminTheme } from "@/context/ThemeContext";
import { cn } from "@/lib/cn";

interface SampleCitizenRow {
  id: string;
  cnic: string;
  name: string;
  constituency: string;
  biometric: "ENROLLED" | "PENDING";
  status: "ACTIVE" | "DECEASED";
  enrolledAt: string;
}

const SAMPLE_TURNOUT: TurnoutPoint[] = [
  { time: "08:00", verified: 14, votes: 12 },
  { time: "09:00", verified: 38, votes: 35 },
  { time: "10:00", verified: 72, votes: 68 },
  { time: "11:00", verified: 118, votes: 114 },
  { time: "12:00", verified: 164, votes: 159 },
  { time: "13:00", verified: 215, votes: 211 },
  { time: "14:00", verified: 268, votes: 264 },
];

const SAMPLE_CONSTITUENCY_BARS: CategoryMetric[] = [
  { label: "NA-128", count: 84 },
  { label: "NA-129", count: 67 },
  { label: "PP-161", count: 59 },
  { label: "PP-162", count: 54 },
];

const SAMPLE_ROLE_DONUT: CategoryMetric[] = [
  { label: "Creator Superuser", count: 1 },
  { label: "Super Admin", count: 3 },
  { label: "Election Manager", count: 6 },
  { label: "Viewer", count: 4 },
];

const SAMPLE_CITIZENS: SampleCitizenRow[] = [
  {
    id: "cit-1",
    cnic: "35202-1234567-1",
    name: "Ayesha Siddiqui",
    constituency: "NA-128 / PP-161",
    biometric: "ENROLLED",
    status: "ACTIVE",
    enrolledAt: "2026-12-10 14:22",
  },
  {
    id: "cit-2",
    cnic: "35202-9876543-3",
    name: "Muhammad Bilal Tariq",
    constituency: "NA-128 / PP-162",
    biometric: "ENROLLED",
    status: "ACTIVE",
    enrolledAt: "2026-12-10 15:05",
  },
  {
    id: "cit-3",
    cnic: "61101-4455667-9",
    name: "Zainab Fatima",
    constituency: "NA-129 / PP-161",
    biometric: "PENDING",
    status: "ACTIVE",
    enrolledAt: "—",
  },
  {
    id: "cit-4",
    cnic: "42101-7788990-5",
    name: "Tariq Mahmood",
    constituency: "NA-129 / PP-162",
    biometric: "ENROLLED",
    status: "DECEASED",
    enrolledAt: "2025-08-19 09:10",
  },
];

const SWATCH_GROUPS = [
  {
    title: "Surfaces & Hairlines",
    swatches: [
      { name: "Canvas (Porcelain)", token: "--surface-canvas", cls: "bg-canvas" },
      { name: "Sidebar (Warm Stone)", token: "--surface-sidebar", cls: "bg-sidebar" },
      { name: "Card Surface", token: "--surface-card", cls: "bg-card" },
      { name: "Subtle Surface", token: "--surface-subtle", cls: "bg-subtle" },
      { name: "1px Hairline Border", token: "--border-hairline", cls: "bg-hairline" },
    ],
  },
  {
    title: "Civic Brand (Pakistani Emerald)",
    swatches: [
      { name: "Brand Primary", token: "--brand-primary", cls: "bg-brand" },
      { name: "Brand Hover (Flag Green)", token: "--brand-primary-hover", cls: "bg-brand-hover" },
      { name: "Institutional Header", token: "--brand-header", cls: "bg-brand-header" },
      { name: "Brand Soft Tint", token: "--brand-soft", cls: "bg-brand-soft" },
    ],
  },
  {
    title: "Semantic Status",
    swatches: [
      { name: "Success (Emerald)", token: "--status-success", cls: "bg-success" },
      { name: "Info (Civic Teal)", token: "--status-info", cls: "bg-info" },
      { name: "Warning (Amber)", token: "--status-warning", cls: "bg-warning" },
      { name: "Danger (Crimson)", token: "--status-danger", cls: "bg-danger" },
    ],
  },
];

export function DesignSystemPreviewPage() {
  const { resolvedTheme, toggleTheme } = useAdminTheme();
  const booth = useBoothAccessibility();

  const [activeTab, setActiveTab] = useState("foundations");
  const [commandOpen, setCommandOpen] = useState(false);

  // Interactive Component Demos
  const [cnicVal, setCnicVal] = useState("3520212345");
  const [otpVal, setOtpVal] = useState("482");
  const [pinVal, setPinVal] = useState("12");
  const [shakeKey, setShakeKey] = useState(0);
  const [selectRole, setSelectRole] = useState("ELECTION_MANAGER");
  const [demoLoading, setDemoLoading] = useState(false);
  const [drawerOpen, setDrawerOpen] = useState(false);
  const [selectedCitizen, setSelectedCitizen] = useState<SampleCitizenRow | null>(null);
  const [searchQuery, setSearchQuery] = useState("");
  const [kpiSeed, setKpiSeed] = useState(1);

  // Voter Booth Studio Demos
  const [boothCnic, setBoothCnic] = useState("352021234");
  const [biometricState, setBiometricState] = useState<BiometricRingState>("idle");
  const [assistantOpen, setAssistantOpen] = useState(false);

  // Live TTS + Half-Duplex STT Engines for Studio Tab
  const ttsRef = useRef<TtsQueueEngine | null>(null);
  if (ttsRef.current === null) {
    ttsRef.current = new TtsQueueEngine();
    ttsRef.current.setRepeatEnabled(false);
  }
  const ttsEngine = ttsRef.current;

  const sttRef = useRef<SttVoiceEngine | null>(null);
  if (sttRef.current === null) {
    sttRef.current = new SttVoiceEngine();
  }
  const sttEngine = sttRef.current;

  const [ttsSnap, setTtsSnap] = useState<TtsEngineSnapshot>(() => ttsEngine.getSnapshot());
  const [sttSnap, setSttSnap] = useState<SttSnapshot>(() => sttEngine.getSnapshot());

  // Apply Admin data-theme cleanly while viewing this preview page
  useEffect(() => {
    const root = document.documentElement;
    if (resolvedTheme === "dark") {
      root.setAttribute("data-theme", "dark");
    } else {
      root.removeAttribute("data-theme");
    }
    return () => {
      root.removeAttribute("data-theme");
    };
  }, [resolvedTheme]);

  // Wire TTS + Half-Duplex STT subscriptions
  useEffect(() => {
    const unsubTts = ttsEngine.subscribe(setTtsSnap);
    const unsubStt = sttEngine.subscribe(setSttSnap);
    const unbindHalfDuplex = sttEngine.bindToTtsEngine(ttsEngine);

    sttEngine.setCallbacks({
      onWakeWord: (stripped) => {
        setAssistantOpen(true);
        toast.success("Wake-word detected", {
          description: stripped ? `Opening Voice Assistant: "${stripped}"` : "Opening Voice Assistant",
        });
      },
      onFinalTranscript: (transcript) => {
        toast.info("STT Final Transcript (ephemeral)", { description: transcript });
      },
    });

    return () => {
      unsubTts();
      unsubStt();
      unbindHalfDuplex();
      ttsEngine.destroy();
      sttEngine.destroy();
    };
  }, [sttEngine, ttsEngine]);

  useEffect(() => {
    ttsEngine.setPlaybackRate(booth.ttsRate);
  }, [booth.ttsRate, ttsEngine]);

  useEffect(() => {
    ttsEngine.setVolume(booth.volume);
  }, [booth.volume, ttsEngine]);

  useEffect(() => {
    ttsEngine.setMuted(booth.muted);
  }, [booth.muted, ttsEngine]);

  useEffect(() => {
    sttEngine.setLanguage(booth.language);
  }, [booth.language, sttEngine]);

  // Keyboard shortcuts while on the Voter Booth Studio tab
  useEffect(() => {
    if (activeTab !== "booth") return;
    function onKeyDown(event: KeyboardEvent) {
      const target = event.target as HTMLElement | null;
      const inTextInput = target?.tagName === "INPUT" || target?.tagName === "TEXTAREA";

      if (event.key === "F1") {
        event.preventDefault();
        setAssistantOpen((o) => !o);
        return;
      }
      if (!inTextInput && event.key.toLowerCase() === "h") {
        event.preventDefault();
        booth.toggleHighContrast();
        playEarcon("tick");
      }
      if (!inTextInput && event.key.toLowerCase() === "m") {
        event.preventDefault();
        sttEngine.toggleListening();
      }
      if (!inTextInput && event.key.toLowerCase() === "r") {
        event.preventDefault();
        speakSampleBoothGuide();
      }
    }
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  });

  function speakSampleBoothGuide() {
    const msg =
      booth.language === "ur"
        ? "پاکستان ای ووٹنگ بوتھ میں خوش آمدید۔ براہ کرم اپنا تیرہ ہندسوں کا شناختی کارڈ نمبر درج کریں اور انٹر دبائیں۔"
        : "Welcome to the Pakistan Accessible E-Voting Booth. Please enter your 13-digit CNIC number and press Enter.";
    ttsEngine.enqueue(msg, booth.language, { priority: "ACTION", interrupt: true });
  }

  function speakSampleCriticalError() {
    const msg =
      booth.language === "ur"
        ? "براہ کرم مکمل تیرہ ہندسوں کا شناختی کارڈ نمبر درج کریں۔"
        : "Please enter a complete 13-digit CNIC number before continuing.";
    ttsEngine.enqueue(msg, booth.language, { priority: "CRITICAL", interrupt: true });
    playEarcon("error");
  }

  const filteredCitizens = SAMPLE_CITIZENS.filter((row) => {
    const q = searchQuery.trim().toLowerCase();
    if (!q) return true;
    return (
      row.name.toLowerCase().includes(q) ||
      row.cnic.includes(q) ||
      row.constituency.toLowerCase().includes(q)
    );
  });

  const citizenColumns: Array<DataTableColumn<SampleCitizenRow>> = [
    {
      key: "cnic",
      header: "CNIC",
      sortable: true,
      sortValue: (r) => r.cnic,
      render: (r) => (
        <div className="flex items-center gap-1.5">
          <span className="font-mono font-semibold tabular-nums">{r.cnic}</span>
          <span onClick={(e) => e.stopPropagation()}>
            <CopyButton value={r.cnic} label="CNIC copied" />
          </span>
        </div>
      ),
    },
    {
      key: "name",
      header: "Citizen Name",
      sortable: true,
      sortValue: (r) => r.name,
      render: (r) => <span className="font-semibold text-ink">{r.name}</span>,
    },
    {
      key: "constituency",
      header: "Constituency",
      sortable: true,
      sortValue: (r) => r.constituency,
      render: (r) => <span className="font-mono text-ink-secondary">{r.constituency}</span>,
    },
    {
      key: "biometric",
      header: "Biometric",
      sortable: true,
      sortValue: (r) => r.biometric,
      render: (r) => (
        <Badge tone={r.biometric === "ENROLLED" ? "emerald" : "amber"} dot>
          {r.biometric}
        </Badge>
      ),
    },
    {
      key: "status",
      header: "Civil Status",
      render: (r) => (
        <Badge tone={r.status === "ACTIVE" ? "brand" : "crimson"}>{r.status}</Badge>
      ),
    },
    {
      key: "enrolledAt",
      header: "Enrolled",
      align: "right",
      render: (r) => <span className="font-mono text-ink-muted tabular-nums">{r.enrolledAt}</span>,
    },
  ];

  return (
    <div className="ds-root min-h-screen bg-canvas text-ink">
      <CommandPalette open={commandOpen} onOpenChange={setCommandOpen} />

      {/* Top Executive Utility Bar */}
      <header className="sticky top-0 z-30 border-b border-hairline bg-card/90 backdrop-blur-md">
        <div className="mx-auto flex max-w-7xl flex-wrap items-center justify-between gap-3 px-4 py-3 sm:px-6">
          <div className="flex items-center gap-3">
            <Link to="/admin">
              <Button variant="secondary" size="sm" leftIcon={<ArrowLeft />}>
                Admin
              </Button>
            </Link>
            <div className="h-5 w-px bg-hairline" />
            <div>
              <div className="flex items-center gap-2">
                <h1 className="font-display text-sm font-semibold tracking-[-0.015em] text-ink sm:text-[15px]">
                  Civic Emerald Design System
                </h1>
                <Badge tone="brand">Phase 1 · Refined</Badge>
              </div>
              <p className="text-[11px] text-ink-muted">
                Pakistani Emerald &amp; Crisp White · Strict Inter + Gulzar Nastaliq · 6px/8px Sharp Geometry
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <HealthPopover />

            <Button
              variant="secondary"
              size="sm"
              leftIcon={<CommandIcon />}
              rightIcon={<Kbd>Ctrl+K</Kbd>}
              onClick={() => setCommandOpen(true)}
            >
              Command
            </Button>

            <Tooltip content={`Switch to ${resolvedTheme === "dark" ? "Light Porcelain" : "Dark Obsidian-Pine"}`}>
              <Button
                variant="secondary"
                size="icon-sm"
                onClick={toggleTheme}
                aria-label="Toggle Admin theme"
              >
                {resolvedTheme === "dark" ? <Sun /> : <Moon />}
              </Button>
            </Tooltip>
          </div>
        </div>
      </header>

      <main className="mx-auto max-w-7xl space-y-6 px-4 py-6 sm:px-6">
        <SegmentedTabs
          value={activeTab}
          onValueChange={setActiveTab}
          layoutId="ds-preview-tabs"
          items={[
            { value: "foundations", label: "Foundations & Colors", icon: <Palette /> },
            { value: "components", label: "Buttons, Inputs & Craft", icon: <Component /> },
            { value: "admin", label: "Admin Pro Patterns", icon: <LayoutDashboard /> },
            { value: "booth", label: "Voter Booth & Voice Studio", icon: <Vote />, badge: "TTS/STT" },
          ]}
        >
          {/* ================================================================
              TAB 1: FOUNDATIONS & COLORS
              ================================================================ */}
          <TabsContent value="foundations" className="mt-6 space-y-6 focus:outline-none">
            <div className="grid gap-5 lg:grid-cols-3">
              {SWATCH_GROUPS.map((group) => (
                <Card key={group.title}>
                  <CardHeader>
                    <div>
                      <CardTitle>{group.title}</CardTitle>
                      <CardDescription>Auto-adapts across Light, Dark &amp; AAA High-Contrast</CardDescription>
                    </div>
                  </CardHeader>
                  <CardContent className="space-y-2.5">
                    {group.swatches.map((sw) => (
                      <div
                        key={sw.token}
                        className="flex items-center justify-between gap-3 rounded-[var(--radius-control)] border border-hairline bg-subtle/40 px-3 py-2"
                      >
                        <div className="flex items-center gap-3">
                          <span className={cn("size-8 rounded-[var(--radius-control)] border border-border-strong", sw.cls)} />
                          <div>
                            <div className="text-xs font-semibold text-ink">{sw.name}</div>
                            <code className="font-mono text-[11px] text-ink-muted">{sw.token}</code>
                          </div>
                        </div>
                        <CopyButton value={`var(${sw.token})`} label="CSS token copied" />
                      </div>
                    ))}
                  </CardContent>
                </Card>
              ))}
            </div>

            {/* Bilingual Self-Hosted Typography Specimen */}
            <div className="grid gap-5 lg:grid-cols-2">
              <Card>
                <CardHeader>
                  <div>
                    <CardTitle>Single Unified English Typography (Inter)</CardTitle>
                    <CardDescription>Inter (400 / 500 / 600) with built-in tabular-nums — zero mixed fonts</CardDescription>
                  </div>
                  <Badge tone="emerald">Offline Ready</Badge>
                </CardHeader>
                <CardContent className="space-y-4">
                  <div className="space-y-1 border-b border-hairline pb-3">
                    <span className="text-[11px] font-medium text-ink-muted">
                      Inter · 600 Semibold Display
                    </span>
                    <p className="text-xl font-semibold tracking-[-0.02em] text-ink">
                      General Election 2026 — NA-128 Lahore
                    </p>
                  </div>
                  <div className="space-y-1 border-b border-hairline pb-3">
                    <span className="text-[11px] font-medium text-ink-muted">
                      Inter · 400 Regular Body
                    </span>
                    <p className="text-sm leading-relaxed text-ink-secondary">
                      Strict NA vs. sum(PA) block reconciliation ensures zero disenfranchisement before any election
                      advances from DRAFT to SCHEDULED.
                    </p>
                  </div>
                  <div className="space-y-1">
                    <span className="text-[11px] font-medium text-ink-muted">
                      Inter · Tabular Numbers (CNIC, Timers &amp; Codes — Same Consistent Font)
                    </span>
                    <div className="flex flex-wrap items-center gap-2.5 text-xs font-medium tabular-nums text-ink">
                      <span className="rounded-[6px] border border-hairline bg-subtle px-2.5 py-1">35202-1234567-1</span>
                      <span className="rounded-[6px] border border-brand-soft-border bg-brand-soft px-2.5 py-1 text-brand">04:58</span>
                      <span className="rounded-[6px] border border-hairline bg-subtle px-2.5 py-1 text-ink-secondary">NA-128 / PP-161</span>
                    </div>
                  </div>
                </CardContent>
              </Card>

              <Card>
                <CardHeader>
                  <div>
                    <CardTitle>Pakistani Urdu Nastaliq Typography</CardTitle>
                    <CardDescription>Gulzar — graceful modern Pakistani Nastaliq (true 400 weight, zero faux-bold)</CardDescription>
                  </div>
                  <Badge tone="brand">Default Booth Script</Badge>
                </CardHeader>
                <CardContent dir="rtl" className="space-y-4">
                  <div className="space-y-1 border-b border-hairline pb-3">
                    <span className="font-mono text-[10px] uppercase tracking-wider text-ink-muted" dir="ltr">
                      Gulzar Pakistani Nastaliq · Display
                    </span>
                    <p className="font-urdu-text text-2xl text-ink">
                      پاکستان ای ووٹنگ سسٹم — محفوظ، خفیہ اور آزادانہ ووٹ
                    </p>
                  </div>
                  <div className="space-y-1 border-b border-hairline pb-3">
                    <span className="font-mono text-[10px] uppercase tracking-wider text-ink-muted" dir="ltr">
                      Gulzar Pakistani Nastaliq · Reading Copy
                    </span>
                    <p className="font-urdu-text text-base text-ink-secondary">
                      اپنا تیرہ ہندسوں کا شناختی کارڈ نمبر درج کریں اور لیپ ٹاپ کے فنگر پرنٹ سینسر سے تصدیق مکمل
                      کریں۔ کسی بھی وقت رہنمائی سننے کے لیے R دبائیں۔
                    </p>
                  </div>
                  <div className="flex flex-wrap items-center gap-2">
                    <Button variant="primary" size="md">
                      <span className="font-urdu-text text-sm leading-normal">شناختی کارڈ کی تصدیق کریں</span>
                    </Button>
                    <Button variant="secondary" size="md">
                      <span className="font-urdu-text text-sm leading-normal">دوبارہ سنیں</span>
                    </Button>
                  </div>
                </CardContent>
              </Card>
            </div>
          </TabsContent>

          {/* ================================================================
              TAB 2: BUTTONS, INPUTS & MICRO-CRAFT
              ================================================================ */}
          <TabsContent value="components" className="mt-6 space-y-6 focus:outline-none">
            <div className="grid gap-5 lg:grid-cols-2">
              <Card>
                <CardHeader>
                  <div>
                    <CardTitle>Button Hierarchy &amp; Tactile Depth</CardTitle>
                    <CardDescription>Sharp 6px radii, inner-edge polish, active scale(0.985)</CardDescription>
                  </div>
                </CardHeader>
                <CardContent className="space-y-4">
                  <div className="flex flex-wrap items-center gap-2.5">
                    <Button variant="primary" leftIcon={<CheckCircle2 />}>
                      Primary Action
                    </Button>
                    <Button variant="secondary" leftIcon={<ShieldCheck />}>
                      Secondary
                    </Button>
                    <Button variant="outline">Outline</Button>
                    <Button variant="ghost">Ghost</Button>
                    <Button variant="danger" leftIcon={<Lock />}>
                      Lock Account
                    </Button>
                    <Button variant="danger-outline">Revoke Session</Button>
                  </div>

                  <div className="flex flex-wrap items-center gap-2.5 border-t border-hairline pt-4">
                    <Button size="sm" variant="primary">
                      Small
                    </Button>
                    <Button size="md" variant="primary">
                      Default
                    </Button>
                    <Button size="lg" variant="primary">
                      Large
                    </Button>
                    <Button
                      size="md"
                      variant="primary"
                      loading={demoLoading}
                      loadingText="Verifying..."
                      onClick={() => {
                        setDemoLoading(true);
                        window.setTimeout(() => {
                          setDemoLoading(false);
                          toast.success("Action completed cleanly");
                        }, 1200);
                      }}
                    >
                      Test Loading State
                    </Button>
                  </div>

                  <div className="border-t border-hairline pt-4">
                    <Button variant="civic-xl" size="xl" className="w-full" leftIcon={<Fingerprint />}>
                      Civic XL Primary Booth Action (Enter)
                    </Button>
                  </div>
                </CardContent>
              </Card>

              <Card>
                <CardHeader>
                  <div>
                    <CardTitle>Standard Inputs, Select, Badges &amp; Overlays</CardTitle>
                    <CardDescription>1px hairline borders, double focus rings, zero template clutter</CardDescription>
                  </div>
                </CardHeader>
                <CardContent className="space-y-4">
                  <div className="grid gap-3 sm:grid-cols-2">
                    <Input
                      label="Admin Identifier"
                      placeholder="username or email"
                      leadingIcon={<Users />}
                      hint="Layer 1 of 3-layer admin auth"
                    />
                    <Input
                      label="Password"
                      type="password"
                      defaultValue="SecurePass2026!"
                      hint="Click eye icon to toggle"
                    />
                  </div>

                  <div className="grid gap-3 sm:grid-cols-2">
                    <Select
                      label="4-Tier Admin Role"
                      value={selectRole}
                      onValueChange={setSelectRole}
                      options={[
                        { value: "SUPER_ADMIN", label: "Super Admin", hint: "Manages admins, OTPs & PINs" },
                        { value: "ELECTION_MANAGER", label: "Election Manager", hint: "Elections, CSVs & results" },
                        { value: "VIEWER", label: "Viewer (Read-Only)", hint: "Audit & monitoring only" },
                      ]}
                    />
                    <Input
                      label="Validation Error State"
                      defaultValue="NA-999"
                      mono
                      error="NA vs sum(PA) count mismatch blocks scheduling."
                    />
                  </div>

                  <div className="flex flex-wrap items-center gap-2 border-t border-hairline pt-4">
                    <Badge tone="emerald" dot pulse>
                      OPEN ELECTION
                    </Badge>
                    <Badge tone="brand">VERIFIED</Badge>
                    <Badge tone="teal">BLIND SIGNED</Badge>
                    <Badge tone="amber" dot>
                      PENDING OTP
                    </Badge>
                    <Badge tone="crimson">LOCKED</Badge>
                    <Badge tone="neutral">DRAFT</Badge>
                  </div>
                </CardContent>
                <CardFooter>
                  <div className="flex flex-wrap items-center gap-2">
                    <Dialog>
                      <DialogTrigger asChild>
                        <Button variant="secondary" size="sm">
                          Open Modal
                        </Button>
                      </DialogTrigger>
                      <DialogContent
                        title="Confirm Election Transition"
                        description="Advancing an election from DRAFT to SCHEDULED freezes constituency block mappings."
                        footer={
                          <>
                            <DialogClose asChild>
                              <Button variant="secondary" size="sm">
                                Cancel
                              </Button>
                            </DialogClose>
                            <DialogClose asChild>
                              <Button
                                variant="primary"
                                size="sm"
                                onClick={() => toast.success("Election transitioned to SCHEDULED")}
                              >
                                Freeze &amp; Schedule
                              </Button>
                            </DialogClose>
                          </>
                        }
                      >
                        <p className="text-xs leading-relaxed text-ink-secondary">
                          All 18 NA/PA block mappings reconciled with zero discrepancies. RSA-2048 blind signing keys
                          will be generated automatically for each constituency.
                        </p>
                      </DialogContent>
                    </Dialog>

                    <Button variant="secondary" size="sm" onClick={() => setDrawerOpen(true)}>
                      Open Slide-Over Drawer
                    </Button>

                    <Button
                      variant="outline"
                      size="sm"
                      leftIcon={<Bell />}
                      onClick={() =>
                        toast.success("CSV Import Validated", {
                          description: "240 NADRA citizens staged with 0 row errors.",
                        })
                      }
                    >
                      Trigger Toast
                    </Button>
                  </div>
                </CardFooter>
              </Card>
            </div>

            {/* Segmented Code Inputs Showcase */}
            <Card accentTop>
              <CardHeader>
                <div>
                  <CardTitle>Tactile Segmented Inputs (CNIC 5-7-1 · 6-Digit OTP · 4-Digit PIN)</CardTitle>
                  <CardDescription>
                    Click any slot and type or paste digits — features animated pop-in ticks, earcons &amp; error shake
                  </CardDescription>
                </div>
                <Button
                  variant="danger-outline"
                  size="sm"
                  onClick={() => {
                    setShakeKey((k) => k + 1);
                    playEarcon("error");
                  }}
                >
                  Trigger Invalid Shake
                </Button>
              </CardHeader>
              <CardContent className="grid gap-6 lg:grid-cols-3">
                <SegmentedCodeInput
                  preset="cnic"
                  label="Pakistani CNIC (13 digits)"
                  value={cnicVal}
                  onChange={setCnicVal}
                  shakeKey={shakeKey}
                  enableEarcons
                  hint="Auto-formats 5-7-1 visually; supports paste"
                />
                <SegmentedCodeInput
                  preset="otp"
                  label="Admin Layer-2 Email OTP"
                  value={otpVal}
                  onChange={setOtpVal}
                  shakeKey={shakeKey}
                  enableEarcons
                  hint="Sent via local Mailpit (6 digits)"
                />
                <SegmentedCodeInput
                  preset="pin"
                  label="Admin Layer-3 Security PIN"
                  masked
                  value={pinVal}
                  onChange={setPinVal}
                  shakeKey={shakeKey}
                  enableEarcons
                  hint="Masked numeric slot entry"
                />
              </CardContent>
            </Card>

            {/* Skeletons & Empty States */}
            <div className="grid gap-5 lg:grid-cols-2">
              <Card>
                <CardHeader>
                  <div>
                    <CardTitle>Shimmer Skeleton Placeholders</CardTitle>
                    <CardDescription>Replaces jarring "Loading..." text flashes</CardDescription>
                  </div>
                </CardHeader>
                <CardContent className="space-y-4">
                  <div className="grid grid-cols-2 gap-3">
                    <KpiSkeleton />
                    <KpiSkeleton />
                  </div>
                  <div className="rounded-[var(--radius-card)] border border-hairline">
                    <TableSkeleton rows={3} cols={4} />
                  </div>
                </CardContent>
              </Card>

              <Card>
                <CardHeader>
                  <div>
                    <CardTitle>Crafted Empty State</CardTitle>
                    <CardDescription>Clear guidance and direct next action</CardDescription>
                  </div>
                </CardHeader>
                <CardContent>
                  <EmptyState
                    icon={<Inbox />}
                    title="No CSV imports uploaded yet"
                    description="Upload a NADRA Citizens or ECP Constituency CSV file to validate headers, detect row errors, and promote records atomically."
                    action={
                      <Button variant="primary" size="sm" onClick={() => toast.info("Upload drawer would open here")}>
                        Upload First CSV
                      </Button>
                    }
                  />
                </CardContent>
              </Card>
            </div>
          </TabsContent>

          {/* ================================================================
              TAB 3: ADMIN PRO PATTERNS
              ================================================================ */}
          <TabsContent value="admin" className="mt-6 space-y-6 focus:outline-none">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <h2 className="font-display text-base font-semibold tracking-[-0.015em] text-ink">
                  Executive Operations Patterns
                </h2>
                <p className="text-xs text-ink-muted">
                  Collapsible Warm-Stone sidebar, animated KPI count-ups, Recharts visualizations &amp; row-click detail drawers.
                </p>
              </div>
              <Button
                variant="secondary"
                size="sm"
                leftIcon={<RotateCcw />}
                onClick={() => setKpiSeed((s) => s + 1)}
              >
                Replay KPI Count-Up
              </Button>
            </div>

            {/* KPI Grid */}
            <div key={kpiSeed} className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
              <KpiStatCard
                label="Eligible MVP Citizens"
                value={1482}
                icon={<Users />}
                trend={{ label: "+12.4%", positive: true }}
                sublabel="1,196 biometric enrolled · 0 deceased"
              />
              <KpiStatCard
                label="Anonymous Ballots Cast"
                value={264}
                icon={<Vote />}
                tone="teal"
                trend={{ label: "100% matched", positive: true }}
                sublabel="Participation vs AnonymousBallot = 0 diff"
              />
              <KpiStatCard
                label="Biometric Verifications"
                value={268}
                icon={<Fingerprint />}
                sublabel="Platform Windows Hello FIDO2"
              />
              <KpiStatCard
                label="Failed Admin Logins (24h)"
                value={2}
                icon={<ShieldCheck />}
                tone="amber"
                trend={{ label: "0 locked", positive: true }}
                sublabel="3-layer Password → OTP → PIN"
              />
            </div>

            {/* Interactive Collapsible Sidebar Preview */}
            <AdminSidebarPreview />

            {/* Interactive Recharts Grid */}
            <div className="grid gap-5 lg:grid-cols-3">
              <div className="lg:col-span-2">
                <ChartCard
                  title="Live Election Turnout Curve"
                  description="Biometric verifications vs. unlinked RSA blind-signed ballots (hover for details)"
                  action={<Badge tone="emerald" dot pulse>Live Turnout Only</Badge>}
                >
                  <TurnoutAreaChart data={SAMPLE_TURNOUT} />
                </ChartCard>
              </div>
              <ChartCard
                title="4-Tier Admin Governance"
                description="Active administrative accounts by RBAC role"
              >
                <CivicDonutChart data={SAMPLE_ROLE_DONUT} />
              </ChartCard>
            </div>

            <div className="grid gap-5 lg:grid-cols-3">
              <ChartCard
                title="Participation by Constituency"
                description="Aggregated directly in PostgreSQL 16 (embargoed tallies stay hidden while OPEN)"
              >
                <CivicBarChart data={SAMPLE_CONSTITUENCY_BARS} metricName="Voters Participated" />
              </ChartCard>

              <div className="lg:col-span-2">
                <DataTable
                  columns={citizenColumns}
                  data={filteredCitizens}
                  rowKey={(r) => r.id}
                  onRowClick={(row) => setSelectedCitizen(row)}
                  toolbar={
                    <>
                      <div className="w-full max-w-xs">
                        <Input
                          inputSize="sm"
                          value={searchQuery}
                          onChange={(e) => setSearchQuery(e.target.value)}
                          placeholder="Search CNIC, name, or NA/PA..."
                          leadingIcon={<Search />}
                        />
                      </div>
                      <span className="text-[11px] text-ink-muted">
                        Click any row to open Slide-Over Inspector →
                      </span>
                    </>
                  }
                />
              </div>
            </div>
          </TabsContent>

          {/* ================================================================
              TAB 4: VOTER BOOTH & VOICE STUDIO
              ================================================================ */}
          <TabsContent value="booth" className="mt-6 space-y-5 focus:outline-none">
            {/* Studio Quick Controls Bar */}
            <Card>
              <CardContent className="flex flex-wrap items-center justify-between gap-4 py-3.5">
                <div className="flex flex-wrap items-center gap-3">
                  <span className="inline-flex items-center gap-1.5 text-xs font-bold text-ink">
                    <Sparkles className="size-4 text-brand" />
                    Live Voter Booth Studio
                  </span>
                  <span className="text-xs text-ink-muted">
                    Test High-Contrast (<Kbd>H</Kbd>), Scale, Urdu RTL/LTR, TTS speed, Earcons, Half-Duplex STT (<Kbd>M</Kbd>), and Voice Assistant (<Kbd>F1</Kbd>)
                  </span>
                </div>

                <div className="flex flex-wrap items-center gap-4">
                  <Switch
                    id="studio-wake-word"
                    checked={sttSnap.continuousWakeWord}
                    onCheckedChange={(checked) => {
                      booth.setWakeWordEnabled(checked);
                      sttEngine.setContinuousWakeWord(checked);
                    }}
                    label='Wake-Word ("Hey" / "Madad")'
                  />
                  <Switch
                    id="studio-reduced-motion"
                    checked={booth.reducedMotion}
                    onCheckedChange={booth.setReducedMotion}
                    label="Reduce Motion"
                  />
                </div>
              </CardContent>
            </Card>

            {/* Scoped Live Voter Booth Preview Container */}
            <div
              data-contrast={booth.highContrast ? "high" : undefined}
              data-scale={String(booth.textScale)}
              data-reduced-motion={booth.reducedMotion ? "true" : undefined}
              dir={booth.dir}
              className="ds-root ds-scaled overflow-hidden rounded-[var(--radius-modal)] border border-hairline bg-canvas text-ink shadow-[var(--shadow-card)]"
            >
              <BoothHeader
                language={booth.language}
                onLanguageChange={(lang) => {
                  booth.setLanguage(lang);
                  playEarcon("tick");
                }}
                highContrast={booth.highContrast}
                onToggleHighContrast={() => {
                  booth.toggleHighContrast();
                  playEarcon("tick");
                }}
                textScale={booth.textScale}
                onIncreaseTextScale={() => {
                  booth.increaseTextScale();
                  playEarcon("tick");
                }}
                onDecreaseTextScale={() => {
                  booth.decreaseTextScale();
                  playEarcon("tick");
                }}
                ttsSpeaking={ttsSnap.isSpeaking}
                ttsRate={booth.ttsRate}
                onCycleTtsRate={() => {
                  booth.cycleTtsRate();
                  playEarcon("tick");
                }}
                volume={booth.volume}
                muted={booth.muted}
                onToggleMute={() => {
                  booth.toggleMuted();
                  playEarcon("tick");
                }}
                onIncreaseVolume={() => {
                  booth.increaseVolume();
                  playEarcon("tick");
                }}
                onDecreaseVolume={() => {
                  booth.decreaseVolume();
                  playEarcon("tick");
                }}
                sttStatus={sttSnap.status}
                onToggleMic={() => sttEngine.toggleListening()}
              />

              <div className="mx-auto max-w-4xl space-y-5 px-4 py-6 sm:px-6">
                {/* Main Focal Booth Card */}
                <Card accentTop className="overflow-hidden">
                  <CardContent className="grid gap-6 p-6 md:grid-cols-5 md:items-center">
                    <div className="space-y-4 md:col-span-3">
                      <div className="flex flex-wrap items-center gap-2">
                        <Badge tone="brand" dot>
                          {booth.language === "ur" ? "مرحلہ 1 از 2 · شناخت" : "Step 1 of 2 · Identity"}
                        </Badge>
                        {sttSnap.status === "paused_for_tts" ? (
                          <Badge tone="amber">
                            {booth.language === "ur" ? "مائیک محفوظ (TTS جاری)" : "Mic Paused (Echo Guard)"}
                          </Badge>
                        ) : null}
                      </div>

                      <div>
                        <h2
                          className={cn(
                            "text-lg font-semibold tracking-[-0.015em] text-ink sm:text-xl",
                            booth.language === "ur" ? "font-urdu-text text-2xl" : "font-display",
                          )}
                        >
                          {booth.language === "ur"
                            ? "اپنا شناختی کارڈ نمبر درج کریں"
                            : "Enter Your 13-Digit CNIC"}
                        </h2>
                        <p
                          className={cn(
                            "mt-1 text-xs text-ink-secondary sm:text-sm",
                            booth.language === "ur" && "font-urdu-text text-sm",
                          )}
                        >
                          {booth.language === "ur"
                            ? "بغیر ڈیش کے تیرہ ہندسے ٹائپ کریں، پھر تصدیق کے لیے انٹر دبائیں۔"
                            : "Type 13 digits without dashes, then press Enter to scan your fingerprint."}
                        </p>
                      </div>

                      <SegmentedCodeInput
                        preset="cnic"
                        size="lg"
                        isUrduLabel={booth.language === "ur"}
                        label={booth.language === "ur" ? "قومی شناختی کارڈ نمبر" : "National Identity Number (CNIC)"}
                        value={boothCnic}
                        onChange={setBoothCnic}
                        enableEarcons
                      />

                      <div className="flex flex-wrap items-center gap-2.5 pt-1">
                        <Button
                          variant="civic-xl"
                          size="lg"
                          className="flex-1"
                          leftIcon={<Fingerprint />}
                          onClick={() => {
                            playEarcon("confirm");
                            setBiometricState("scanning");
                            window.setTimeout(() => setBiometricState("verified"), 1600);
                          }}
                        >
                          <span className={booth.language === "ur" ? "font-urdu-text text-sm leading-normal" : undefined}>
                            {booth.language === "ur" ? "تصدیق کریں اور فنگر پرنٹ لگائیں" : "Verify & Scan Fingerprint"}
                          </span>
                        </Button>
                      </div>
                    </div>

                    {/* Interactive Biometric Scan Ring Panel */}
                    <div className="flex flex-col items-center justify-center gap-3.5 rounded-[var(--radius-card)] border border-hairline bg-subtle/40 p-4 md:col-span-2">
                      <BiometricScanRing
                        state={biometricState}
                        size="lg"
                        isUrdu={booth.language === "ur"}
                        label={
                          biometricState === "scanning"
                            ? booth.language === "ur"
                              ? "فنگر پرنٹ اسکین جاری..."
                              : "Scanning Fingerprint..."
                            : biometricState === "verified"
                              ? booth.language === "ur"
                                ? "تصدیق مکمل!"
                                : "Identity Verified"
                              : biometricState === "error"
                                ? booth.language === "ur"
                                  ? "تصدیق ناکام"
                                  : "Scan Failed"
                                : booth.language === "ur"
                                  ? "فنگر پرنٹ سینسر تیار"
                                  : "Sensor Ready"
                        }
                        sublabel={
                          booth.language === "ur"
                            ? "لیپ ٹاپ فنگر پرنٹ (Windows Hello)"
                            : "Laptop Fingerprint (Windows Hello)"
                        }
                      />

                      <div className="flex flex-wrap justify-center gap-1.5">
                        {(["idle", "scanning", "verified", "error"] as const).map((st) => (
                          <Button
                            key={st}
                            size="sm"
                            variant={biometricState === st ? "primary" : "secondary"}
                            onClick={() => {
                              setBiometricState(st);
                              if (st === "verified") playEarcon("confirm");
                              if (st === "error") playEarcon("error");
                            }}
                          >
                            {st}
                          </Button>
                        ))}
                      </div>
                    </div>
                  </CardContent>
                </Card>

                {/* Live TTS Subtitle / Voice Transcript Strip */}
                <TtsCaptionStrip
                  text={ttsSnap.currentText}
                  isSpeaking={ttsSnap.isSpeaking}
                  priority={ttsSnap.currentPriority}
                  language={booth.language}
                  interimVoiceTranscript={sttSnap.interimTranscript}
                />

                {/* ADR-022 Reactive Tactile Keyboard Dock */}
                <TactileKeybar
                  dir={booth.dir}
                  actions={[
                    {
                      keyCode: "Escape",
                      keyLabel: "Esc",
                      label: booth.language === "ur" ? "صاف کریں / واپس" : "Clear / Back",
                      icon: <X />,
                      onTrigger: () => {
                        setBoothCnic("");
                        playEarcon("tick");
                      },
                    },
                    {
                      keyCode: "Enter",
                      keyLabel: "Enter",
                      label: booth.language === "ur" ? "آگے بڑھیں" : "Confirm",
                      icon: <CornerDownLeft />,
                      emphasis: "primary",
                      onTrigger: () => {
                        playEarcon("confirm");
                        setBiometricState("scanning");
                      },
                    },
                    {
                      keyCode: "r",
                      keyLabel: "R",
                      label: booth.language === "ur" ? "دوبارہ سنیں" : "Repeat Audio",
                      icon: <Volume2 />,
                      onTrigger: speakSampleBoothGuide,
                    },
                    {
                      keyCode: "m",
                      keyLabel: "M",
                      label: booth.language === "ur" ? "آواز سے کنٹرول" : "Voice Mic",
                      icon: <Mic />,
                      onTrigger: () => sttEngine.toggleListening(),
                    },
                    {
                      keyCode: "f1",
                      keyLabel: "F1",
                      label: booth.language === "ur" ? "مددگار اسسٹنٹ" : "Voice Help",
                      icon: <HelpCircle />,
                      onTrigger: () => setAssistantOpen(true),
                    },
                  ]}
                />

                {/* Audio, TTS & Earcons Live Test Controls */}
                <div className="flex flex-wrap items-center justify-between gap-3 rounded-[var(--radius-card)] border border-hairline bg-card px-4 py-3">
                  <div className="flex flex-wrap items-center gap-2">
                    <Button size="sm" variant="primary" leftIcon={<Volume2 />} onClick={speakSampleBoothGuide}>
                      Test Neural TTS ({booth.language.toUpperCase()} @ {booth.ttsRate}x)
                    </Button>
                    <Button size="sm" variant="danger-outline" onClick={speakSampleCriticalError}>
                      Test CRITICAL Preempt
                    </Button>
                    <Button size="sm" variant="outline" leftIcon={<Bot />} onClick={() => setAssistantOpen(true)}>
                      Open AI Voice Assistant (F1)
                    </Button>
                  </div>

                  <div className="flex flex-wrap items-center gap-1.5">
                    <span className="text-[11px] font-semibold text-ink-muted">Earcons:</span>
                    {(["mic-open", "mic-close", "confirm", "error", "tick"] as EarconKind[]).map((kind) => (
                      <Button key={kind} size="sm" variant="ghost" onClick={() => playEarcon(kind)}>
                        {kind}
                      </Button>
                    ))}
                  </div>
                </div>
              </div>
            </div>

            <VoiceAssistantSheet
              open={assistantOpen}
              onOpenChange={setAssistantOpen}
              language={booth.language}
              sttStatus={sttSnap.status}
              onToggleMic={() => sttEngine.toggleListening()}
              onSpeakReply={(reply, lang) => {
                ttsEngine.enqueue(reply, lang, { priority: "ACTION", interrupt: true });
              }}
            />
          </TabsContent>
        </SegmentedTabs>
      </main>

      {/* Generic Demo Drawer */}
      <Drawer
        open={drawerOpen}
        onOpenChange={setDrawerOpen}
        title="Slide-Over Detail Inspector"
        description="Inspect records, audit diffs, and CSV errors while preserving table scroll context."
        footer={
          <Button variant="primary" size="sm" onClick={() => setDrawerOpen(false)}>
            Done
          </Button>
        }
      >
        <div className="space-y-4 text-xs">
          <div className="rounded-[var(--radius-control)] border border-hairline bg-subtle/50 p-3.5">
            <div className="font-semibold text-ink">Spring Physics &amp; Accessibility</div>
            <p className="mt-1 leading-relaxed text-ink-secondary">
              Powered by Radix Dialog focus-trapping + Framer Motion spring physics. Pressing{" "}
              <Kbd>Esc</Kbd> returns focus cleanly to the triggering button or table row.
            </p>
          </div>
          <div className="space-y-2">
            <div className="flex justify-between border-b border-hairline py-2">
              <span className="text-ink-muted">Elevation</span>
              <span className="font-mono text-ink">--shadow-modal</span>
            </div>
            <div className="flex justify-between border-b border-hairline py-2">
              <span className="text-ink-muted">Border</span>
              <span className="font-mono text-ink">1px solid var(--border-hairline)</span>
            </div>
            <div className="flex justify-between py-2">
              <span className="text-ink-muted">RTL Support</span>
              <span className="font-mono text-ink">Auto flips side left ↔ right</span>
            </div>
          </div>
        </div>
      </Drawer>

      {/* Row-Click Citizen Inspector Drawer */}
      <Drawer
        open={selectedCitizen !== null}
        onOpenChange={(open) => {
          if (!open) setSelectedCitizen(null);
        }}
        title={selectedCitizen ? selectedCitizen.name : "Citizen Details"}
        description="Read-only civil registry record (US-003 immutability: zero delete buttons)"
        footer={
          <Button variant="secondary" size="sm" onClick={() => setSelectedCitizen(null)}>
            Close
          </Button>
        }
      >
        {selectedCitizen ? (
          <div className="space-y-4 text-xs">
            <div className="flex items-center justify-between rounded-[var(--radius-card)] border border-hairline bg-subtle/50 p-3.5">
              <div>
                <div className="text-[10px] font-semibold uppercase tracking-wider text-ink-muted">CNIC</div>
                <div className="mt-0.5 font-mono text-base font-bold text-ink tabular-nums">
                  {selectedCitizen.cnic}
                </div>
              </div>
              <CopyButton value={selectedCitizen.cnic} label="CNIC copied" />
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div className="rounded-[var(--radius-control)] border border-hairline p-3">
                <div className="text-[11px] text-ink-muted">Biometric Status</div>
                <div className="mt-1.5">
                  <Badge tone={selectedCitizen.biometric === "ENROLLED" ? "emerald" : "amber"} dot>
                    {selectedCitizen.biometric}
                  </Badge>
                </div>
              </div>
              <div className="rounded-[var(--radius-control)] border border-hairline p-3">
                <div className="text-[11px] text-ink-muted">Civil Status</div>
                <div className="mt-1.5">
                  <Badge tone={selectedCitizen.status === "ACTIVE" ? "brand" : "crimson"}>
                    {selectedCitizen.status}
                  </Badge>
                </div>
              </div>
            </div>

            <div className="space-y-2 rounded-[var(--radius-control)] border border-hairline p-3">
              <div className="flex justify-between">
                <span className="text-ink-muted">Constituency</span>
                <span className="font-mono font-semibold text-ink">{selectedCitizen.constituency}</span>
              </div>
              <div className="flex justify-between">
                <span className="text-ink-muted">Enrolled At</span>
                <span className="font-mono text-ink">{selectedCitizen.enrolledAt}</span>
              </div>
            </div>
          </div>
        ) : null}
      </Drawer>
    </div>
  );
}
