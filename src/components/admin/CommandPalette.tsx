import * as DialogPrimitive from "@radix-ui/react-dialog";
import { Command } from "cmdk";
import {
  Award,
  BarChart3,
  Building2,
  FileSpreadsheet,
  Fingerprint,
  Landmark,
  LayoutDashboard,
  Moon,
  Palette,
  ScrollText,
  Search,
  ShieldCheck,
  Sun,
  Upload,
  Users,
  Vote,
} from "lucide-react";
import { useEffect } from "react";
import { useNavigate } from "react-router-dom";
import { Kbd } from "@/components/ui/Kbd";
import { useAdminTheme } from "@/context/ThemeContext";

export interface CommandPaletteProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
}

export function CommandPalette({ open, onOpenChange }: CommandPaletteProps) {
  const navigate = useNavigate();
  const { resolvedTheme, toggleTheme } = useAdminTheme();

  useEffect(() => {
    function onKeyDown(event: KeyboardEvent) {
      if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === "k") {
        event.preventDefault();
        onOpenChange(!open);
      }
    }
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [open, onOpenChange]);

  function run(action: () => void) {
    onOpenChange(false);
    action();
  }

  return (
    <DialogPrimitive.Root open={open} onOpenChange={onOpenChange}>
      <DialogPrimitive.Portal>
        <DialogPrimitive.Overlay className="fixed inset-0 z-50 bg-[var(--surface-overlay)] backdrop-blur-[2px]" />
        <DialogPrimitive.Content
          aria-label="Admin Command Palette"
          className="ds-root fixed left-1/2 top-[18%] z-50 w-[calc(100%-2rem)] max-w-xl -translate-x-1/2 overflow-hidden rounded-[var(--radius-modal)] border border-hairline bg-card text-ink shadow-[var(--shadow-modal)] focus:outline-none"
        >
          <DialogPrimitive.Title className="sr-only">Command Palette</DialogPrimitive.Title>
          <Command label="Command Menu" className="flex flex-col">
            <div className="flex items-center gap-2.5 border-b border-hairline px-4 py-3">
              <Search className="size-4 shrink-0 text-ink-muted" />
              <Command.Input
                autoFocus
                placeholder="Jump to elections, citizens, audit log, or quick actions..."
                className="w-full bg-transparent text-sm text-ink placeholder:text-ink-muted focus:outline-none"
              />
              <Kbd>Esc</Kbd>
            </div>

            <Command.List className="max-h-80 overflow-y-auto p-2">
              <Command.Empty className="py-8 text-center text-xs text-ink-muted">
                No matching admin commands found.
              </Command.Empty>

              <Command.Group
                heading="Navigation"
                className="[&_[cmdk-group-heading]]:px-2.5 [&_[cmdk-group-heading]]:py-1.5 [&_[cmdk-group-heading]]:text-[10px] [&_[cmdk-group-heading]]:font-bold [&_[cmdk-group-heading]]:uppercase [&_[cmdk-group-heading]]:tracking-wider [&_[cmdk-group-heading]]:text-ink-muted"
              >
                <CommandItem icon={<LayoutDashboard />} onSelect={() => run(() => navigate("/admin"))}>
                  Operations Dashboard
                </CommandItem>
                <CommandItem icon={<FileSpreadsheet />} onSelect={() => run(() => navigate("/admin/elections"))}>
                  Elections &amp; NA/PA Reconciliation
                </CommandItem>
                <CommandItem icon={<Landmark />} onSelect={() => run(() => navigate("/admin/constituencies"))}>
                  Constituencies &amp; Block Mappings
                </CommandItem>
                <CommandItem icon={<Award />} onSelect={() => run(() => navigate("/admin/candidates"))}>
                  Parties, Symbols &amp; Candidates
                </CommandItem>
                <CommandItem icon={<Building2 />} onSelect={() => run(() => navigate("/admin/polling"))}>
                  Polling Stations &amp; Serial Ranges
                </CommandItem>
                <CommandItem icon={<Upload />} onSelect={() => run(() => navigate("/admin/imports"))}>
                  CSV Data Imports &amp; Row Errors
                </CommandItem>
                <CommandItem icon={<BarChart3 />} onSelect={() => run(() => navigate("/admin/results"))}>
                  Live Turnout &amp; Election Results
                </CommandItem>
                <CommandItem icon={<Fingerprint />} onSelect={() => run(() => navigate("/admin/voters"))}>
                  NADRA Citizens &amp; Biometric Enrollment
                </CommandItem>
                <CommandItem icon={<Users />} onSelect={() => run(() => navigate("/admin/accounts"))}>
                  Admin Accounts (4-Tier RBAC)
                </CommandItem>
                <CommandItem icon={<ScrollText />} onSelect={() => run(() => navigate("/admin/audit"))}>
                  Immutable Audit Trail
                </CommandItem>
                <CommandItem icon={<ShieldCheck />} onSelect={() => run(() => navigate("/admin/security"))}>
                  My PIN &amp; Active Sessions
                </CommandItem>
                <CommandItem icon={<Palette />} onSelect={() => run(() => navigate("/admin/design-system"))}>
                  Design System Showcase
                </CommandItem>
              </Command.Group>

              <Command.Separator className="my-1.5 h-px bg-hairline" />

              <Command.Group
                heading="Quick Actions"
                className="[&_[cmdk-group-heading]]:px-2.5 [&_[cmdk-group-heading]]:py-1.5 [&_[cmdk-group-heading]]:text-[10px] [&_[cmdk-group-heading]]:font-bold [&_[cmdk-group-heading]]:uppercase [&_[cmdk-group-heading]]:tracking-wider [&_[cmdk-group-heading]]:text-ink-muted"
              >
                <CommandItem
                  icon={resolvedTheme === "dark" ? <Sun /> : <Moon />}
                  onSelect={() => run(toggleTheme)}
                >
                  Switch Admin Theme to {resolvedTheme === "dark" ? "Light Porcelain" : "Dark Obsidian-Pine"}
                </CommandItem>
                <CommandItem icon={<Vote />} onSelect={() => run(() => navigate("/"))}>
                  Open Accessible Voter Booth (/)
                </CommandItem>
              </Command.Group>
            </Command.List>
          </Command>
        </DialogPrimitive.Content>
      </DialogPrimitive.Portal>
    </DialogPrimitive.Root>
  );
}

function CommandItem({
  icon,
  children,
  onSelect,
}: {
  icon: React.ReactNode;
  children: React.ReactNode;
  onSelect: () => void;
}) {
  return (
    <Command.Item
      onSelect={onSelect}
      className="flex cursor-pointer items-center gap-2.5 rounded-[var(--radius-control)] px-2.5 py-2 text-xs font-medium text-ink transition-colors data-[selected=true]:bg-brand-soft data-[selected=true]:text-brand [&_svg]:size-4 [&_svg]:text-ink-muted data-[selected=true]:[&_svg]:text-brand"
    >
      {icon}
      <span>{children}</span>
    </Command.Item>
  );
}
