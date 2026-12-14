import { Toaster as SonnerToaster } from "sonner";

export function Toaster() {
  return (
    <SonnerToaster
      position="bottom-right"
      closeButton
      toastOptions={{
        style: {
          background: "var(--surface-card)",
          color: "var(--ink-primary)",
          border: "1px solid var(--border-hairline)",
          borderRadius: "var(--radius-card)",
          boxShadow: "var(--shadow-popover)",
          fontFamily: "var(--font-sans)",
          fontSize: "0.825rem",
        },
      }}
    />
  );
}
