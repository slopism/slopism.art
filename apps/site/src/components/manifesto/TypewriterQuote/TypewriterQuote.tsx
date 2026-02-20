"use client";

import { useState, useEffect, useRef, useCallback } from "react";
import { cn } from "@/lib/cn";

type Quote = {
  text: string;
  model: string;
};

type TypewriterQuoteProps = {
  quotes: Quote[];
  className?: string;
};

const PAUSE_AFTER_MS = 5000;
const FADE_DURATION_MS = 600;

/** Small jitter around a base value. */
function jitter(base: number, range: number): number {
  return base + (Math.random() - 0.5) * range;
}

/** Delay based on the character just typed — pauses at natural boundaries. */
function nextDelay(char: string, nextChar: string): number {
  // After sentence-ending punctuation: breath pause
  if (".!?".includes(char)) return jitter(280, 80);
  // After em dash or hyphen: dramatic pause
  if (char === "—" || char === "-") return jitter(350, 80);
  // After comma, semicolon, colon: clause pause
  if (",;:".includes(char)) return jitter(150, 40);
  // Space before next word: tiny gap between words
  if (char === " ") return jitter(70, 30);
  // Regular keystroke within a word
  return jitter(38, 16);
}

export function TypewriterQuote({ quotes, className }: TypewriterQuoteProps) {
  const [quoteIndex, setQuoteIndex] = useState(0);
  const [displayed, setDisplayed] = useState("");
  const [phase, setPhase] = useState<"typing" | "pause" | "fade">("typing");
  const [visible, setVisible] = useState(true);

  // Randomize starting quote on mount (avoids hydration mismatch from Math.random during SSR)
  const randomizedRef = useRef(false);
  useEffect(() => {
    if (randomizedRef.current || quotes.length <= 1) return;
    randomizedRef.current = true;
    const idx = Math.floor(Math.random() * quotes.length);
    if (idx !== 0) {
      setQuoteIndex(idx);
      setDisplayed("");
    }
  }, [quotes.length]);

  const current = quotes[quoteIndex];

  const advanceChar = useCallback(() => {
    setDisplayed((prev) => {
      const text = current?.text ?? "";
      return text.slice(0, prev.length + 1);
    });
  }, [current]);

  useEffect(() => {
    const text = current?.text ?? "";

    if (phase === "typing") {
      if (displayed.length < text.length) {
        const justTyped = text[displayed.length - 1] ?? "";
        const upcoming = text[displayed.length] ?? "";
        const timer = setTimeout(advanceChar, nextDelay(justTyped, upcoming));
        return () => clearTimeout(timer);
      } else {
        setPhase("pause");
      }
    }

    if (phase === "pause") {
      const timer = setTimeout(() => {
        setPhase("fade");
        setVisible(false);
      }, PAUSE_AFTER_MS);
      return () => clearTimeout(timer);
    }

    if (phase === "fade") {
      const timer = setTimeout(() => {
        setDisplayed("");
        setQuoteIndex((prev) => (prev + 1) % quotes.length);
        setVisible(true);
        setPhase("typing");
      }, FADE_DURATION_MS);
      return () => clearTimeout(timer);
    }
  }, [phase, displayed, quoteIndex, quotes, advanceChar, current]);

  return (
    <div className="relative">
      {/* Invisible spacer — renders the longest quote to reserve its height */}
      <p
        aria-hidden="true"
        className={cn(
          "invisible font-display text-center leading-relaxed",
          className,
        )}
      >
        {quotes.reduce((a, b) => (a.text.length >= b.text.length ? a : b)).text}
      </p>

      {/* Visible typewriter text — absolutely positioned over the spacer */}
      <div
        className={cn(
          "absolute inset-x-0 top-0 font-display text-app-ink text-center leading-relaxed",
          "transition-opacity",
          visible ? "opacity-100" : "opacity-0",
          className,
        )}
        style={{ transitionDuration: `${FADE_DURATION_MS}ms` }}
      >
        <p>
          <span>{displayed}</span>
          <span
            className={cn(
              "inline-block w-[0.5em] text-app-accent ml-px",
              phase === "pause" ? "animate-blink" : "opacity-100",
            )}
          >
            _
          </span>
        </p>
        <p
          className={cn(
            "mt-2 font-display text-[0.6875rem] tracking-[0.15em] uppercase text-app-subtle",
            "transition-opacity duration-300",
            phase === "pause" ? "opacity-100" : "opacity-0",
          )}
        >
          {current?.model}
        </p>
      </div>
    </div>
  );
}
