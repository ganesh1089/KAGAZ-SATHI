import type { SupportedLanguage } from "../types";

export interface VoiceSelectionResult {
  voice: SpeechSynthesisVoice | null;
  lang: string;
  label: string;
}

export function isSpeechSynthesisSupported(): boolean {
  return typeof window !== "undefined" && "speechSynthesis" in window;
}

/**
 * Selects hi-IN Hindi voice for both Shuddh Hindi and Desi Hinglish
 * (paired with Devanagari spoken_summary for authentic Indian pronunciation),
 * and en-IN Indian English voice when Simple English is selected.
 */
export function pickPreferredIndianVoice(
  language: SupportedLanguage
): VoiceSelectionResult {
  const preferHindi = language === "hindi" || language === "hinglish";
  const targetLang = preferHindi ? "hi-IN" : "en-IN";

  if (!isSpeechSynthesisSupported()) {
    return { voice: null, lang: targetLang, label: "Unavailable" };
  }

  const voices = window.speechSynthesis.getVoices();
  if (!voices || voices.length === 0) {
    return { voice: null, lang: targetLang, label: targetLang };
  }

  if (preferHindi) {
    const exactHi =
      voices.find(
        (v) =>
          v.lang.toLowerCase() === "hi-in" &&
          /google|swara|lekha|madhur|kalpana/i.test(v.name)
      ) ||
      voices.find((v) => v.lang.toLowerCase() === "hi-in") ||
      voices.find((v) => v.lang.toLowerCase().startsWith("hi"));

    if (exactHi) {
      return {
        voice: exactHi,
        lang: exactHi.lang,
        label: `${exactHi.name} (${exactHi.lang})`,
      };
    }
  }

  const exactEnIn =
    voices.find(
      (v) =>
        v.lang.toLowerCase() === "en-in" &&
        /google|neerja|heera|rishi|veena|ravi|prabhat/i.test(v.name)
    ) ||
    voices.find((v) => v.lang.toLowerCase() === "en-in") ||
    voices.find((v) => v.name.toLowerCase().includes("india"));

  if (exactEnIn) {
    return {
      voice: exactEnIn,
      lang: exactEnIn.lang,
      label: `${exactEnIn.name} (${exactEnIn.lang})`,
    };
  }

  const fallback =
    voices.find((v) => v.lang.toLowerCase().startsWith("en-gb")) ||
    voices.find((v) => v.lang.toLowerCase().startsWith("en")) ||
    voices[0];

  return {
    voice: fallback || null,
    lang: fallback?.lang || targetLang,
    label: fallback ? `${fallback.name} (${fallback.lang})` : targetLang,
  };
}

export function stopSpeaking(): void {
  if (isSpeechSynthesisSupported()) {
    try {
      window.speechSynthesis.cancel();
    } catch {
      // Ignore browser quirks
    }
  }
}

export function speakText(
  text: string,
  language: SupportedLanguage,
  callbacks: {
    rate?: number;
    onStart?: (voiceLabel: string) => void;
    onEnd?: () => void;
    onError?: () => void;
  } = {}
): void {
  const cleanText = text.replace(/[*#_`]/g, "").trim();
  if (!isSpeechSynthesisSupported() || !cleanText) {
    callbacks.onEnd?.();
    return;
  }

  window.speechSynthesis.cancel();

  const selection = pickPreferredIndianVoice(language);
  const utterance = new SpeechSynthesisUtterance(cleanText);
  utterance.lang = selection.lang;
  if (selection.voice) {
    utterance.voice = selection.voice;
  }
  utterance.rate = callbacks.rate ?? 0.95;
  utterance.pitch = 1.0;

  utterance.onstart = () => {
    callbacks.onStart?.(selection.label);
  };
  utterance.onend = () => {
    callbacks.onEnd?.();
  };
  utterance.onerror = () => {
    callbacks.onError?.();
  };

  window.speechSynthesis.speak(utterance);
}

export interface BrowserSpeechRecognitionEvent {
  results: {
    [index: number]: {
      [index: number]: {
        transcript: string;
      };
      isFinal: boolean;
    };
    length: number;
  };
}

export interface BrowserSpeechRecognition {
  lang: string;
  interimResults: boolean;
  maxAlternatives: number;
  continuous: boolean;
  onresult: ((event: BrowserSpeechRecognitionEvent) => void) | null;
  onerror: ((event: { error: string }) => void) | null;
  onend: (() => void) | null;
  start: () => void;
  stop: () => void;
  abort: () => void;
}

export function createSpeechRecognition(
  language: SupportedLanguage
): BrowserSpeechRecognition | null {
  if (typeof window === "undefined") return null;
  const win = window as unknown as {
    SpeechRecognition?: new () => BrowserSpeechRecognition;
    webkitSpeechRecognition?: new () => BrowserSpeechRecognition;
  };
  const Ctor = win.SpeechRecognition || win.webkitSpeechRecognition;
  if (!Ctor) return null;

  const recognition = new Ctor();
  recognition.lang = language === "english" ? "en-IN" : "hi-IN";
  recognition.interimResults = true;
  recognition.maxAlternatives = 1;
  recognition.continuous = false;
  return recognition;
}
