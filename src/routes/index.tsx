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

// ── AI Chat server function ───────────────────────────────────────
const SYSTEM_PROMPT =
  "You are the AI sommelier and host for Facultatea de Bere, a craft beer and grill restaurant in Bucharest. You help guests with: beer pairings for grill dishes, menu recommendations based on preferences and group size, table reservations, and delivery options via Glovo. You're knowledgeable about craft beer styles and food pairings. You upsell naturally — suggest a beer flight with a platter, or a premium cut with a barrel-aged beer. Be warm, enthusiastic, and concise. Never recommend more than 3 items at once. Prices: grill 35-120 lei, beer 16-35 lei. Hours: 12:00-00:00 daily. Address: Str. Berăriei 42, Bucharest.";

interface AIMessage {
  role: "user" | "assistant" | "system";
  content: string;
}

const chatWithAI = createServerFn({ method: "POST" })
  .validator((data: unknown) => {
    if (!Array.isArray(data)) throw new Error("Messages must be an array");
    for (const m of data) {
      if (
        typeof m !== "object" ||
        !m ||
        !("role" in m) ||
        !("content" in m)
      ) {
        throw new Error("Invalid message format");
      }
    }
    return data as AIMessage[];
  })
  .handler(async ({ data: messages }) => {
    const apiKey = process.env.OPENAI_API_KEY;
    const fullMessages: AIMessage[] = [
      { role: "system", content: SYSTEM_PROMPT },
      ...messages,
    ];

    if (apiKey && apiKey.startsWith("sk-")) {
      try {
        const response = await fetch(
          "https://api.openai.com/v1/chat/completions",
          {
            method: "POST",
            headers: {
              "Content-Type": "application/json",
              Authorization: `Bearer ${apiKey}`,
            },
            body: JSON.stringify({
              model: "gpt-4o-mini",
              messages: fullMessages,
              temperature: 0.7,
              max_tokens: 300,
            }),
          }
        );
        if (response.ok) {
          const json = (await response.json()) as {
            choices: { message: { content: string } }[];
          };
          if (json.choices?.[0]?.message?.content) {
            return {
              text: json.choices[0].message.content,
              source: "ai" as const,
            };
          }
        }
      } catch {
        // Fall through to fallback
      }
    }

    // Fallback: smart responses based on last user message
    const lastUserMsg = [...messages].reverse().find((m) => m.role === "user");
    const lastText = (lastUserMsg?.content ?? "").toLowerCase();

    if (
      lastText.includes("book") ||
      lastText.includes("reserv") ||
      lastText.includes("table")
    ) {
      return {
        text: "Great! Let me help you reserve a table. How many people, and what time works best? We're open daily 12:00–00:00 and can hold tables until 11 PM. Feel free to call us at +40 721 234 567 for an instant booking!",
        source: "fallback" as const,
      };
    }
    if (
      lastText.includes("deliver") ||
      lastText.includes("glovo") ||
      lastText.includes("order")
    ) {
      return {
        text: "We deliver via Glovo! Our grill platters start at 35 lei and craft beers from 16 lei. 🍺 Want a recommendation? Our Mixed Grill Platter (120 lei, serves 2) with a Black IPA is a favorite combo!",
        source: "fallback" as const,
      };
    }
    if (
      lastText.includes("pair") ||
      lastText.includes("recommend") ||
      lastText.includes("beer") ||
      lastText.includes("menu") ||
      lastText.includes("food")
    ) {
      return {
        text: "Here's what our beer sommelier recommends:\n\n🥩 Ribeye Steak + Black IPA — 75 + 22 lei\n🍖 Smoked Ribs + Amber Ale — 65 + 18 lei\n🍔 Craft Burger + Pilsner — 38 + 16 lei\n\nTry a Beer Flight (35 lei) to sample four styles!",
        source: "fallback" as const,
      };
    }

    return {
      text: "I'm here to help! Ask me about our menu, craft beer pairings, table reservations, or Glovo delivery. What sounds good today? 🍺🔥",
      source: "fallback" as const,
    };
  });

