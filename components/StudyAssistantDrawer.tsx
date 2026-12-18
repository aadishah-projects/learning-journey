"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { Send, Sparkles, X } from "lucide-react";

type Message = {
  role: "user" | "assistant";
  content: string;
  timestamp: number;
};

interface StudyAssistantDrawerProps {
  subjectName: string;
  topics: string[];
  accentColor?: string;
}

export default function StudyAssistantDrawer({
  subjectName,
  topics,
  accentColor = "#7C6FFF",
}: StudyAssistantDrawerProps) {
  const [open, setOpen] = useState(false);
  const [messages, setMessages] = useState<Message[]>([]);
  const [input, setInput] = useState("");
  const [waiting, setWaiting] = useState(false);
  const scrollRef = useRef<HTMLDivElement | null>(null);

  const suggestedPrompt = useMemo(() => {
    const firstTopic = topics[0] || subjectName;
    return `Explain ${firstTopic} simply`;
  }, [subjectName, topics]);

  useEffect(() => {
    scrollRef.current?.scrollTo({
      top: scrollRef.current.scrollHeight,
      behavior: "smooth",
    });
  }, [messages, waiting]);

  const sendMessage = async (content: string) => {
    const trimmed = content.trim();
    if (!trimmed || waiting) return;

    const userMessage: Message = {
      role: "user",
      content: trimmed,
      timestamp: Date.now(),
    };
    const assistantMessage: Message = {
      role: "assistant",
      content: "",
      timestamp: Date.now(),
    };

    const nextMessages = [...messages, userMessage, assistantMessage];
    setMessages(nextMessages);
    setInput("");
    setWaiting(true);

    try {
      const response = await fetch("/api/study-assistant", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({
          subjectName,
          topics,
          messages: [...messages, userMessage].map(({ role, content }) => ({
            role,
            content,
          })),
        }),
      });

      if (!response.ok || !response.body) {
        const data = await response.json().catch(() => ({}));
        throw new Error(data.error || "Study assistant failed.");
      }

      const reader = response.body.getReader();
      const decoder = new TextDecoder();

      while (true) {
        const { value, done } = await reader.read();
        if (done) break;
        const chunk = decoder.decode(value, { stream: true });
        setMessages((current) => {
          const clone = [...current];
          const last = clone[clone.length - 1];
          clone[clone.length - 1] = {
            ...last,
            content: last.content + chunk,
          };
          return clone;
        });
      }
    } catch (error) {
      setMessages((current) => {
        const clone = [...current];
        clone[clone.length - 1] = {
          ...clone[clone.length - 1],
          content:
            error instanceof Error
              ? error.message
              : "I could not answer right now.",
        };
        return clone;
      });
    } finally {
      setWaiting(false);
    }
  };

  return (
    <>
      <button
        type="button"
        onClick={() => setOpen(true)}
        className="fixed bottom-24 right-4 z-40 inline-flex h-14 w-14 items-center justify-center rounded-full bg-[#5B4AD8] text-white shadow-[0_0_16px_rgba(124,111,255,0.24)] transition hover:bg-[#4939C3] lg:bottom-6"
        aria-label="Open AI study assistant"
      >
        <Sparkles size={22} />
      </button>

      {open && (
        <div className="fixed inset-0 z-50 flex justify-end bg-black/55 backdrop-blur-sm">
          <aside className="flex h-full w-full flex-col border-l border-black/10 bg-[#F6F4ED] shadow-2xl shadow-black/40 sm:w-80">
            <header className="flex items-center justify-between border-b border-black/10 p-4">
              <div>
                <h2 className="text-lg font-semibold text-[#24261F]">
                  AI Study Assistant
                </h2>
                <p className="mt-1 text-xs text-[#717269]">{subjectName}</p>
              </div>
              <button
                type="button"
                onClick={() => setOpen(false)}
                aria-label="Close AI study assistant"
                className="flex h-9 w-9 items-center justify-center rounded-lg text-[#717269] transition hover:bg-black/[0.04] hover:text-[#24261F]"
              >
                <X size={19} />
              </button>
            </header>

            <div ref={scrollRef} className="flex-1 space-y-3 overflow-y-auto p-4">
              {messages.length === 0 && (
                <button
                  type="button"
                  onClick={() => sendMessage(suggestedPrompt)}
                  className="rounded-full border border-black/10 bg-[#F8F7F2] px-3 py-2 text-left text-xs text-[#57584F] transition hover:border-[#7C6FFF]/60 hover:bg-[#7C6FFF]/10"
                >
                  {suggestedPrompt}
                </button>
              )}

              {messages.map((message, index) => (
                <MessageBubble
                  key={`${message.timestamp}-${index}`}
                  message={message}
                  accentColor={accentColor}
                />
              ))}

              {waiting && (
                <div className="flex justify-start">
                  <div className="flex items-center gap-1 rounded-2xl bg-[#F8F7F2] px-3 py-2">
                    {[0, 1, 2].map((dot) => (
                      <span
                        key={dot}
                        className="h-1.5 w-1.5 animate-pulse rounded-full bg-[#A7A7A7]"
                        style={{ animationDelay: `${dot * 120}ms` }}
                      />
                    ))}
                  </div>
                </div>
              )}
            </div>

            <form
              className="flex gap-2 border-t border-black/10 p-3"
              onSubmit={(event) => {
                event.preventDefault();
                sendMessage(input);
              }}
            >
              <input
                value={input}
                onChange={(event) => setInput(event.target.value)}
                disabled={waiting}
                className="min-w-0 flex-1 rounded-lg border border-black/10 bg-[#F8F7F2] px-3 py-2 text-sm text-[#24261F] outline-none transition placeholder:text-[#92938B] focus:border-[#7C6FFF]/70 disabled:opacity-60"
                placeholder="Ask about this subject..."
              />
              <button
                type="submit"
                disabled={waiting || !input.trim()}
                className="inline-flex h-10 w-10 items-center justify-center rounded-lg bg-[#5B4AD8] text-white transition hover:bg-[#4939C3] disabled:cursor-not-allowed disabled:opacity-60"
                aria-label="Send message"
              >
                <Send size={18} />
              </button>
            </form>
          </aside>
        </div>
      )}
    </>
  );
}

function MessageBubble({
  message,
  accentColor,
}: {
  message: Message;
  accentColor: string;
}) {
  const user = message.role === "user";
  return (
    <div className={`flex ${user ? "justify-end" : "justify-start"}`}>
      <div
        className={`max-w-[86%] rounded-2xl px-3 py-2 text-sm leading-6 ${
          user ? "text-[#24261F]" : "bg-[#F8F7F2] text-[#57584F]"
        }`}
        style={user ? { backgroundColor: accentColor } : undefined}
      >
        <p className="whitespace-pre-wrap">{message.content}</p>
        <p className="mt-1 text-[10px] text-[#24261F]/55">
          {new Date(message.timestamp).toLocaleTimeString([], {
            hour: "2-digit",
            minute: "2-digit",
          })}
        </p>
      </div>
    </div>
  );
}
