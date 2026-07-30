import { createFileRoute } from "@tanstack/react-router";
import { createServerFn } from "@tanstack/react-start";
import { readFile } from "node:fs/promises";
import { useState, useRef, useEffect, type FormEvent, type KeyboardEvent } from "react";

const getBusinessName = createServerFn({ method: "GET" }).handler(async () => {
  try {
    const cfg = JSON.parse(await readFile("site.json", "utf8")) as {
      businessName?: string;
    };
    return cfg.businessName?.trim() ?? "";
  } catch {
    return "";
  }
});

export const Route = createFileRoute("/")({
  loader: () => getBusinessName(),
  component: Home,
});

// ── Chat types ────────────────────────────────────────────────────────
interface ChatMessage {
  id: number;
  text: string;
  sender: "bot" | "user";
}

// ── Quick-reply responses ─────────────────────────────────────────────
const quickReplies: Record<string, string> = {
  "Book for Tonight":
    "Great! How many people? We have tables available tonight until 11 PM. Want me to hold one?",
  "Delivery Menu":
    "We deliver via Glovo! Our grill platters start at 35 lei and craft beers at 18 lei.\n\n\u{1F449} View Full Menu \u2192 https://glovoapp.com",
  "Beer Pairings":
    "Our beer sommelier recommends:\n\n\u{1F969} Ribeye + Black IPA \u2014 45 lei\n\u{1F357} Smoked Wings + Amber Ale \u2014 32 lei\n\u{1F354} Craft Burger + Pilsner \u2014 28 lei",
};

const fallbackResponse =
  "I'm here to help! Try one of the quick options above or ask me about our menu, reservations, or craft beers.";

// ── SVG Icons (inline for zero-dependency) ────────────────────────────
function ChatIcon({ className }: { className?: string }) {
  return (
    <svg
      className={className}
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.8"
      strokeLinecap="round"
      strokeLinejoin="round"
    >
      <path d="M21 15a2 2 0 0 1-2 2H7l-4 4V5a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2z" />
    </svg>
  );
}

function BeerMugIcon({ className }: { className?: string }) {
  return (
    <svg
      className={className}
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.8"
      strokeLinecap="round"
      strokeLinejoin="round"
    >
      <path d="M17 11h1a3 3 0 0 1 0 6h-1" />
      <path d="M9 12v6" />
      <path d="M13 12v6" />
      <rect x="5" y="5" width="12" height="14" rx="2" />
      <path d="M7 5V3a1 1 0 0 1 1-1h6a1 1 0 0 1 1 1v2" />
    </svg>
  );
}

function GrillIcon({ className }: { className?: string }) {
  return (
    <svg
      className={className}
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.8"
      strokeLinecap="round"
      strokeLinejoin="round"
    >
      <path d="M5 14h14" />
      <path d="M5 18h14" />
      <path d="M8 10c1.5-3 4.5-5 8-5" />
      <path d="M8 14V6c0-1.5 1-3 2.5-3.5" />
      <path d="M12 14V7" />
      <path d="M16 14V9" />
      <line x1="6" y1="22" x2="18" y2="22" />
      <line x1="9" y1="22" x2="9" y2="18" />
      <line x1="15" y1="22" x2="15" y2="18" />
    </svg>
  );
}

function ClockMapIcon({ className }: { className?: string }) {
  return (
    <svg
      className={className}
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.8"
      strokeLinecap="round"
      strokeLinejoin="round"
    >
      <circle cx="12" cy="12" r="10" />
      <polyline points="12 6 12 12 16 14" />
      <path d="M12 2a15.3 15.3 0 0 1 4 10 15.3 15.3 0 0 1-4 10" />
      <path d="M12 2a15.3 15.3 0 0 0-4 10 15.3 15.3 0 0 0 4 10" />
    </svg>
  );
}

function ChevronDown({ className }: { className?: string }) {
  return (
    <svg
      className={className}
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="2"
      strokeLinecap="round"
      strokeLinejoin="round"
    >
      <polyline points="6 9 12 15 18 9" />
    </svg>
  );
}

function CloseIcon({ className }: { className?: string }) {
  return (
    <svg
      className={className}
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="2"
      strokeLinecap="round"
      strokeLinejoin="round"
    >
      <line x1="18" y1="6" x2="6" y2="18" />
      <line x1="6" y1="6" x2="18" y2="18" />
    </svg>
  );
}