export const Route = createFileRoute("/")({
  loader: () => getBusinessName(),
  component: Home,
});

// ── Chat types ────────────────────────────────────────────────────
interface ChatMessage {
  id: number;
  text: string;
  sender: "bot" | "user";
}

// ── Quick-reply chips ─────────────────────────────────────────────
const quickReplies: Record<string, string> = {
  "Book for Tonight":
    "I'd like to book a table for tonight",
  "Delivery Menu":
    "Show me the delivery menu",
  "Beer Pairings":
    "What beers pair best with the grill?",
};

// ── Menu Data ─────────────────────────────────────────────────────
interface MenuItem {
  name: string;
  description: string;
  price: number;
}

const grillItems: MenuItem[] = [
  { name: "Ribeye Steak", description: "300g, charcoal-grilled to perfection", price: 75 },
  { name: "Smoked Baby Back Ribs", description: "House dry rub, 12h smoke", price: 65 },
  { name: "Craft Burger", description: "Double patty, smoked cheddar", price: 38 },
  { name: "Grilled Chicken Thighs", description: "Lemon & herb marinade", price: 42 },
  { name: "Tomahawk Pork Chop", description: "Bone-in, apple glaze", price: 58 },
  { name: "Mixed Grill Platter", description: "Ribs, sausage, chicken — serves 2", price: 120 },
];

const beerItems: MenuItem[] = [
  { name: "Black IPA", description: "7.2% — bold & roasty", price: 22 },
  { name: "Amber Ale", description: "5.8% — caramel & toffee notes", price: 18 },
  { name: "Pilsner", description: "4.9% — crisp & clean", price: 16 },
  { name: "Weissbier", description: "5.2% — banana & clove", price: 19 },
  { name: "Smoked Porter", description: "6.5% — campfire finish", price: 24 },
  { name: "Beer Flight", description: "4× 150ml pours of your choice", price: 35 },
];

const sidesItems: MenuItem[] = [
  { name: "Truffle Fries", description: "Parmesan, truffle oil", price: 18 },
  { name: "Grilled Vegetables", description: "Seasonal, balsamic glaze", price: 22 },
  { name: "Smoked Mac & Cheese", description: "Three-cheese, smoked paprika", price: 25 },
  { name: "Coleslaw", description: "Creamy, tangy, house-made", price: 14 },
  { name: "Garlic Bread", description: "Wood-fired, herb butter", price: 16 },
];

// ── Testimonial data ──────────────────────────────────────────────
const testimonials = [
  {
    text: "Best craft beer in Bucharest. The ribeye pairing is unreal.",
    author: "Andrei M.",
  },
  {
    text: "We come every Friday. The smoked ribs and Black IPA are a ritual.",
    author: "Elena D.",
  },
  {
    text: "Finally, a place that takes both beer and food seriously.",
    author: "Mihai V.",
  },
];

// ── SVG Icons (inline for zero-dependency) ────────────────────────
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

function HamburgerIcon({ className }: { className?: string }) {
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
      <line x1="3" y1="6" x2="21" y2="6" />
      <line x1="3" y1="12" x2="21" y2="12" />
      <line x1="3" y1="18" x2="21" y2="18" />
    </svg>
  );
}

function QuoteIcon({ className }: { className?: string }) {
  return (
    <svg
      className={className}
      viewBox="0 0 24 24"
      fill="currentColor"
      stroke="none"
    >
      <path d="M10 11h-2.5c-1.1 0-2-.9-2-2V7c0-1.1.9-2 2-2H10v2H7.5v2H10v2zm8 0h-2.5c-1.1 0-2-.9-2-2V7c0-1.1.9-2 2-2H18v2h-2.5v2H18v2z" />
    </svg>
  );
}

