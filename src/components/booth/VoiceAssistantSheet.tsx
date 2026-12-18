import { Bot, Loader2, Mic, Send, ShieldAlert, Sparkles, Volume2 } from "lucide-react";
import { forwardRef, useCallback, useEffect, useImperativeHandle, useRef, useState, type FormEvent } from "react";
import { playEarcon } from "@/accessibility/earcons";
import type { SttStatus } from "@/accessibility/sttEngine";
import type { TtsLanguage } from "@/accessibility/tts";
import { routeVoiceUtterance, type AiConversationTurn, type AiScreenName } from "@/api/ai";
import { AudioEqualizer } from "@/components/booth/AudioEqualizer";
import { Badge } from "@/components/ui/Badge";
import { Button } from "@/components/ui/Button";
import { Drawer } from "@/components/ui/Drawer";
import { resolveBilingualError } from "@/lib/bilingualErrors";
import { cn } from "@/lib/cn";

export interface ChatMessage {
  id: string;
  role: "user" | "assistant";
  text: string;
  refusedPartisan?: boolean;
}

export interface VoiceAssistantSheetHandle {
  submitVoiceQuestion: (spokenText: string) => Promise<void>;
  recordBackgroundExchange: (userText: string, replyText: string, refusedPartisan?: boolean) => void;
}

export interface VoiceAssistantSheetProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  language: TtsLanguage;
  screen?: AiScreenName;
  screenState?: Record<string, unknown>;
  sttStatus: SttStatus;
  onToggleMic: () => void;
  onSpeakReply: (text: string, lang: TtsLanguage) => void;
  onTryGlobalCommand?: (text: string) => boolean;
  onExecuteAction?: (action: string, payload: Record<string, unknown>, spokenReply: string) => void;
}

const QUICK_PROMPTS_EN = [
  "What should I do on this screen?",
  "How do I cast my NA and PA votes?",
  "Is my vote completely anonymous?",
  "What keyboard shortcuts can I use?",
];

const QUICK_PROMPTS_UR = [
  "اس اسکرین پر مجھے کیا کرنا ہے؟",
  "قومی اور صوبائی اسمبلی کا ووٹ کیسے ڈالیں؟",
  "کیا میرا ووٹ مکمل خفیہ رہتا ہے؟",
  "کون سے کی بورڈ شارٹ کٹس ہیں؟",
];

