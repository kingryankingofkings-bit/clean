import { useEffect, useRef, useState } from "react";
import { Mic, Loader2, Square, X, Volume2 } from "lucide-react";
import { useProjectId } from "@/lib/project";
import { useQueryClient } from "@tanstack/react-query";
import * as api from "@workspace/api-client-react";
import { toast } from "sonner";
import { cn } from "@/lib/utils";

type Status = "idle" | "listening" | "processing" | "speaking";

interface SRResultAlt {
  transcript: string;
}
interface SRResult {
  isFinal: boolean;
  0: SRResultAlt;
  length: number;
}
interface SREvent {
  resultIndex: number;
  results: { length: number; [i: number]: SRResult };
}
interface SRErrorEvent {
  error?: string;
}
interface SRInstance {
  continuous: boolean;
  interimResults: boolean;
  lang: string;
  onresult: ((e: SREvent) => void) | null;
  onerror: ((e: SRErrorEvent) => void) | null;
  onend: (() => void) | null;
  start: () => void;
  stop: () => void;
  abort: () => void;
}
type SRConstructor = new () => SRInstance;

function getSpeechRecognition(): SRConstructor | null {
  const w = window as unknown as {
    SpeechRecognition?: SRConstructor;
    webkitSpeechRecognition?: SRConstructor;
  };
  return w.SpeechRecognition ?? w.webkitSpeechRecognition ?? null;
}

interface ChatMessage {
  role: "user" | "assistant";
  content: string;
}

const HISTORY_LIMIT = 40;

const COMMAND_PREFIX_REGEX =
  /^\s*(characters?|chars?|persons?|people|locations?|locs?|places?|events?|timelines?|info\s*dumps?|info|lore|backgrounds?|notes?|reminders?|preferences?|prefs?|styles?|rules?)\s*[:,.\-—–]+\s/i;

function looksLikeCommand(text: string): boolean {
  return COMMAND_PREFIX_REGEX.test(text);
}