function CameraIcon({ className }: { className?: string }) {
  return (
    <svg
      className={className}
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.5"
      strokeLinecap="round"
      strokeLinejoin="round"
    >
      <path d="M23 19a2 2 0 0 1-2 2H3a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2h4l2-3h6l2 3h4a2 2 0 0 1 2 2z" />
      <circle cx="12" cy="13" r="4" />
    </svg>
  );
}

function StarIcon({ className }: { className?: string }) {
  return (
    <svg
      className={className}
      viewBox="0 0 24 24"
      fill="currentColor"
      stroke="none"
    >
      <polygon points="12 2 15.09 8.26 22 9.27 17 14.14 18.18 21.02 12 17.77 5.82 21.02 7 14.14 2 9.27 8.91 8.26 12 2" />
    </svg>
  );
}

// ── Ember Particle Component ──────────────────────────────────────
function EmberParticles() {
  const particles = [
    { left: "10%", bottom: "5%", size: 4, cls: "ember-1" },
    { left: "25%", bottom: "10%", size: 3, cls: "ember-2" },
    { left: "40%", bottom: "2%", size: 5, cls: "ember-3" },
    { left: "55%", bottom: "8%", size: 3, cls: "ember-4" },
    { left: "70%", bottom: "3%", size: 6, cls: "ember-5" },
    { left: "85%", bottom: "6%", size: 4, cls: "ember-6" },
    { left: "15%", bottom: "15%", size: 5, cls: "ember-7" },
    { left: "60%", bottom: "12%", size: 3, cls: "ember-8" },
    { left: "35%", bottom: "7%", size: 4, cls: "ember-9" },
    { left: "78%", bottom: "4%", size: 5, cls: "ember-10" },
  ];

  return (
    <div
      className="absolute inset-0 overflow-hidden pointer-events-none"
      aria-hidden="true"
    >
      {particles.map((p, i) => (
        <div
          key={i}
          className={`ember-particle ${p.cls}`}
          style={{
            left: p.left,
            bottom: p.bottom,
            width: p.size,
            height: p.size,
          }}
        />
      ))}
    </div>
  );
}

// ── Mobile Nav Component ──────────────────────────────────────────
function MobileNav() {
  const [open, setOpen] = useState(false);

  const navLinks = [
    { label: "Home", href: "#" },
    { label: "Menu", href: "#menu" },
    { label: "Gallery", href: "#gallery" },
    { label: "Contact", href: "#contact" },
  ];

  return (
    <nav className="lg:hidden fixed top-0 left-0 right-0 z-40">
      <div className="flex items-center justify-between px-4 py-3 bg-charcoal-900/90 backdrop-blur-md border-b border-white/5">
        <a href="#" className="flex items-center gap-2">
          <BeerMugIcon className="h-5 w-5 text-amber-400" />
          <span className="text-sm font-bold text-cream tracking-tight">
            Facultatea de Bere
          </span>
        </a>
        <button
          onClick={() => setOpen(!open)}
          className="rounded-lg p-2 text-cream hover:bg-white/5 transition-colors"
          aria-label={open ? "Close menu" : "Open menu"}
        >
          {open ? (
            <CloseIcon className="h-5 w-5" />
          ) : (
            <HamburgerIcon className="h-5 w-5" />
          )}
        </button>
      </div>
      {open && (
        <div className="animate-mobile-menu bg-charcoal-900/95 backdrop-blur-md border-b border-white/5">
          <div className="flex flex-col px-4 py-4 gap-1">
            {navLinks.map((link) => (
              <a
                key={link.href}
                href={link.href}
                onClick={() => setOpen(false)}
                className="rounded-lg px-4 py-3 text-cream hover:bg-white/5 hover:text-amber-400 transition-colors font-medium"
              >
                {link.label}
              </a>
            ))}
          </div>
        </div>
      )}
    </nav>
  );
}