export const VoiceAssistantSheet = forwardRef<VoiceAssistantSheetHandle, VoiceAssistantSheetProps>(
  function VoiceAssistantSheet(
    {
      open,
      onOpenChange,
      language,
      screen = "PRE_VOTING_LOGIN",
      screenState,
      sttStatus,
      onToggleMic,
      onSpeakReply,
      onTryGlobalCommand,
      onExecuteAction,
    },
    ref,
  ) {
    const isUrdu = language === "ur";
    const [question, setQuestion] = useState("");
    const [busy, setBusy] = useState(false);
    const [error, setError] = useState<string | null>(null);
    const [messages, setMessages] = useState<ChatMessage[]>([]);

    const messagesEndRef = useRef<HTMLDivElement | null>(null);
    const inputRef = useRef<HTMLInputElement | null>(null);
    const prevOpenRef = useRef(false);
    const messagesRef = useRef<ChatMessage[]>(messages);
    messagesRef.current = messages;

    // Auto-scroll to newest message at the bottom whenever messages or busy state updates
    useEffect(() => {
      if (open) {
        messagesEndRef.current?.scrollIntoView({ behavior: "smooth", block: "end" });
      }
    }, [messages, busy, open]);

    // Speak welcome prompt when drawer transitions from closed -> open and focus chat input
    useEffect(() => {
      if (open && !prevOpenRef.current) {
        const welcome = isUrdu
          ? "ووٹنگ مددگار کھل گیا ہے۔ اپنا سوال بولیں یا لکھیں۔ بند کرنے کے لیے اسکیپ دبائیں۔"
          : "Voting Help Assistant is open. Speak or type your question. Press Escape to close.";
        onSpeakReply(welcome, language);
        window.setTimeout(() => inputRef.current?.focus(), 60);
      }
      prevOpenRef.current = open;
    }, [isUrdu, language, onSpeakReply, open]);

    const submitQuestion = useCallback(
      async (rawText: string) => {
        const trimmed = rawText.trim();
        if (!trimmed || busy) return;

        // Universal Command Executor: execute global booth commands immediately (<1ms)
        // WITHOUT closing the chat (except close chat / logout) and WITHOUT polluting chat history!
        if (onTryGlobalCommand?.(trimmed)) {
          setQuestion("");
          window.setTimeout(() => inputRef.current?.focus(), 30);
          return;
        }

        const userMsg: ChatMessage = {
          id: `u-${Date.now()}`,
          role: "user",
          text: trimmed,
        };

        const priorTurns: AiConversationTurn[] = messagesRef.current.slice(-8).map((m) => ({
          role: m.role,
          text: m.text,
        }));

        setQuestion("");
        setBusy(true);
        setError(null);

        try {
          const response = await routeVoiceUtterance({
            utterance: trimmed,
            language,
            screen,
            source: "chat_drawer",
            screen_state: screenState ?? {},
            history: priorTurns,
          });
          const spoken = isUrdu
            ? response.reply_ur || response.reply
            : response.reply_en || response.reply;

          if (response.mode === "ACTION" && response.action && response.action !== "OPEN_CHATBOT" && onExecuteAction) {
            // AI-resolved command (e.g. "screen is too bright", "take off that last digit"):
            // Execute cleanly without adding command clutter to the Q&A chat history.
            playEarcon("confirm");
            onExecuteAction(response.action, response.payload ?? {}, spoken);
          } else {
            // Genuine AI Q&A answer -> append user question + AI reply to chat history and speak aloud.
            const assistantMsg: ChatMessage = {
              id: `a-${Date.now()}`,
              role: "assistant",
              text: spoken,
              refusedPartisan: response.refused_partisan,
            };
            setMessages((prev) => [...prev, userMsg, assistantMsg]);
            playEarcon(response.refused_partisan ? "error" : "confirm");
            onSpeakReply(spoken, language);
          }
        } catch (err) {
          const fallbackErr = resolveBilingualError(err, language);
          setError(fallbackErr);
          playEarcon("error");
          onSpeakReply(fallbackErr, language);
        } finally {
          setBusy(false);
          window.setTimeout(() => inputRef.current?.focus(), 30);
        }
      },
      [busy, isUrdu, language, onExecuteAction, onSpeakReply, onTryGlobalCommand, screen, screenState],
    );

    const recordBackgroundExchange = useCallback(
      (userText: string, replyText: string, refusedPartisan = false) => {
        const now = Date.now();
        setMessages((prev) => [
          ...prev,
          { id: `bg-u-${now}`, role: "user", text: userText },
          { id: `bg-a-${now + 1}`, role: "assistant", text: replyText, refusedPartisan },
        ]);
      },
      [],
    );

    useImperativeHandle(
      ref,
      () => ({
        submitVoiceQuestion: submitQuestion,
        recordBackgroundExchange,
      }),
      [recordBackgroundExchange, submitQuestion],
    );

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
            ? "ووٹنگ کے طریقہ کار، بٹنوں اور رازداری سے متعلق کوئی بھی سوال پوچھیں۔"
            : "Ask anything about voting steps, accessibility controls, or ballot privacy."
        }
        footer={
          <div className="flex w-full flex-col gap-2">
            <form onSubmit={handleFormSubmit} className="flex w-full items-center gap-2">
              <Button
                type="button"
                variant={isListening ? "primary" : "secondary"}
                size="icon"
                onClick={onToggleMic}
                aria-label={isListening ? (isUrdu ? "مائیک بند کریں" : "Stop microphone") : isUrdu ? "بولیں" : "Speak"}
              >
                <Mic />
              </Button>
              <input
                ref={inputRef}
                type="text"
                value={question}
                onChange={(e) => setQuestion(e.target.value)}
                placeholder={
                  isListening
                    ? isUrdu
                      ? "بولیں، میں سن رہا ہوں..."
                      : "Listening... speak or type"
                    : isUrdu
                      ? "اپنا سوال یہاں لکھیں..."
                      : "Ask a question about voting..."
                }
                className={cn(
                  "ds-focus h-9 min-w-0 flex-1 rounded-[var(--radius-control)] border border-border-strong bg-card px-3 text-sm text-ink placeholder:text-ink-muted focus:border-brand",
                  isUrdu && "font-urdu-text text-base",
                )}
              />
              <Button type="submit" loading={busy} leftIcon={<Send />} size="md" className="shrink-0">
                {isUrdu ? "بھیجیں" : "Send"}
              </Button>
            </form>
            <div className="flex items-center justify-between text-[11px] text-ink-muted">
              <span className="inline-flex items-center gap-1.5">
                {isListening ? <AudioEqualizer active tone="brand" /> : <Bot className="size-3.5 text-brand" />}
                <span className={cn(isUrdu && "font-urdu-text text-xs")}>
                  {isListening
                    ? isUrdu
                      ? "مائیک فعال ہے"
                      : "Voice input active"
                    : isUrdu
                      ? "ہر جواب خودکار سنایا جائے گا"
                      : "Replies are spoken aloud automatically"}
                </span>
              </span>
              <button
                type="button"
                onClick={() => onOpenChange(false)}
                className="ds-focus rounded-[var(--radius-control)] px-2 py-0.5 text-[11px] font-medium text-ink-secondary hover:bg-subtle hover:text-ink cursor-pointer"
              >
                {isUrdu ? "بند کریں (Esc)" : "Close (Esc)"}
              </button>
            </div>
          </div>
        }
      >
        <div className="flex min-h-full flex-col justify-end gap-3">
          {/* Initial Welcome Bubble */}
          <div className="flex items-start gap-2.5">
            <span className="mt-0.5 flex size-7 shrink-0 items-center justify-center rounded-[var(--radius-control)] bg-brand-soft text-brand">
              <Bot className="size-4" />
            </span>
            <div className="max-w-[85%] rounded-[var(--radius-card)] border border-hairline bg-subtle/60 px-3.5 py-2.5 text-sm text-ink">
              <p className={cn("leading-relaxed", isUrdu && "font-urdu-text text-base leading-loose")}>
                {isUrdu
                  ? "السلام علیکم! میں آپ کا ووٹنگ مددگار ہوں۔ آپ شناختی کارڈ، فنگر پرنٹ، قومی و صوبائی اسمبلی ووٹنگ، کی بورڈ بٹن یا ووٹ کی رازداری کے بارے میں کچھ بھی پوچھ سکتے ہیں۔"
                  : "Assalam-o-Alaikum! I'm your Voting Help Assistant. Ask me anything about signing in, choosing NA & PA candidates, voice or keyboard controls, or how your vote stays private."}
              </p>
            </div>
          </div>

          {/* Suggested Starter Prompts (shown cleanly when chat is fresh) */}
          {messages.length === 0 ? (
            <div className="space-y-2 pt-1">
              <div className="flex items-center gap-1.5 text-[11px] font-medium text-ink-muted">
                <Sparkles className="size-3 text-brand" />
                <span className={cn(isUrdu && "font-urdu-text text-xs")}>
                  {isUrdu ? "عام سوالات" : "Suggested questions"}
                </span>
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
                      isUrdu && "font-urdu-text text-sm",
                    )}
                  >
                    {prompt}
                  </button>
                ))}
              </div>
            </div>
          ) : null}

          {/* Chronological Conversation Messages (oldest top -> newest bottom) */}
          {messages.map((msg) => {
            const isUser = msg.role === "user";
            const msgHasUrdu = /[\u0600-\u06FF]/.test(msg.text);
            return (
              <div key={msg.id} className={cn("flex items-start gap-2.5", isUser ? "justify-end" : "justify-start")}>
                {!isUser ? (
                  <span className="mt-0.5 flex size-7 shrink-0 items-center justify-center rounded-[var(--radius-control)] bg-brand-soft text-brand">
                    <Bot className="size-4" />
                  </span>
                ) : null}

                <div
                  className={cn(
                    "max-w-[85%] space-y-2 rounded-[var(--radius-card)] px-3.5 py-2.5 text-sm",
                    isUser
                      ? "bg-brand text-brand-fg"
                      : "border border-hairline bg-card text-ink shadow-[var(--shadow-xs)]",
                  )}
                >
                  <p
                    dir={msgHasUrdu ? "rtl" : "ltr"}
                    className={cn(
                      "leading-relaxed whitespace-pre-wrap break-words",
                      msgHasUrdu && "font-urdu-text text-base leading-loose text-right",
                    )}
                  >
                    {msg.text}
                  </p>

                  {!isUser ? (
                    <div className="flex flex-wrap items-center justify-between gap-2 pt-0.5">
                      {msg.refusedPartisan ? (
                        <Badge tone="amber">
                          <ShieldAlert className="size-3" />
                          <span className={cn(isUrdu && "font-urdu-text text-xs")}>
                            {isUrdu ? "غیر جانبدار معاون" : "Neutral Guard"}
                          </span>
                        </Badge>
                      ) : (
                        <span />
                      )}
                      <button
                        type="button"
                        onClick={() => onSpeakReply(msg.text, language)}
                        aria-label={isUrdu ? "یہ جواب دوبارہ سنیں" : "Read this reply aloud"}
                        className="ds-focus inline-flex items-center gap-1 rounded-[var(--radius-control)] px-2 py-0.5 text-[11px] font-medium text-ink-secondary hover:bg-subtle hover:text-brand cursor-pointer"
                      >
                        <Volume2 className="size-3.5" />
                        <span className={cn(isUrdu && "font-urdu-text text-xs")}>
                          {isUrdu ? "سنیں" : "Listen"}
                        </span>
                      </button>
                    </div>
                  ) : null}
                </div>
              </div>
            );
          })}

          {busy ? (
            <div className="flex items-start gap-2.5">
              <span className="mt-0.5 flex size-7 shrink-0 items-center justify-center rounded-[var(--radius-control)] bg-brand-soft text-brand">
                <Bot className="size-4" />
              </span>
              <div className="inline-flex items-center gap-2 rounded-[var(--radius-card)] border border-hairline bg-subtle/60 px-3.5 py-2.5 text-xs text-ink-secondary">
                <Loader2 className="size-3.5 animate-spin text-brand" />
                <span className={cn(isUrdu && "font-urdu-text text-sm")}>
                  {isUrdu ? "جواب تیار کیا جا رہا ہے..." : "Thinking..."}
                </span>
              </div>
            </div>
          ) : null}

          {error ? (
            <div role="alert" className="rounded-[var(--radius-control)] border border-danger-border bg-danger-soft px-3 py-2 text-xs text-danger">
              {error}
            </div>
          ) : null}

          <div ref={messagesEndRef} />
        </div>
      </Drawer>
    );
  },
);
