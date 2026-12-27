import { useEffect, useRef, useState } from "react";
import { usePrefs } from "@/lib/prefs";

type Recognition = {
  lang: string;
  start(): void;
  abort(): void;
  onresult: (event: { results: ArrayLike<ArrayLike<{ transcript: string }>> }) => void;
  onerror: (event: { error: string }) => void;
  onend: () => void;
};
type Constructor = new () => Recognition;

function recognition() {
  const browser = window as Window & { SpeechRecognition?: Constructor; webkitSpeechRecognition?: Constructor };
  return browser.SpeechRecognition ?? browser.webkitSpeechRecognition;
}

/** Dictation fills the draft so the fan can correct names before sending. */
export function Dictate({ onText, disabled }: { onText: (text: string) => void; disabled: boolean }) {
  const { lang } = usePrefs();
  const active = useRef<Recognition | null>(null);
  const [available, setAvailable] = useState(false);
  const [listening, setListening] = useState(false);
  const [error, setError] = useState("");
  useEffect(() => {
    setAvailable(!!recognition());
    return () => {
      const speech = active.current;
      active.current = null;
      speech?.abort();
    };
  }, []);
  if (!available) return null;

  function toggle() {
    const Engine = recognition();
    if (!Engine) return;
    if (active.current) {
      active.current.abort();
      return;
    }
    setError("");
    try {
      const speech = new Engine();
      active.current = speech;
      speech.lang = lang === "ta" ? "ta-IN" : "en-IN";
      speech.onresult = event => {
        const text = event.results[0]?.[0]?.transcript;
        if (text && active.current === speech) onText(text.slice(0, 300));
      };
      speech.onerror = event => {
        if (event.error !== "aborted") setError(event.error === "not-allowed"
          ? "Microphone access denied. Type your question or allow microphone access."
          : "Couldn’t hear a question. Try again or type it.");
      };
      speech.onend = () => {
        if (active.current !== speech) return;
        active.current = null;
        setListening(false);
      };
      speech.start();
      setListening(true);
    } catch {
      active.current = null;
      setError("Voice input unavailable. Type your question.");
    }
  }
  return <>
    <button type="button" className="mic" aria-pressed={listening} onClick={toggle} disabled={disabled && !listening}
      title={listening ? "Cancel dictation" : "Dictate a question"} aria-label={listening ? "Cancel dictation" : "Dictate a question"}>
      <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden>
        <rect x="9" y="2" width="6" height="13" rx="3" /><path d="M5 10v2a7 7 0 0 0 14 0v-2M12 19v3"/>
      </svg>
    </button>
    {(error || listening) && <span className="mic-status" role="status">{listening ? "Listening…" : error}</span>}
  </>;
}
