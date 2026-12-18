import { MotionConfig } from "motion/react";
import { useEffect } from "react";
import { BrowserRouter, Link, Navigate, Route, Routes, useLocation } from "react-router-dom";
import { ErrorBoundary } from "./components/ErrorBoundary";
import { ProtectedAdminRoute } from "./components/ProtectedAdminRoute";
import { Toaster } from "./components/ui/Toaster";
import { TooltipProvider } from "./components/ui/Tooltip";
import { AdminAuthProvider } from "./context/AdminAuthContext";
import { BoothAccessibilityProvider } from "./context/BoothAccessibilityContext";
import { ThemeProvider } from "./context/ThemeContext";
import { AdminAccountsPage } from "./pages/admin/AdminAccountsPage";
import { AdminApprovalsPage } from "./pages/admin/AdminApprovalsPage";
import { AdminAuditPage } from "./pages/admin/AdminAuditPage";
import { AdminCandidatesPage } from "./pages/admin/AdminCandidatesPage";
import { AdminDashboardPage } from "./pages/admin/AdminDashboardPage";
import { AdminElectionsPage } from "./pages/admin/AdminElectionsPage";
import { AdminElectoralSetupPage } from "./pages/admin/AdminElectoralSetupPage";
import { AdminImportsPage } from "./pages/admin/AdminImportsPage";
import { AdminLoginPage } from "./pages/admin/AdminLoginPage";
import { AdminPollingPage } from "./pages/admin/AdminPollingPage";
import { AdminResultsPage } from "./pages/admin/AdminResultsPage";
import { AdminSecurityPage } from "./pages/admin/AdminSecurityPage";
import { AdminShell } from "./pages/admin/AdminShell";
import { AdminVotersPage } from "./pages/admin/AdminVotersPage";
import { DesignSystemPreviewPage } from "./pages/admin/DesignSystemPreviewPage";
import { GuidedPreVotingPage } from "./pages/voting/GuidedPreVotingPage";

function NotFoundPage() {
  const location = useLocation();
  return (
    <main
      className="ds-root flex min-h-screen items-center justify-center bg-canvas px-4 py-10 text-ink"
      role="alert"
      aria-label="Page not found"
    >
      <section className="w-full max-w-md rounded-[var(--radius-card)] border border-hairline bg-card p-6 text-center shadow-[var(--shadow-card)]">
        <p className="text-xs font-medium text-brand">404</p>
        <h1 className="mt-1 text-lg font-semibold text-ink">Page Not Found</h1>
        <p className="font-urdu-text mt-1 text-base text-ink-secondary">یہ صفحہ موجود نہیں ہے</p>
        <p className="mt-3 rounded-[var(--radius-control)] border border-hairline bg-subtle px-3 py-1.5 text-xs text-ink-muted tabular-nums">
          {location.pathname}
        </p>
        <Link
          to="/"
          className="mt-5 inline-flex h-10 w-full items-center justify-center rounded-[var(--radius-control)] bg-brand px-4 text-sm font-medium text-brand-fg hover:bg-brand-hover no-underline hover:no-underline"
        >
          Return to Voting Booth
        </Link>
      </section>
    </main>
  );
}

function RouteTitleSync() {
  const location = useLocation();
  useEffect(() => {
    if (location.pathname.startsWith("/admin")) {
      document.title = "E-Voting Admin Panel";
      document.documentElement.lang = "en";
      document.documentElement.dir = "ltr";
    } else {
      document.title = "National E-Voting System";
    }
  }, [location.pathname]);
  return null;
}

export function App() {
  return (
    <ErrorBoundary>
      <MotionConfig reducedMotion="user">
        <ThemeProvider>
          <BoothAccessibilityProvider>
            <TooltipProvider>
              <BrowserRouter>
                <RouteTitleSync />
                <AdminAuthProvider>
                  <Routes>
                    <Route path="/" element={<GuidedPreVotingPage />} />
                    <Route path="/vote" element={<Navigate to="/" replace />} />
                    <Route path="/admin/login" element={<AdminLoginPage />} />
                    <Route
                      path="/admin/design-system"
                      element={
                        <ProtectedAdminRoute>
                          <DesignSystemPreviewPage />
                        </ProtectedAdminRoute>
                      }
                    />
                    <Route
                      path="/admin"
                      element={
                        <ProtectedAdminRoute>
                          <AdminShell />
                        </ProtectedAdminRoute>
                      }
                    >
                      <Route index element={<AdminDashboardPage />} />
                      <Route path="elections" element={<AdminElectionsPage />} />
                      <Route path="constituencies" element={<AdminElectoralSetupPage />} />
                      <Route path="candidates" element={<AdminCandidatesPage />} />
                      <Route path="polling" element={<AdminPollingPage />} />
                      <Route path="imports" element={<AdminImportsPage />} />
                      <Route path="results" element={<AdminResultsPage />} />
                      <Route path="voters" element={<AdminVotersPage />} />
                      <Route path="approvals" element={<AdminApprovalsPage />} />
                      <Route
                        path="accounts"
                        element={
                          <ProtectedAdminRoute allowedRoles={["CREATOR_SUPERUSER", "SUPER_ADMIN"]}>
                            <AdminAccountsPage />
                          </ProtectedAdminRoute>
                        }
                      />
                      <Route
                        path="audit"
                        element={
                          <ProtectedAdminRoute allowedRoles={["CREATOR_SUPERUSER", "SUPER_ADMIN"]}>
                            <AdminAuditPage />
                          </ProtectedAdminRoute>
                        }
                      />
                      <Route path="security" element={<AdminSecurityPage />} />
                    </Route>
                    <Route path="*" element={<NotFoundPage />} />
                  </Routes>
                </AdminAuthProvider>
              </BrowserRouter>
              <Toaster />
            </TooltipProvider>
          </BoothAccessibilityProvider>
        </ThemeProvider>
      </MotionConfig>
    </ErrorBoundary>
  );
}