function SendIcon({ className }: { className?: string }) {
  return (
    <svg
      className={className}
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="2"
      strokeLinecap="round"
      strokeLinejoin="round"
    >
      <line x1="22" y1="2" x2="11" y2="13" />
      <polygon points="22 2 15 22 11 13 2 9 22 2" />
    </svg>
  );
}

// ── Chat Widget Component ─────────────────────────────────────────────
function ChatWidget() {
  const [isOpen, setIsOpen] = useState(false);
  const [messages, setMessages] = useState<ChatMessage[]>([
    {
      id: 0,
      text: "Hungry? \u{1F37A} Let me help you pick the perfect craft beer and grill combo!",
      sender: "bot",
    },
  ]);
  const [input, setInput] = useState("");
  const [isTyping, setIsTyping] = useState(false);
  const [isAnimating, setIsAnimating] = useState(false);
  const messagesEndRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLInputElement>(null);

  const nextId = useRef(1);

  useEffect(() => {
    messagesEndRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [messages, isTyping]);

  useEffect(() => {
    if (isOpen && inputRef.current) {
      inputRef.current.focus();
    }
  }, [isOpen]);

  const openChat = () => {
    setIsAnimating(true);
    setIsOpen(true);
  };

  const closeChat = () => {
    setIsAnimating(false);
    setTimeout(() => setIsOpen(false), 180);
  };

  const addMessage = (text: string, sender: "bot" | "user") => {
    setMessages((prev) => [...prev, { id: nextId.current++, text, sender }]);
  };

  const handleQuickReply = (label: string) => {
    addMessage(label, "user");
    const response = quickReplies[label] ?? fallbackResponse;
    setIsTyping(true);
    setTimeout(() => {
      setIsTyping(false);
      addMessage(response, "bot");
    }, 800 + Math.random() * 600);
  };

  const handleSend = (e?: FormEvent) => {
    e?.preventDefault();
    const text = input.trim();
    if (!text) return;
    addMessage(text, "user");
    setInput("");
    setIsTyping(true);
    setTimeout(() => {
      setIsTyping(false);
      addMessage(fallbackResponse, "bot");
    }, 800 + Math.random() * 600);
  };

  const handleKeyDown = (e: KeyboardEvent<HTMLInputElement>) => {
    if (e.key === "Enter" && !e.shiftKey) {
      e.preventDefault();
      handleSend();
    }
  };

  return (
    <>
      {/* Chat toggle button */}
      <button
        onClick={isOpen ? closeChat : openChat}
        className={`fixed bottom-6 right-6 z-50 flex h-14 w-14 items-center justify-center rounded-full shadow-2xl transition-all duration-300 hover:scale-105 active:scale-95 ${
          isOpen
            ? "bg-charcoal-800 text-cream rotate-90"
            : "bg-amber-500 text-charcoal-900 animate-pulse-glow"
        }`}
        aria-label={isOpen ? "Close chat" : "Open chat"}
      >
        {isOpen ? (
          <CloseIcon className="h-5 w-5" />
        ) : (
          <BeerMugIcon className="h-6 w-6" />
        )}
      </button>

      {/* Chat panel */}
      {isOpen && (
        <div
          className={`fixed bottom-24 right-6 z-50 flex w-[380px] max-w-[calc(100vw-3rem)] flex-col overflow-hidden rounded-2xl border border-amber-glow bg-charcoal-800 shadow-2xl ${
            isAnimating ? "animate-chat-slide-up" : "animate-chat-fade-out"
          }`}
          style={{ height: "520px", maxHeight: "calc(100dvh - 140px)" }}
        >
          {/* Header */}
          <div className="flex items-center gap-3 border-b border-white/5 bg-charcoal-900 px-4 py-3">
            <div className="flex h-9 w-9 items-center justify-center rounded-full bg-amber-500/20">
              <BeerMugIcon className="h-5 w-5 text-amber-400" />
            </div>
            <div className="flex-1">
              <p className="text-sm font-semibold text-cream">
                Facultatea de Bere
              </p>
              <div className="flex items-center gap-1.5">
                <span className="inline-block h-2 w-2 rounded-full bg-emerald-400" />
                <span className="text-xs text-gray-400">Online</span>
              </div>
            </div>
            <button
              onClick={closeChat}
              className="rounded-lg p-1.5 text-gray-400 transition-colors hover:bg-white/5 hover:text-cream"
              aria-label="Close chat"
            >
              <CloseIcon className="h-4 w-4" />
            </button>
          </div>

          {/* Messages */}
          <div className="flex-1 overflow-y-auto px-4 py-4">
            {/* Welcome message */}
            <div className="mb-3 flex justify-start">
              <div className="max-w-[85%] rounded-2xl rounded-bl-md bg-charcoal-900 px-4 py-2.5 text-sm leading-relaxed text-cream border border-white/5">
                {messages[0].text}
              </div>
            </div>

            {/* Quick-reply chips (shown after welcome until user interacts) */}
            {messages.length <= 1 && (
              <div className="mb-4 flex flex-wrap gap-2">
                {["Book for Tonight", "Delivery Menu", "Beer Pairings"].map(
                  (label) => (
                    <button
                      key={label}
                      onClick={() => handleQuickReply(label)}
                      className="rounded-full border border-amber-500/30 bg-amber-500/10 px-3.5 py-1.5 text-xs font-medium text-amber-400 transition-colors hover:bg-amber-500/20 hover:border-amber-500/50"
                    >
                      {label}
                    </button>
                  )
                )}
              </div>
            )}

            {/* Subsequent messages */}
            {messages.slice(1).map((msg) => (
              <div
                key={msg.id}
                className={`mb-3 flex ${
                  msg.sender === "user" ? "justify-end" : "justify-start"
                }`}
              >
                <div
                  className={`max-w-[85%] rounded-2xl px-4 py-2.5 text-sm leading-relaxed whitespace-pre-wrap ${
                    msg.sender === "user"
                      ? "rounded-br-md bg-amber-500 text-charcoal-900 font-medium"
                      : "rounded-bl-md bg-charcoal-900 text-cream border border-white/5"
                  }`}
                >
                  {msg.text}
                </div>
              </div>
            ))}

            {/* Typing indicator */}
            {isTyping && (
              <div className="mb-3 flex justify-start">
                <div className="flex items-center gap-1.5 rounded-2xl rounded-bl-md bg-charcoal-900 border border-white/5 px-4 py-3">
                  <span className="typing-dot inline-block h-2 w-2 rounded-full bg-amber-400" />
                  <span className="typing-dot inline-block h-2 w-2 rounded-full bg-amber-400" />
                  <span className="typing-dot inline-block h-2 w-2 rounded-full bg-amber-400" />
                </div>
              </div>
            )}

            <div ref={messagesEndRef} />
          </div>

          {/* Powered by AI label */}
          <div className="flex justify-center pb-1">
            <span className="text-[10px] text-gray-500">
              Powered by AI
            </span>
          </div>

          {/* Input */}
          <form
            onSubmit={handleSend}
            className="flex items-center gap-2 border-t border-white/5 bg-charcoal-900 px-3 py-3"
          >
            <input
              ref={inputRef}
              type="text"
              value={input}
              onChange={(e) => setInput(e.target.value)}
              onKeyDown={handleKeyDown}
              placeholder="Type a message..."
              className="flex-1 rounded-xl border border-white/10 bg-charcoal-800 px-3.5 py-2.5 text-sm text-cream placeholder-gray-500 outline-none transition-colors focus:border-amber-500/40 focus:bg-charcoal-800"
            />
            <button
              type="submit"
              disabled={!input.trim()}
              className="flex h-9 w-9 items-center justify-center rounded-xl bg-amber-500 text-charcoal-900 transition-all hover:bg-amber-400 disabled:opacity-30 disabled:cursor-not-allowed"
              aria-label="Send message"
            >
              <SendIcon className="h-4 w-4" />
            </button>
          </form>
        </div>
      )}
    </>
  );
}

// ── Highlight Card Component ──────────────────────────────────────────
function HighlightCard({
  icon,
  title,
  children,
}: {
  icon: React.ReactNode;
  title: string;
  children: React.ReactNode;
}) {
  return (
    <div className="group rounded-2xl border border-amber-glow bg-card p-6 transition-all duration-300 hover:-translate-y-1 hover:border-amber-500/50 hover:shadow-lg hover:shadow-amber-500/5 sm:p-8">
      <div className="mb-5 flex h-12 w-12 items-center justify-center rounded-xl bg-amber-500/10 text-amber-400 transition-colors group-hover:bg-amber-500/20">
        {icon}
      </div>
      <h3 className="mb-3 text-xl font-bold text-cream">{title}</h3>
      <div className="text-sm leading-relaxed text-gray-400">{children}</div>
    </div>
  );
}

// ── Main Page Component ───────────────────────────────────────────────
function Home() {
  return (
    <div className="relative min-h-dvh">
      {/* ── Hero Section ─────────────────────────────────────────── */}
      <section className="relative flex min-h-dvh flex-col items-center justify-center bg-hero-pattern px-4 text-center">
        {/* Decorative top-line accent */}
        <div className="absolute top-0 left-1/2 -translate-x-1/2 h-1 w-32 rounded-b-full bg-gradient-to-r from-transparent via-amber-500 to-transparent" />

        <div className="relative z-10 max-w-3xl">
          {/* Small badge */}
          <div className="mb-6 inline-flex items-center gap-2 rounded-full border border-amber-500/20 bg-amber-500/5 px-4 py-1.5">
            <span className="inline-block h-1.5 w-1.5 rounded-full bg-amber-400" />
            <span className="text-xs font-medium uppercase tracking-widest text-amber-400">
              Chef &amp; Grill
            </span>
          </div>

          {/* Brand name */}
          <h1 className="mb-3 text-5xl font-extrabold tracking-tight text-cream text-shadow-glow sm:text-6xl md:text-7xl lg:text-8xl">
            Facultatea
            <br />
            de Bere
          </h1>

          {/* Subtitle */}
          <p className="mb-3 text-lg font-medium uppercase tracking-[0.3em] text-amber-400 sm:text-xl">
            Chef &amp; Grill
          </p>

          {/* Tagline */}
          <p className="mb-10 text-base text-gray-400 sm:text-lg md:text-xl">
            Craft Beer. Open Fire. No Shortcuts.
          </p>

          {/* CTAs */}
          <div className="flex flex-col items-center gap-4 sm:flex-row sm:justify-center">
            <a
              href="#reserve"
              className="inline-flex w-full items-center justify-center rounded-xl bg-amber-500 px-8 py-3.5 text-base font-semibold text-charcoal-900 transition-all hover:bg-amber-400 hover:shadow-lg hover:shadow-amber-500/25 active:scale-[0.98] sm:w-auto"
            >
              Reserve a Table
            </a>
            <a
              href="#order"
              className="inline-flex w-full items-center justify-center rounded-xl border-2 border-white/20 px-8 py-3.5 text-base font-semibold text-cream transition-all hover:border-amber-400/50 hover:text-amber-400 hover:shadow-lg hover:shadow-amber-500/10 active:scale-[0.98] sm:w-auto"
            >
              Order Online
            </a>
          </div>
        </div>

        {/* Scroll indicator */}
        <div className="absolute bottom-8 left-1/2 -translate-x-1/2 flex flex-col items-center gap-2 text-gray-500">
          <span className="text-xs uppercase tracking-widest">Scroll</span>
          <ChevronDown className="h-5 w-5 animate-scroll-bounce" />
        </div>
      </section>

      {/* ── Highlights Grid ──────────────────────────────────────── */}
      <section className="px-4 py-20 sm:px-8 lg:px-16">
        <div className="mx-auto max-w-6xl">
          <h2 className="mb-4 text-center text-3xl font-bold text-cream sm:text-4xl">
            The Grill &amp; The Brew
          </h2>
          <p className="mb-12 text-center text-gray-400">
            Everything we do is crafted over open fire and poured fresh.
          </p>

          <div className="grid gap-6 sm:grid-cols-2 lg:grid-cols-3">
            <HighlightCard
              icon={<GrillIcon className="h-6 w-6" />}
              title="Signature Grill"
            >
              <ul className="space-y-2">
                <li className="flex items-center justify-between">
                  <span>Ribeye Steak</span>
                  <span className="font-semibold text-amber-400">75 lei</span>
                </li>
                <li className="flex items-center justify-between">
                  <span>Smoked Ribs</span>
                  <span className="font-semibold text-amber-400">65 lei</span>
                </li>
                <li className="flex items-center justify-between">
                  <span>Craft Burger</span>
                  <span className="font-semibold text-amber-400">38 lei</span>
                </li>
              </ul>
            </HighlightCard>

            <HighlightCard
              icon={<BeerMugIcon className="h-6 w-6" />}
              title="Craft Beer"
            >
              <ul className="space-y-2">
                <li className="flex items-center justify-between">
                  <span>Black IPA</span>
                  <span className="font-semibold text-amber-400">22 lei</span>
                </li>
                <li className="flex items-center justify-between">
                  <span>Amber Ale</span>
                  <span className="font-semibold text-amber-400">18 lei</span>
                </li>
                <li className="flex items-center justify-between">
                  <span>Pilsner</span>
                  <span className="font-semibold text-amber-400">16 lei</span>
                </li>
              </ul>
            </HighlightCard>

            <HighlightCard
              icon={<ClockMapIcon className="h-6 w-6" />}
              title="Visit Us"
            >
              <div className="space-y-3">
                <div>
                  <p className="font-medium text-cream">Open Daily</p>
                  <p>12:00 – 00:00</p>
                </div>
                <div>
                  <p className="font-medium text-cream">Location</p>
                  <p>Str. Berăriei 42, Bucharest</p>
                </div>
                <div className="flex gap-3 pt-2">
                  <a
                    href="https://glovoapp.com"
                    target="_blank"
                    rel="noopener noreferrer"
                    className="rounded-lg border border-amber-500/30 px-3 py-1.5 text-xs font-medium text-amber-400 transition-colors hover:bg-amber-500/10"
                  >
                    Order via Glovo
                  </a>
                  <a
                    href="https://instagram.com"
                    target="_blank"
                    rel="noopener noreferrer"
                    className="rounded-lg border border-white/10 px-3 py-1.5 text-xs font-medium text-gray-400 transition-colors hover:border-white/20 hover:text-cream"
                  >
                    Instagram
                  </a>
                </div>
              </div>
            </HighlightCard>
          </div>
        </div>
      </section>

      {/* ── Reserve & Order anchor sections ──────────────────────── */}
      <section
        id="reserve"
        className="border-t border-white/5 px-4 py-16 sm:px-8"
      >
        <div className="mx-auto max-w-2xl text-center">
          <h2 className="mb-4 text-2xl font-bold text-cream sm:text-3xl">
            Reserve a Table
          </h2>
          <p className="mb-6 text-gray-400">
            Secure your spot at the grill. Use the chat widget or call us to
            book — we hold tables until 11 PM.
          </p>
          <button
            onClick={() => {
              const btn = document.querySelector<HTMLButtonElement>(
                '[aria-label="Open chat"]'
              );
              btn?.click();
            }}
            className="inline-flex items-center rounded-xl bg-amber-500 px-6 py-3 text-sm font-semibold text-charcoal-900 transition-all hover:bg-amber-400 active:scale-[0.98]"
          >
            Chat to Book
          </button>
        </div>
      </section>

      <section
        id="order"
        className="border-t border-white/5 px-4 py-16 sm:px-8"
      >
        <div className="mx-auto max-w-2xl text-center">
          <h2 className="mb-4 text-2xl font-bold text-cream sm:text-3xl">
            Order Online
          </h2>
          <p className="mb-6 text-gray-400">
            We deliver through Glovo. Browse our grill platters starting at 35
            lei and craft beers from 18 lei.
          </p>
          <a
            href="https://glovoapp.com"
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex items-center rounded-xl border-2 border-white/20 px-6 py-3 text-sm font-semibold text-cream transition-all hover:border-amber-400/50 hover:text-amber-400 active:scale-[0.98]"
          >
            Order on Glovo
          </a>
        </div>
      </section>

      {/* ── Footer ───────────────────────────────────────────────── */}
      <footer className="border-t border-white/5 px-4 py-10 sm:px-8">
        <div className="mx-auto flex max-w-6xl flex-col items-center justify-between gap-4 text-sm text-gray-500 sm:flex-row">
          <p>© 2026 Facultatea de Bere. Crafted with fire and hops.</p>
          <div className="flex items-center gap-6">
            <a
              href="https://glovoapp.com"
              target="_blank"
              rel="noopener noreferrer"
              className="transition-colors hover:text-amber-400"
            >
              Glovo
            </a>
            <a
              href="https://instagram.com"
              target="_blank"
              rel="noopener noreferrer"
              className="transition-colors hover:text-amber-400"
            >
              Instagram
            </a>
            <a
              href="mailto:hello@facultateadebere.ro"
              className="transition-colors hover:text-amber-400"
            >
              Contact
            </a>
          </div>
        </div>
      </footer>

      {/* ── Chat Widget ──────────────────────────────────────────── */}
      <ChatWidget />
    </div>
  );
}
