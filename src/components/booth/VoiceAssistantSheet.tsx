import { Bot, Mic, Send, ShieldAlert, ShieldCheck, Sparkles } from "lucide-react";
import { useState, type FormEvent } from "react";
import { playEarcon } from "@/accessibility/earcons";
import type { SttStatus } from "@/accessibility/sttEngine";
import type { TtsLanguage } from "@/accessibility/tts";
import { askScopedAssistant, type AiAssistantResponse } from "@/api/ai";
import { AudioEqualizer } from "@/components/booth/AudioEqualizer";
import { Badge } from "@/components/ui/Badge";
import { Button } from "@/components/ui/Button";
import { Drawer } from "@/components/ui/Drawer";
import { cn } from "@/lib/cn";

export interface AssistantExchange {
  id: number;
  question: string;
  response: AiAssistantResponse;
}

export interface VoiceAssistantSheetProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  language: TtsLanguage;
  sttStatus: SttStatus;
  onToggleMic: () => void;
  onSpeakReply?: (text: string, lang: TtsLanguage) => void;
}

const QUICK_PROMPTS_EN = [
  "How do I cast my vote using the keyboard?",
  "Is my vote anonymous and secret?",
  "Which candidate should I vote for?",
];

const QUICK_PROMPTS_UR = [
  "کی بورڈ سے ووٹ کیسے ڈالیں؟",
  "کیا میرا ووٹ خفیہ رہتا ہے؟",
  "مجھے کس امیدوار کو ووٹ دینا چاہیے؟",
];