export function VoiceBubble() {
  const projectId = useProjectId();
  const queryClient = useQueryClient();
  const converse = api.useVoiceConverse();
  const command = api.useVoiceCommand();
  const [status, setStatus] = useState<Status>("idle");
  const [supported, setSupported] = useState(true);
  const [liveText, setLiveText] = useState("");
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const recognitionRef = useRef<SRInstance | null>(null);
  const finalRef = useRef("");
  const interimRef = useRef("");
  const listeningRef = useRef(false);
  const messagesRef = useRef<ChatMessage[]>([]);
  const utteranceRef = useRef<SpeechSynthesisUtterance | null>(null);
  const transcriptScrollRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    setSupported(!!getSpeechRecognition());
  }, []);

  useEffect(() => {
    messagesRef.current = messages;
    // auto-scroll to bottom of transcript
    const el = transcriptScrollRef.current;
    if (el) el.scrollTop = el.scrollHeight;
  }, [messages]);

  useEffect(() => {
    return () => {
      try {
        recognitionRef.current?.abort();
      } catch {
        /* ignore */
      }
      try {
        window.speechSynthesis?.cancel();
      } catch {
        /* ignore */
      }
    };
  }, []);

  const cancelTts = () => {
    try {
      window.speechSynthesis?.cancel();
    } catch {
      /* ignore */
    }
    utteranceRef.current = null;
  };

  const speak = (text: string) => {
    if (typeof window === "undefined" || !("speechSynthesis" in window)) {
      setStatus("idle");
      return;
    }
    cancelTts();
    setStatus("speaking");
    const u = new SpeechSynthesisUtterance(text);
    u.rate = 1.0;
    u.pitch = 1.0;
    u.volume = 1.0;
    u.onend = () => {
      if (utteranceRef.current === u) {
        utteranceRef.current = null;
        setStatus("idle");
      }
    };
    u.onerror = () => {
      if (utteranceRef.current === u) {
        utteranceRef.current = null;
        setStatus("idle");
      }
    };
    utteranceRef.current = u;
    try {
      window.speechSynthesis.speak(u);
    } catch {
      utteranceRef.current = null;
      setStatus("idle");
    }
  };

  const startListening = () => {
    cancelTts();
    const SR = getSpeechRecognition();
    if (!SR) {
      toast.error("Speech recognition not supported in this browser");
      return;
    }
    finalRef.current = "";
    interimRef.current = "";
    setLiveText("");
    const rec = new SR();
    rec.continuous = true;
    rec.interimResults = true;
    rec.lang = "en-US";
    rec.onresult = (event) => {
      let interim = "";
      for (let i = event.resultIndex; i < event.results.length; i++) {
        const result = event.results[i];
        if (!result) continue;
        const text = result[0]?.transcript ?? "";
        if (result.isFinal) {
          finalRef.current += text + " ";
        } else {
          interim += text;
        }
      }
      interimRef.current = interim;
      setLiveText((finalRef.current + interim).trim());
    };
    rec.onerror = (e) => {
      const code = e.error ?? "unknown";
      if (code === "no-speech" || code === "aborted") return;
      toast.error(`Mic error: ${code}`);
    };
    rec.onend = () => {
      if (listeningRef.current) {
        try {
          rec.start();
        } catch {
          /* ignore */
        }
      }
    };
    try {
      rec.start();
      recognitionRef.current = rec;
      listeningRef.current = true;
      setStatus("listening");
    } catch (err) {
      toast.error(`Could not start mic: ${(err as Error).message}`);
    }
  };

  const invalidateAll = () => {
    queryClient.invalidateQueries({
      queryKey: api.getListCharactersQueryKey(projectId),
    });
    queryClient.invalidateQueries({
      queryKey: api.getListLocationsQueryKey(projectId),
    });
    queryClient.invalidateQueries({
      queryKey: api.getListInfoDumpsQueryKey(projectId),
    });
    queryClient.invalidateQueries({
      queryKey: api.getListTimelineEventsQueryKey(projectId),
    });
    queryClient.invalidateQueries({
      queryKey: api.getListNoteBubblesQueryKey(projectId),
    });
    queryClient.invalidateQueries({
      queryKey: api.getListLearnedPreferencesQueryKey(projectId),
    });
  };

  const stopAndSubmit = () => {
    listeningRef.current = false;
    const rec = recognitionRef.current;
    if (rec) {
      try {
        rec.onend = null;
        rec.stop();
      } catch {
        /* ignore */
      }
      recognitionRef.current = null;
    }
    const transcript = (finalRef.current + interimRef.current).trim();
    if (!transcript) {
      toast("Nothing was captured");
      setStatus("idle");
      setLiveText("");
      return;
    }
    setStatus("processing");
    setLiveText("");
    finalRef.current = "";
    interimRef.current = "";

    // Branch: explicit voice command vs. conversational mode.
    if (looksLikeCommand(transcript)) {
      command.mutate(
        { id: projectId, data: { transcript } },
        {
          onSuccess: (result) => {
            invalidateAll();
            if (result.recognized) {
              toast.success(result.message || "Saved.", {
                description: result.captured.summary || undefined,
                duration: 4500,
              });
            } else {
              toast(
                "Couldn't tell what category that was — try again or just talk freely.",
              );
            }
            setStatus("idle");
          },
          onError: (err) => {
            toast.error((err as Error).message ?? "Voice command failed");
            setStatus("idle");
          },
        },
      );
      return;
    }

    // Conversational mode (with history).
    const userMsg: ChatMessage = { role: "user", content: transcript };
    const newHistory = [...messagesRef.current, userMsg];
    setMessages(newHistory);

    converse.mutate(
      {
        id: projectId,
        data: {
          transcript,
          history: messagesRef.current
            .slice(-HISTORY_LIMIT)
            .map((m) => ({ role: m.role, content: m.content })),
        },
      },
      {
        onSuccess: (result) => {
          const c = result.captured;
          const counts = [
            c.characters && `${c.characters} char`,
            c.locations && `${c.locations} loc`,
            c.timelineEvents && `${c.timelineEvents} event`,
            c.infoDumps && `${c.infoDumps} info`,
            c.noteBubbles && `${c.noteBubbles} note`,
            c.learnedPrefs && `${c.learnedPrefs} pref`,
          ]
            .filter(Boolean)
            .join(" · ");
          if (counts) {
            toast.success(`Saved: ${counts}`, {
              description: c.summary || undefined,
              duration: 4000,
            });
          }
          invalidateAll();

          const reply = result.assistantMessage?.trim();
          if (reply) {
            setMessages((prev) => [
              ...prev,
              { role: "assistant", content: reply },
            ]);
            speak(reply);
          } else {
            setStatus("idle");
          }

          if (result.shouldEnd) {
            setTimeout(() => {
              toast("Conversation wrapped up — start a new one anytime.");
            }, 250);
          }
        },
        onError: (err) => {
          toast.error((err as Error).message ?? "Voice conversation failed");
          setStatus("idle");
        },
      },
    );
  };

  const onClick = () => {
    if (!supported) {
      toast.error("Speech recognition not supported in this browser");
      return;
    }
    if (status === "speaking") {
      // user wants to interrupt the AI and respond
      cancelTts();
      startListening();
      return;
    }
    if (status === "idle") startListening();
    else if (status === "listening") stopAndSubmit();
  };

  const endConversation = () => {
    listeningRef.current = false;
    try {
      recognitionRef.current?.abort();
    } catch {
      /* ignore */
    }
    recognitionRef.current = null;
    cancelTts();
    setMessages([]);
    setLiveText("");
    finalRef.current = "";
    interimRef.current = "";
    setStatus("idle");
  };

  const lastAssistant = [...messages]
    .reverse()
    .find((m) => m.role === "assistant");
  const inConversation = messages.length > 0;

  return (
    <div className="fixed bottom-6 right-6 z-50 flex flex-col items-end gap-2 pointer-events-none">
      {/* Conversation transcript (compact, scrollable, only when there's a chat) */}
      {inConversation && (
        <div
          ref={transcriptScrollRef}
          className="pointer-events-auto w-80 max-h-64 overflow-y-auto rounded-lg bg-background/95 backdrop-blur border border-border shadow-lg p-2 space-y-1.5 text-xs"
          data-testid="voice-transcript"
        >
          {messages.map((m, i) => (
            <div
              key={i}
              className={cn(
                "rounded px-2 py-1 leading-relaxed",
                m.role === "user"
                  ? "bg-muted/60 text-foreground"
                  : "bg-primary/10 text-foreground border border-primary/20",
              )}
              data-testid={`voice-msg-${m.role}`}
            >
              <div className="text-[10px] uppercase tracking-wide opacity-50 mb-0.5">
                {m.role === "user" ? "you" : "editor"}
              </div>
              {m.content}
            </div>
          ))}
        </div>
      )}

      {/* Live caption while listening */}
      {status === "listening" && liveText && (
        <div
          className="pointer-events-auto max-w-sm rounded-lg bg-background/95 backdrop-blur border border-border shadow-lg px-3 py-2 text-xs text-foreground/80 line-clamp-3"
          data-testid="voice-live-caption"
        >
          {liveText}
        </div>
      )}

      {/* Speaking caption (shows while AI is talking, even if no transcript yet) */}
      {status === "speaking" && lastAssistant && !inConversation && (
        <div className="pointer-events-auto max-w-sm rounded-lg bg-primary/10 border border-primary/30 shadow-lg px-3 py-2 text-xs text-foreground/90 line-clamp-3">
          {lastAssistant.content}
        </div>
      )}

      {/* Buttons row */}
      <div className="pointer-events-auto flex items-center gap-2">
        {inConversation && (
          <button
            type="button"
            onClick={endConversation}
            className="h-9 w-9 rounded-full bg-background border border-border shadow flex items-center justify-center text-muted-foreground hover:text-foreground hover:border-destructive/60 transition-colors"
            title="End conversation"
            aria-label="End conversation"
            data-testid="button-end-conversation"
          >
            <X className="h-4 w-4" />
          </button>
        )}
        <button
          type="button"
          onClick={onClick}
          disabled={status === "processing"}
          aria-label={
            status === "idle"
              ? "Start voice conversation"
              : status === "listening"
                ? "Stop and let the AI respond"
                : status === "speaking"
                  ? "Tap to interrupt and respond"
                  : "Thinking..."
          }
          title={
            !supported
              ? "Speech recognition not supported"
              : status === "idle"
                ? inConversation
                  ? "Tap to keep talking"
                  : "Tap to start dictating"
                : status === "listening"
                  ? "Tap to stop and let the AI respond"
                  : status === "speaking"
                    ? "Tap to interrupt and respond"
                    : "Thinking..."
          }
          className={cn(
            "h-14 w-14 rounded-full shadow-xl border-2 flex items-center justify-center transition-all",
            status === "idle" &&
              "bg-primary text-primary-foreground border-primary hover:scale-105",
            status === "listening" &&
              "bg-red-600 text-white border-red-700 animate-pulse",
            status === "processing" &&
              "bg-zinc-600 text-white border-zinc-700 cursor-wait",
            status === "speaking" &&
              "bg-blue-600 text-white border-blue-700",
            !supported && "opacity-50",
          )}
          data-testid="button-voice-bubble"
        >
          {status === "idle" && <Mic className="h-6 w-6" />}
          {status === "listening" && <Square className="h-5 w-5 fill-current" />}
          {status === "processing" && <Loader2 className="h-6 w-6 animate-spin" />}
          {status === "speaking" && <Volume2 className="h-6 w-6 animate-pulse" />}
        </button>
      </div>
    </div>
  );
}
