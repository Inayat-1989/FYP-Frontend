import { KeyRound, Lock, Moon, ShieldCheck, Sun, User } from "lucide-react";
import { AnimatePresence, motion } from "motion/react";
import { useEffect, useState, type FormEvent } from "react";
import { Navigate, useLocation, useNavigate } from "react-router-dom";
import { loginPassword, resendOtp, verifyOtp, verifyPin } from "@/api/accounts";
import { ErrorBanner } from "@/components/StatusBadge";
import { Button } from "@/components/ui/Button";
import { Input } from "@/components/ui/Input";
import { SegmentedCodeInput } from "@/components/ui/SegmentedCodeInput";
import { useAdminAuth } from "@/context/AdminAuthContext";
import { useAdminTheme } from "@/context/ThemeContext";
import { stepSlideVariants } from "@/styles/motion";

type AuthStep = 1 | 2 | 3;

export function AdminLoginPage() {
  const { isAuthenticated, completeLogin } = useAdminAuth();
  const { resolvedTheme, toggleTheme } = useAdminTheme();
  const navigate = useNavigate();
  const location = useLocation();
  const redirectTarget = (location.state as { from?: string } | null)?.from || "/admin";

  const [step, setStep] = useState<AuthStep>(1);
  const [direction, setDirection] = useState(1);
  const [identifier, setIdentifier] = useState("");
  const [password, setPassword] = useState("");
  const [challengeToken, setChallengeToken] = useState("");
  const [maskedEmail, setMaskedEmail] = useState("");
  const [otpCode, setOtpCode] = useState("");
  const [pin, setPin] = useState("");
  const [resendCooldown, setResendCooldown] = useState(0);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<unknown>(null);

  useEffect(() => {
    const root = document.documentElement;
    if (resolvedTheme === "dark") {
      root.setAttribute("data-theme", "dark");
    } else {
      root.removeAttribute("data-theme");
    }
    return () => root.removeAttribute("data-theme");
  }, [resolvedTheme]);

  useEffect(() => {
    if (resendCooldown <= 0) return;
    const timer = window.setInterval(() => {
      setResendCooldown((prev) => (prev > 0 ? prev - 1 : 0));
    }, 1000);
    return () => window.clearInterval(timer);
  }, [resendCooldown]);

  if (isAuthenticated) {
    return <Navigate to={redirectTarget} replace />;
  }

  async function handleStep1Submit(event: FormEvent) {
    event.preventDefault();
    setError(null);
    setBusy(true);
    try {
      const res = await loginPassword({ identifier: identifier.trim(), password });
      setChallengeToken(res.challenge_token);
      setMaskedEmail(res.masked_otp_email);
      setOtpCode("");
      setResendCooldown(30);
      setDirection(1);
      setStep(2);
    } catch (err) {
      setError(err);
    } finally {
      setBusy(false);
    }
  }

  async function handleResendOtp() {
    setError(null);
    setBusy(true);
    try {
      const res = await resendOtp({ challenge_token: challengeToken });
      setMaskedEmail(res.masked_otp_email);
      setResendCooldown(30);
    } catch (err) {
      setError(err);
    } finally {
      setBusy(false);
    }
  }

  async function handleStep2Submit(event: FormEvent) {
    event.preventDefault();
    setError(null);
    setBusy(true);
    try {
      const res = await verifyOtp({
        challenge_token: challengeToken,
        otp_code: otpCode.trim(),
      });
      setChallengeToken(res.challenge_token);
      setPin("");
      setDirection(1);
      setStep(3);
    } catch (err) {
      setError(err);
    } finally {
      setBusy(false);
    }
  }

  async function handleStep3Submit(event: FormEvent) {
    event.preventDefault();
    setError(null);
    setBusy(true);
    try {
      const res = await verifyPin({
        challenge_token: challengeToken,
        pin: pin.trim(),
      });
      await completeLogin(res);
      navigate(redirectTarget, { replace: true });
    } catch (err) {
      setError(err);
    } finally {
      setBusy(false);
    }
  }

  function resetToStep1() {
    setDirection(-1);
    setStep(1);
    setChallengeToken("");
    setOtpCode("");
    setPin("");
    setError(null);
  }

  return (
    <div className="ds-root flex min-h-screen flex-col bg-canvas text-ink">
      <header className="flex items-center justify-between border-b border-hairline bg-card px-6 py-3">
        <div className="flex items-center gap-2.5">
          <span className="flex size-7 items-center justify-center rounded-[var(--radius-control)] bg-brand text-brand-fg">
            <ShieldCheck className="size-4" />
          </span>
          <span className="text-sm font-semibold tracking-[-0.01em] text-ink">
            E-Voting Admin Panel
          </span>
        </div>

        <Button
          variant="secondary"
          size="icon-sm"
          onClick={toggleTheme}
          aria-label="Toggle theme"
        >
          {resolvedTheme === "dark" ? <Sun /> : <Moon />}
        </Button>
      </header>

      <main className="flex flex-1 items-center justify-center px-4 py-10">
        <section
          aria-label="Admin Sign In"
          className="w-full max-w-[400px] rounded-[var(--radius-card)] border border-hairline bg-card p-6 shadow-[var(--shadow-card)]"
        >
          <div className="mb-5">
            <h1 className="text-xl font-semibold tracking-[-0.015em] text-ink">
              {step === 1 ? "Sign In" : step === 2 ? "Verification Code" : "Security PIN"}
            </h1>
            {step === 2 && maskedEmail ? (
              <p className="mt-1 text-xs text-ink-secondary">Sent to {maskedEmail}</p>
            ) : null}
          </div>

          <div className="space-y-4">
            <ErrorBanner error={error} />

            <AnimatePresence mode="wait" custom={direction}>
              {step === 1 ? (
                <motion.form
                  key="step-1"
                  custom={direction}
                  variants={stepSlideVariants}
                  initial="enter"
                  animate="center"
                  exit="exit"
                  onSubmit={handleStep1Submit}
                  className="space-y-4"
                >
                  <Input
                    id="admin-identifier"
                    label="Username or Email"
                    autoComplete="username"
                    autoFocus
                    maxLength={120}
                    placeholder="admin@example.com"
                    leadingIcon={<User />}
                    value={identifier}
                    onChange={(e) => setIdentifier(e.target.value.slice(0, 120))}
                    required
                  />

                  <Input
                    id="admin-password"
                    label="Password"
                    type="password"
                    autoComplete="current-password"
                    maxLength={128}
                    placeholder="••••••••"
                    leadingIcon={<Lock />}
                    value={password}
                    onChange={(e) => setPassword(e.target.value.slice(0, 128))}
                    required
                  />

                  <Button
                    type="submit"
                    variant="primary"
                    size="lg"
                    className="w-full"
                    loading={busy}
                    loadingText="Signing in..."
                  >
                    Sign In
                  </Button>
                </motion.form>
              ) : null}

              {step === 2 ? (
                <motion.form
                  key="step-2"
                  custom={direction}
                  variants={stepSlideVariants}
                  initial="enter"
                  animate="center"
                  exit="exit"
                  onSubmit={handleStep2Submit}
                  className="space-y-4"
                >
                  <SegmentedCodeInput
                    id="admin-otp"
                    preset="otp"
                    label="Email Code"
                    value={otpCode}
                    onChange={setOtpCode}
                    autoFocus
                    disabled={busy}
                  />

                  <Button
                    type="submit"
                    variant="primary"
                    size="lg"
                    className="w-full"
                    loading={busy}
                    loadingText="Verifying..."
                    disabled={otpCode.length !== 6}
                  >
                    Verify
                  </Button>

                  <div className="flex items-center justify-between gap-2 pt-1">
                    <Button
                      variant="secondary"
                      size="sm"
                      disabled={busy || resendCooldown > 0}
                      onClick={() => void handleResendOtp()}
                    >
                      {resendCooldown > 0 ? `Resend (${resendCooldown}s)` : "Resend"}
                    </Button>
                    <a
                      href="http://localhost:8025"
                      target="_blank"
                      rel="noreferrer"
                      className="text-xs font-medium text-brand hover:underline"
                    >
                      Mailpit
                    </a>
                    <Button variant="ghost" size="sm" disabled={busy} onClick={resetToStep1}>
                      Back
                    </Button>
                  </div>
                </motion.form>
              ) : null}

              {step === 3 ? (
                <motion.form
                  key="step-3"
                  custom={direction}
                  variants={stepSlideVariants}
                  initial="enter"
                  animate="center"
                  exit="exit"
                  onSubmit={handleStep3Submit}
                  className="space-y-4"
                >
                  <Input
                    id="admin-pin"
                    label="PIN"
                    type="password"
                    inputMode="numeric"
                    autoFocus
                    minLength={4}
                    maxLength={8}
                    placeholder="••••"
                    leadingIcon={<KeyRound />}
                    value={pin}
                    onChange={(e) => setPin(e.target.value.replace(/\D/g, "").slice(0, 8))}
                    required
                  />

                  <Button
                    type="submit"
                    variant="primary"
                    size="lg"
                    className="w-full"
                    loading={busy}
                    loadingText="Verifying..."
                    disabled={pin.length < 4}
                  >
                    Verify
                  </Button>

                  <Button variant="ghost" size="sm" className="w-full" disabled={busy} onClick={resetToStep1}>
                    Back
                  </Button>
                </motion.form>
              ) : null}
            </AnimatePresence>
          </div>
        </section>
      </main>
    </div>
  );
}