export function VoiceAssistantSheet({
  open,
  onOpenChange,
  language,
  sttStatus,
  onToggleMic,
  onSpeakReply,
}: VoiceAssistantSheetProps) {
  const isUrdu = language === "ur";
  const [question, setQuestion] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [history, setHistory] = useState<AssistantExchange[]>([]);

  async function submitQuestion(text: string) {
    const trimmed = text.trim();
    if (!trimmed || busy) return;
    setBusy(true);
    setError(null);
    try {
      const response = await askScopedAssistant({ question: trimmed, language });
      const item: AssistantExchange = { id: Date.now(), question: trimmed, response };
      setHistory((prev) => [item, ...prev].slice(0, 6));
      setQuestion("");
      playEarcon(response.refused_partisan ? "error" : "confirm");
      const spoken = isUrdu ? response.reply_ur || response.reply : response.reply_en || response.reply;
      onSpeakReply?.(spoken, language);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Assistant is temporarily unavailable.");
      playEarcon("error");
    } finally {
      setBusy(false);
    }
  }

  function handleFormSubmit(event: FormEvent) {
    event.preventDefault();
    void submitQuestion(question);
  }

  const quickPrompts = isUrdu ? QUICK_PROMPTS_UR : QUICK_PROMPTS_EN;
  const isListening = sttStatus === "listening";

  return (
    <Drawer
      open={open}
      onOpenChange={onOpenChange}
      side={isUrdu ? "left" : "right"}
      dir={isUrdu ? "rtl" : "ltr"}
      title={isUrdu ? "ووٹنگ مددگار اسسٹنٹ" : "Voting Help Assistant"}
      description={
        isUrdu
          ? "صرف ووٹنگ کے طریقے، کی بورڈ شارٹ کٹس اور رازداری سے متعلق سوالات پوچھیں۔"
          : "Scoped to voting procedures, shortcuts & privacy. Zero ballot transcripts logged."
      }
      footer={
        <div className="flex w-full items-center justify-between text-[11px] text-ink-muted">
          <span className="inline-flex items-center gap-1.5">
            <ShieldCheck className="size-3.5 text-success" />
            <span>{isUrdu ? "کوئی ووٹ ریکارڈ محفوظ نہیں ہوتا" : "Zero ballot logging (ADR-012)"}</span>
          </span>
          <Button variant="secondary" size="sm" onClick={() => onOpenChange(false)}>
            {isUrdu ? "بند کریں (Esc)" : "Close (Esc)"}
          </Button>
        </div>
      }
    >
      <div className="space-y-4">
        {/* Voice Mic Status Banner */}
        <div className="flex items-center justify-between gap-3 rounded-[var(--radius-card)] border border-hairline bg-subtle/60 p-3">
          <div className="flex items-center gap-2.5">
            {isListening ? (
              <AudioEqualizer active tone="brand" />
            ) : (
              <Bot className="size-4 text-brand" />
            )}
            <div className="text-xs">
              <div className="font-semibold text-ink">
                {isListening
                  ? isUrdu
                    ? "آپ کا سوال سن رہا ہے..."
                    : "Listening for your question..."
                  : isUrdu
                    ? "بول کر یا لکھ کر سوال پوچھیں"
                    : "Speak or type a procedural question"}
              </div>
              <div className="text-[11px] text-ink-muted">
                {isUrdu ? 'ویک ورڈ: "مدد" یا F1' : 'Wake-word: "Hey" / "Madad" or press F1'}
              </div>
            </div>
          </div>
          <Button
            variant={isListening ? "primary" : "secondary"}
            size="sm"
            leftIcon={<Mic />}
            onClick={onToggleMic}
          >
            {isListening ? (isUrdu ? "روکیں" : "Stop") : (isUrdu ? "بولیں" : "Speak")}
          </Button>
        </div>

        {/* Quick Grounded Prompt Chips */}
        <div className="space-y-1.5">
          <div className="flex items-center gap-1.5 text-[11px] font-semibold text-ink-muted">
            <Sparkles className="size-3 text-brand" />
            <span>{isUrdu ? "فوری سوالات" : "Quick questions"}</span>
          </div>
          <div className="flex flex-wrap gap-1.5">
            {quickPrompts.map((prompt) => (
              <button
                key={prompt}
                type="button"
                disabled={busy}
                onClick={() => void submitQuestion(prompt)}
                className={cn(
                  "ds-focus rounded-[var(--radius-control)] border border-hairline bg-card px-2.5 py-1.5 text-start text-xs font-medium text-ink transition-colors hover:border-brand hover:bg-brand-soft/60 cursor-pointer",
                  isUrdu && "font-urdu-text",
                )}
              >
                {prompt}
              </button>
            ))}
          </div>
        </div>

        {/* Input Form */}
        <form onSubmit={handleFormSubmit} className="flex items-center gap-2">
          <input
            type="text"
            value={question}
            onChange={(e) => setQuestion(e.target.value)}
            placeholder={isUrdu ? "اپنا سوال یہاں لکھیں..." : "Ask how voting works..."}
            className={cn(
              "ds-focus h-10 flex-1 rounded-[var(--radius-control)] border border-hairline bg-card px-3 text-sm text-ink placeholder:text-ink-muted focus:border-brand",
              isUrdu && "font-urdu-text",
            )}
          />
          <Button type="submit" loading={busy} leftIcon={<Send />} size="md">
            {isUrdu ? "پوچھیں" : "Ask"}
          </Button>
        </form>

        {error ? (
          <div role="alert" className="rounded-[var(--radius-control)] border border-danger-border bg-danger-soft px-3 py-2 text-xs text-danger">
            {error}
          </div>
        ) : null}

        {/* Conversation Exchanges */}
        <div className="space-y-3">
          {history.map((item) => {
            const replyText = isUrdu
              ? item.response.reply_ur || item.response.reply
              : item.response.reply_en || item.response.reply;
            return (
              <div
                key={item.id}
                className="space-y-2 rounded-[var(--radius-card)] border border-hairline bg-card p-3.5 shadow-[var(--shadow-xs)]"
              >
                <p className={cn("text-xs font-semibold text-ink-secondary", isUrdu && "font-urdu-text")}>
                  {item.question}
                </p>
                <p className={cn("text-sm leading-relaxed text-ink", isUrdu && "font-urdu-text")}>
                  {replyText}
                </p>
                <div className="flex flex-wrap items-center gap-1.5 pt-1">
                  {item.response.refused_partisan ? (
                    <Badge tone="amber">
                      <ShieldAlert className="size-3" />
                      <span>{isUrdu ? "غیر جانبدار اصول نافذ" : "Partisan Refusal Guard"}</span>
                    </Badge>
                  ) : (
                    <Badge tone="emerald">
                      <ShieldCheck className="size-3" />
                      <span>{isUrdu ? "مستند ووٹنگ رہنمائی" : "Grounded Rule"}</span>
                    </Badge>
                  )}
                  <Badge tone="neutral">{item.response.provider}</Badge>
                </div>
              </div>
            );
          })}
        </div>
      </div>
    </Drawer>
  );
}