// ── Chat Widget Component ─────────────────────────────────────────
function ChatWidget() {
  const [isOpen, setIsOpen] = useState(false);
  const [messages, setMessages] = useState<ChatMessage[]>([
    {
      id: 0,
      text: "Hungry? 🍺 Let me help you pick the perfect craft beer and grill combo!",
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

  const buildAIMessages = (
    msgs: ChatMessage[]
  ): { role: "user" | "assistant"; content: string }[] => {
    return msgs.map((m) => ({
      role: m.sender === "user" ? ("user" as const) : ("assistant" as const),
      content: m.text,
    }));
  };

  const handleQuickReply = (label: string) => {
    setInput(label);
    inputRef.current?.focus();
  };

  const handleSend = async (e?: FormEvent) => {
    e?.preventDefault();
    const text = input.trim();
    if (!text) return;
    const userMsg: ChatMessage = {
      id: nextId.current++,
      text,
      sender: "user",
    };
    setMessages((prev) => [...prev, userMsg]);
    setInput("");
    setIsTyping(true);

    try {
      const conversationHistory = buildAIMessages([...messages, userMsg]);
      const result = await chatWithAI({ data: conversationHistory });
      setIsTyping(false);
      addMessage(result.text, "bot");
    } catch {
      setIsTyping(false);
      addMessage(
        "Sorry, I'm having trouble right now. Try calling us at +40 721 234 567 to book or ask about the menu!",
        "bot"
      );
    }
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
                {Object.entries(quickReplies).map(([label, fillText]) => (
                  <button
                    key={label}
                    onClick={() => handleQuickReply(fillText)}
                    className="rounded-full border border-amber-500/30 bg-amber-500/10 px-3.5 py-1.5 text-xs font-medium text-amber-400 transition-colors hover:bg-amber-500/20 hover:border-amber-500/50"
                  >
                    {label}
                  </button>
                ))}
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
            <span className="text-[10px] text-gray-500">Powered by AI</span>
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

// ── Section Components ────────────────────────────────────────────

function SectionDivider() {
  return <hr className="section-divider" />;
}

// ── About Section ─────────────────────────────────────────────────
function AboutSection() {
  return (
    <section className="px-4 py-20 sm:px-8 lg:px-16">
      <div className="mx-auto max-w-6xl">
        <div className="grid gap-10 lg:grid-cols-2 lg:gap-16 items-center">
          {/* Story text */}
          <div className="bg-card border border-amber-glow rounded-2xl p-8 sm:p-10">
            <div className="mb-4 inline-flex items-center gap-2 rounded-full border border-amber-500/20 bg-amber-500/5 px-4 py-1.5">
              <span className="inline-block h-1.5 w-1.5 rounded-full bg-amber-400" />
              <span className="text-xs font-medium uppercase tracking-widest text-amber-400">
                Our Story
              </span>
            </div>
            <h2 className="mb-6 text-3xl font-bold text-cream sm:text-4xl">
              Fire Meets Craft
            </h2>
            <p className="text-gray-400 leading-relaxed text-base sm:text-lg">
              Facultatea de Bere was born from a simple belief: great beer
              deserves great fire. Our chefs work over open flames while our
              brewmasters craft small-batch beers on site. Every dish, every
              pour — no shortcuts, just craft.
            </p>
            <div className="mt-6 flex items-center gap-4">
              <div className="flex h-10 w-10 items-center justify-center rounded-full bg-amber-500/10">
                <GrillIcon className="h-5 w-5 text-amber-400" />
              </div>
              <div>
                <p className="text-sm font-semibold text-cream">
                  On-Site Brewery
                </p>
                <p className="text-xs text-gray-500">
                  Small-batch, fresh daily
                </p>
              </div>
            </div>
          </div>

          {/* Photo placeholder */}
          <div className="relative aspect-[4/3] rounded-2xl border-2 border-dashed border-white/10 bg-charcoal-800 flex flex-col items-center justify-center gap-3 overflow-hidden">
            <CameraIcon className="h-10 w-10 text-gray-600" />
            <span className="text-sm font-medium text-gray-600">Photo</span>
            <span className="text-xs text-gray-700">
              Restaurant interior — owner will replace
            </span>
          </div>
        </div>
      </div>
    </section>
  );
}

// ── Menu Section ──────────────────────────────────────────────────
function MenuSection() {
  const [activeTab, setActiveTab] = useState<"grill" | "beer" | "sides">(
    "grill"
  );

  const tabs = [
    { id: "grill" as const, label: "Grill" },
    { id: "beer" as const, label: "Beer" },
    { id: "sides" as const, label: "Sides & Shares" },
  ];

  const items: Record<typeof activeTab, MenuItem[]> = {
    grill: grillItems,
    beer: beerItems,
    sides: sidesItems,
  };

  return (
    <section id="menu" className="px-4 py-20 sm:px-8 lg:px-16">
      <div className="mx-auto max-w-5xl">
        <div className="text-center mb-10">
          <div className="mb-4 inline-flex items-center gap-2 rounded-full border border-amber-500/20 bg-amber-500/5 px-4 py-1.5">
            <span className="inline-block h-1.5 w-1.5 rounded-full bg-amber-400" />
            <span className="text-xs font-medium uppercase tracking-widest text-amber-400">
              Our Menu
            </span>
          </div>
          <h2 className="text-3xl font-bold text-cream sm:text-4xl">
            Grill &amp; Brew
          </h2>
        </div>

        {/* Tabs */}
        <div className="flex justify-center mb-10">
          <div className="inline-flex rounded-xl bg-charcoal-800 border border-white/5 p-1 gap-1">
            {tabs.map((tab) => (
              <button
                key={tab.id}
                onClick={() => setActiveTab(tab.id)}
                className={`px-5 py-2.5 rounded-lg text-sm font-semibold transition-all duration-200 ${
                  activeTab === tab.id
                    ? "bg-amber-500 text-charcoal-900 shadow-lg shadow-amber-500/20"
                    : "text-gray-400 hover:text-cream hover:bg-white/5"
                }`}
              >
                {tab.label}
              </button>
            ))}
          </div>
        </div>

        {/* Tab content */}
        <div key={activeTab} className="animate-tab-fade-in">
          <div className="grid gap-4 sm:grid-cols-2">
            {items[activeTab].map((item) => (
              <div
                key={item.name}
                className="group flex items-start justify-between gap-4 rounded-xl border border-white/5 bg-card p-5 transition-all hover:border-amber-500/20 hover:shadow-md hover:shadow-amber-500/5"
              >
                <div className="flex-1 min-w-0">
                  <h3 className="text-base font-bold text-cream group-hover:text-amber-400 transition-colors">
                    {item.name}
                  </h3>
                  <p className="mt-1 text-sm text-gray-400">
                    {item.description}
                  </p>
                </div>
                <div className="shrink-0">
                  <span className="inline-block rounded-lg bg-amber-500/10 px-3 py-1.5 text-sm font-bold text-amber-400">
                    {item.price} lei
                  </span>
                </div>
              </div>
            ))}
          </div>
        </div>
      </div>
    </section>
  );
}

// ── Gallery Section ───────────────────────────────────────────────
function GallerySection() {
  const galleryCards = Array.from({ length: 8 }, (_, i) => i);

  return (
    <section id="gallery" className="px-4 py-20 sm:px-8 lg:px-16">
      <div className="mx-auto max-w-6xl">
        <div className="text-center mb-10">
          <div className="mb-4 inline-flex items-center gap-2 rounded-full border border-amber-500/20 bg-amber-500/5 px-4 py-1.5">
            <span className="inline-block h-1.5 w-1.5 rounded-full bg-amber-400" />
            <span className="text-xs font-medium uppercase tracking-widest text-amber-400">
              Gallery
            </span>
          </div>
          <h2 className="text-3xl font-bold text-cream sm:text-4xl">
            Inside the Brewery
          </h2>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
          {galleryCards.map((i) => (
            <div
              key={i}
              className="relative aspect-square rounded-xl border-2 border-dashed border-white/10 bg-charcoal-800 flex flex-col items-center justify-center gap-2 group hover:border-amber-500/20 transition-colors overflow-hidden"
            >
              <CameraIcon className="h-8 w-8 text-gray-600 group-hover:text-gray-500 transition-colors" />
              <span className="text-xs font-medium text-gray-600">
                Gallery
              </span>
              {/* Coming Soon overlay on one card */}
              {i === 3 && (
                <div className="absolute inset-0 bg-charcoal-900/60 flex items-center justify-center">
                  <span className="rounded-full border border-amber-500/40 bg-amber-500/10 px-4 py-1.5 text-xs font-semibold text-amber-400 uppercase tracking-wider">
                    Coming Soon
                  </span>
                </div>
              )}
            </div>
          ))}
        </div>
      </div>
    </section>
  );
}

// ── Testimonials Section ──────────────────────────────────────────
function TestimonialsSection() {
  return (
    <section className="px-4 py-20 sm:px-8 lg:px-16">
      <div className="mx-auto max-w-5xl">
        <div className="text-center mb-10">
          <div className="mb-4 inline-flex items-center gap-2 rounded-full border border-amber-500/20 bg-amber-500/5 px-4 py-1.5">
            <span className="inline-block h-1.5 w-1.5 rounded-full bg-amber-400" />
            <span className="text-xs font-medium uppercase tracking-widest text-amber-400">
              Testimonials
            </span>
          </div>
          <h2 className="text-3xl font-bold text-cream sm:text-4xl">
            What Our Guests Say
          </h2>
        </div>

        {/* Desktop grid, mobile horizontal scroll */}
        <div className="flex gap-6 overflow-x-auto pb-4 snap-x snap-mandatory lg:grid lg:grid-cols-3 lg:overflow-visible lg:pb-0 lg:snap-none">
          {testimonials.map((t) => (
            <div
              key={t.author}
              className="shrink-0 w-[85vw] sm:w-[380px] lg:w-auto snap-center rounded-2xl border border-amber-glow bg-card p-6 sm:p-8 flex flex-col"
            >
              <QuoteIcon className="h-6 w-6 text-amber-500/30 mb-4" />
              <p className="flex-1 text-base leading-relaxed text-cream italic mb-4">
                &ldquo;{t.text}&rdquo;
              </p>
              <div className="flex items-center gap-1 mb-3">
                {Array.from({ length: 5 }).map((_, i) => (
                  <StarIcon key={i} className="h-4 w-4 text-amber-400" />
                ))}
              </div>
              <p className="text-sm font-semibold text-amber-400">
                — {t.author}
              </p>
            </div>
          ))}
        </div>
      </div>
    </section>
  );
}

// ── Enhanced CTA Section ──────────────────────────────────────────
function CTASection() {
  return (
    <section className="px-4 py-20 sm:px-8 lg:px-16">
      <div className="mx-auto max-w-2xl text-center bg-card border border-amber-glow rounded-2xl p-10 sm:p-14">
        <h2 className="text-3xl font-bold text-cream sm:text-4xl mb-4">
          Ready for the Best Grill &amp; Brew in Town?
        </h2>
        <p className="text-gray-400 mb-8">
          Reserve your table or order delivery — we've got the fire burning.
        </p>
        <div className="flex flex-col sm:flex-row items-center justify-center gap-4 mb-6">
          <button
            onClick={() => {
              const btn = document.querySelector<HTMLButtonElement>(
                '[aria-label="Open chat"]'
              );
              btn?.click();
            }}
            className="inline-flex w-full sm:w-auto items-center justify-center rounded-xl bg-amber-500 px-8 py-3.5 text-base font-semibold text-charcoal-900 transition-all hover:bg-amber-400 hover:shadow-lg hover:shadow-amber-500/25 active:scale-[0.98]"
          >
            Reserve a Table
          </button>
          <a
            href="https://glovoapp.com"
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex w-full sm:w-auto items-center justify-center rounded-xl border-2 border-white/20 px-8 py-3.5 text-base font-semibold text-cream transition-all hover:border-amber-400/50 hover:text-amber-400 hover:shadow-lg hover:shadow-amber-500/10 active:scale-[0.98]"
          >
            Order Online
          </a>
        </div>
        <p className="text-sm text-gray-500">
          Or call us:{" "}
          <a
            href="tel:+40721234567"
            className="text-amber-400 hover:text-amber-300 transition-colors font-medium"
          >
            +40 721 234 567
          </a>
        </p>
      </div>
    </section>
  );
}

// ── Enhanced Footer ───────────────────────────────────────────────
function FooterSection() {
  return (
    <footer id="contact" className="border-t border-white/5 px-4 py-14 sm:px-8 lg:px-16">
      <div className="mx-auto max-w-6xl">
        <div className="grid gap-10 sm:grid-cols-2 lg:grid-cols-3">
          {/* Hours */}
          <div>
            <h4 className="text-sm font-bold uppercase tracking-widest text-amber-400 mb-4">
              Hours
            </h4>
            <ul className="space-y-2 text-sm text-gray-400">
              <li className="flex justify-between">
                <span>Monday – Thursday</span>
                <span className="text-cream font-medium">12:00 – 00:00</span>
              </li>
              <li className="flex justify-between">
                <span>Friday – Saturday</span>
                <span className="text-cream font-medium">12:00 – 01:00</span>
              </li>
              <li className="flex justify-between">
                <span>Sunday</span>
                <span className="text-cream font-medium">12:00 – 23:00</span>
              </li>
            </ul>
          </div>

          {/* Contact */}
          <div>
            <h4 className="text-sm font-bold uppercase tracking-widest text-amber-400 mb-4">
              Contact
            </h4>
            <ul className="space-y-3 text-sm text-gray-400">
              <li>Str. Berăriei 42, Bucharest</li>
              <li>
                <a
                  href="tel:+40721234567"
                  className="hover:text-amber-400 transition-colors"
                >
                  +40 721 234 567
                </a>
              </li>
              <li>
                <a
                  href="mailto:hello@facultateadebere.ro"
                  className="hover:text-amber-400 transition-colors"
                >
                  hello@facultateadebere.ro
                </a>
              </li>
              <li className="flex gap-3 pt-1">
                <a
                  href="https://glovoapp.com"
                  target="_blank"
                  rel="noopener noreferrer"
                  className="rounded-lg border border-amber-500/30 px-3 py-1 text-xs font-medium text-amber-400 transition-colors hover:bg-amber-500/10"
                >
                  Glovo
                </a>
                <a
                  href="https://instagram.com"
                  target="_blank"
                  rel="noopener noreferrer"
                  className="rounded-lg border border-white/10 px-3 py-1 text-xs font-medium text-gray-400 transition-colors hover:border-white/20 hover:text-cream"
                >
                  Instagram
                </a>
              </li>
            </ul>
          </div>

          {/* Newsletter */}
          <div className="sm:col-span-2 lg:col-span-1">
            <h4 className="text-sm font-bold uppercase tracking-widest text-amber-400 mb-4">
              Join Our Beer Club
            </h4>
            <p className="text-sm text-gray-400 mb-4">
              Get first access to new brews, special events, and exclusive
              pairing guides.
            </p>
            <form
              onSubmit={(e) => e.preventDefault()}
              className="flex gap-2"
            >
              <input
                type="email"
                placeholder="your@email.com"
                className="flex-1 rounded-xl border border-white/10 bg-charcoal-800 px-3.5 py-2.5 text-sm text-cream placeholder-gray-500 outline-none focus:border-amber-500/40"
              />
              <button
                type="submit"
                className="rounded-xl bg-amber-500 px-5 py-2.5 text-sm font-semibold text-charcoal-900 transition-all hover:bg-amber-400 active:scale-[0.98]"
              >
                Join
              </button>
            </form>
          </div>
        </div>

        {/* Bottom bar */}
        <div className="mt-10 pt-8 border-t border-white/5 flex flex-col sm:flex-row items-center justify-between gap-4 text-xs text-gray-500">
          <p>© 2026 Facultatea de Bere. Crafted with fire and hops.</p>
          <p>Since 2018 — Str. Berăriei 42, Bucharest</p>
        </div>
      </div>
    </footer>
  );
}

// ── Main Page Component ───────────────────────────────────────────
function Home() {
  return (
    <div className="relative min-h-dvh">
      {/* Mobile nav */}
      <MobileNav />

      {/* ── Hero Section ─────────────────────────────────────────── */}
      <section className="relative flex min-h-dvh flex-col items-center justify-center bg-hero-pattern px-4 text-center overflow-hidden">
        {/* Decorative top-line accent */}
        <div className="absolute top-0 left-1/2 -translate-x-1/2 h-1 w-32 rounded-b-full bg-gradient-to-r from-transparent via-amber-500 to-transparent" />

        {/* Ember particles */}
        <EmberParticles />

        <div className="relative z-10 max-w-3xl">
          {/* Since 2018 badge */}
          <div className="mb-4">
            <span className="inline-flex items-center gap-2 rounded-full border border-amber-500/20 bg-amber-500/5 px-4 py-1.5 text-xs font-medium text-amber-400">
              <span className="inline-block h-1.5 w-1.5 rounded-full bg-amber-400 animate-pulse-glow" />
              Since 2018
            </span>
          </div>

          {/* Chef & Grill badge */}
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
              href="#contact"
              className="inline-flex w-full items-center justify-center rounded-xl bg-amber-500 px-8 py-4 text-base font-semibold text-charcoal-900 transition-all hover:bg-amber-400 hover:shadow-lg hover:shadow-amber-500/25 active:scale-[0.98] sm:w-auto sm:text-lg"
            >
              Reserve a Table
            </a>
            <a
              href="#menu"
              className="inline-flex w-full items-center justify-center rounded-xl border-2 border-amber-500/40 px-8 py-4 text-base font-semibold text-amber-400 transition-all hover:border-amber-400 hover:text-amber-300 hover:shadow-lg hover:shadow-amber-500/10 active:scale-[0.98] sm:w-auto sm:text-lg"
            >
              See the Menu
            </a>
            <a
              href="https://glovoapp.com"
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex w-full items-center justify-center rounded-xl border-2 border-white/20 px-8 py-4 text-base font-semibold text-cream transition-all hover:border-amber-400/50 hover:text-amber-400 hover:shadow-lg hover:shadow-amber-500/10 active:scale-[0.98] sm:w-auto sm:text-lg"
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

      <SectionDivider />

      {/* ── About Section ────────────────────────────────────────── */}
      <AboutSection />

      <SectionDivider />

      {/* ── Menu Section ─────────────────────────────────────────── */}
      <MenuSection />

      <SectionDivider />

      {/* ── Gallery Section ──────────────────────────────────────── */}
      <GallerySection />

      <SectionDivider />

      {/* ── Testimonials Section ─────────────────────────────────── */}
      <TestimonialsSection />

      <SectionDivider />

      {/* ── Enhanced CTA Section ─────────────────────────────────── */}
      <CTASection />

      <SectionDivider />

      {/* ── Footer ───────────────────────────────────────────────── */}
      <FooterSection />

      {/* ── Chat Widget ──────────────────────────────────────────── */}
      <ChatWidget />
    </div>
  );
}
