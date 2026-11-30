import React, { useEffect, useImperativeHandle, useRef, useState } from "react";
import { Mic, MicOff, Send, Square, Volume2 } from "lucide-react";
import type { DocumentAnalysis, QAMessage, SupportedLanguage } from "../types";
import {
  createSpeechRecognition,
  type BrowserSpeechRecognition,
} from "../utils/speech";

export interface FollowUpQAHandle {
  triggerVoiceQuestion: () => void;
}

interface FollowUpQAProps {
  analysis: DocumentAnalysis;
  language: SupportedLanguage;
  messages: QAMessage[];
  isAsking: boolean;
  speakingMessageId: string | null;
  onAskQuestion: (question: string, autoSpeakReply: boolean) => Promise<void>;
  onSpeakMessage: (message: QAMessage) => void;
}

function getStarterPrompts(
  docType: DocumentAnalysis["document_type"],
  language: SupportedLanguage
): string[] {
  if (docType === "BLANK_FORM_GUIDE") {
    if (language === "hindi") {
      return [
        "कौन से बॉक्स खाली छोड़ने हैं?",
        "क्या मुझे हाई-रिस्क चार्ज वाले बॉक्स पर टिक करना चाहिए?",
        "इस फॉर्म के साथ कौन से कागज़ लगाने होंगे?",
      ];
    }
    if (language === "english") {
      return [
        "Which boxes should I leave blank for staff?",
        "Should I tick the high-risk charges consent box?",
        "What ID proofs should I keep ready with this form?",
      ];
    }
    return [
      "Kaun-kaun se box khali chhodne hain?",
      "Kya mujhe high-risk charges wale box par tick karna chahiye?",
      "Is form ke saath kaun se papers lagane honge?",
    ];
  }

  if (docType === "HOSPITAL_OR_RETAIL_BILL") {
    if (language === "hindi") {
      return [
        "इस बिल में कितना पैसा बच सकता है?",
        "बिलिंग डेस्क पर मुझे क्या बोलना चाहिए?",
        "कौन से चार्ज दोबारा लगाए गए हैं?",
      ];
    }
    if (language === "english") {
      return [
        "How much money can I save on this bill?",
        "What should I tell the hospital billing desk?",
        "Which charges are duplicated or inflated?",
      ];
    }
    return [
      "Is bill mein kitna paisa bach sakta hai?",
      "Billing desk par mujhe kya bolna chahiye?",
      "Kaun-kaun se charge double lagaye gaye hain?",
    ];
  }

  if (docType === "LEGAL_DOCUMENT") {
    if (language === "hindi") {
      return [
        "क्या मुझे इस कागज़ पर साइन करना चाहिए?",
        "सबसे बड़ा छिपा हुआ नुकसान क्या है?",
      ];
    }
    if (language === "english") {
      return [
        "Should I sign this document?",
        "What is the biggest hidden financial risk here?",
      ];
    }
    return [
      "Kya mujhe is paper par sign karna chahiye?",
      "Isme sabse bada hidden nuksan kya hai?",
    ];
  }

  if (language === "hindi") {
    return [
      "क्या यह खाली पेट ले सकते हैं?",
      "क्या इससे नींद या चक्कर आ सकते हैं?",
      "दोनों दवाइयों के बीच कितना गैप रखना चाहिए?",
    ];
  }
  if (language === "english") {
    return [
      "Can I take this on an empty stomach?",
      "Will this cause drowsiness or acidity?",
      "How many hours gap should I keep between doses?",
    ];
  }
  return [
    "Kya yeh khali pet le sakte hain?",
    "Kya isse neend ya gas/acidity ho sakti hai?",
    "Dono dawai ek saath lena safe hai ya gap rakhna chahiye?",
  ];
}

export const FollowUpQA = React.forwardRef<FollowUpQAHandle, FollowUpQAProps>(
  function FollowUpQA(
    {
      analysis,
      language,
      messages,
      isAsking,
      speakingMessageId,
      onAskQuestion,
      onSpeakMessage,
    },
    ref
  ) {
    const [input, setInput] = useState("");
    const [isListening, setIsListening] = useState(false);
    const [micError, setMicError] = useState<string | null>(null);

    const recognitionRef = useRef<BrowserSpeechRecognition | null>(null);
    const sectionRef = useRef<HTMLElement | null>(null);
    const endOfMessagesRef = useRef<HTMLDivElement | null>(null);
    const transcriptBufferRef = useRef<string>("");

    useEffect(() => {
      endOfMessagesRef.current?.scrollIntoView({ behavior: "smooth", block: "nearest" });
    }, [messages, isAsking]);

    useEffect(() => {
      return () => {
        recognitionRef.current?.abort();
      };
    }, []);

    const startOrStopMic = () => {
      setMicError(null);
      if (isListening) {
        recognitionRef.current?.stop();
        setIsListening(false);
        return;
      }

      const recognition = createSpeechRecognition(language);
      if (!recognition) {
        setMicError(
          "Voice microphone input is not available in this browser. Please type your question below."
        );
        return;
      }

      transcriptBufferRef.current = "";
      recognitionRef.current = recognition;

      recognition.onresult = (event) => {
        let transcript = "";
        let hasFinal = false;
        for (let i = 0; i < event.results.length; i++) {
          transcript += event.results[i][0].transcript;
          if (event.results[i].isFinal) {
            hasFinal = true;
          }
        }
        const cleaned = transcript.trim();
        transcriptBufferRef.current = cleaned;
        setInput(cleaned);

        if (hasFinal && cleaned) {
          setIsListening(false);
          setInput("");
          void onAskQuestion(cleaned, true);
        }
      };

      recognition.onerror = (event) => {
        if (event.error === "not-allowed" || event.error === "service-not-allowed") {
          setMicError(
            "Microphone permission was denied. Allow mic access or type your question."
          );
        } else if (event.error === "no-speech") {
          setMicError("Koi aawaz nahi sunai di. Dubara mic dabakar bolein.");
        } else if (event.error !== "aborted") {
          setMicError("Voice could not be captured clearly. Try speaking again or type below.");
        }
        setIsListening(false);
      };

      recognition.onend = () => {
        setIsListening(false);
      };

      try {
        recognition.start();
        setIsListening(true);
      } catch {
        setMicError("Could not start microphone right now.");
        setIsListening(false);
      }
    };

    useImperativeHandle(ref, () => ({
      triggerVoiceQuestion: () => {
        sectionRef.current?.scrollIntoView({ behavior: "smooth", block: "center" });
        window.setTimeout(() => {
          startOrStopMic();
        }, 250);
      },
    }));

    const handleSubmit = async (e: React.FormEvent) => {
      e.preventDefault();
      const trimmed = input.trim();
      if (!trimmed || isAsking) return;
      setInput("");
      setMicError(null);
      await onAskQuestion(trimmed, true);
    };

    const starters = getStarterPrompts(analysis.document_type, language);

    return (
      <section
        id="voice-qa"
        ref={sectionRef}
        aria-label="Bol Kar Sawal Puchein — Voice & Text Follow-Up Q&A"
        className="glass-card-3d rounded-3xl p-5 sm:p-6 space-y-4 animate-fade-in-up stagger-4"
      >
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="space-y-0.5">
            <h3 className="text-lg font-extrabold text-[#0F172A]">
              Sawal Puchein (Voice &amp; Text Q&amp;A)
            </h3>
            <p className="text-xs sm:text-sm text-slate-600">
              Your scanned medicine / bill stays in memory — replies are also spoken aloud
            </p>
          </div>

          <button
            type="button"
            disabled={isAsking}
            onClick={startOrStopMic}
            className={`min-h-[44px] px-5 py-2 rounded-full font-bold text-sm inline-flex items-center gap-2 whitespace-nowrap shrink-0 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-teal-600 disabled:opacity-50 ${
              isListening ? "btn-3d-red" : "btn-3d-blue"
            }`}
          >
            {isListening ? (
              <>
                <MicOff className="w-4 h-4 shrink-0" aria-hidden="true" />
                <span>Listening… Tap to Stop</span>
              </>
            ) : (
              <>
                <Mic className="w-4 h-4 shrink-0" aria-hidden="true" />
                <span>Bol Kar Sawal Puchein</span>
              </>
            )}
          </button>
        </div>

        {/* Starter Question Buttons */}
        <div className="flex flex-wrap gap-2">
          {starters.map((prompt) => (
            <button
              key={prompt}
              type="button"
              disabled={isAsking}
              onClick={() => void onAskQuestion(prompt, true)}
              className="btn-3d-white min-h-[40px] px-4 py-2 rounded-2xl text-xs sm:text-sm text-[#334155] font-semibold text-left disabled:opacity-50"
            >
              {prompt}
            </button>
          ))}
        </div>

        {/* Conversation History */}
        {messages.length > 0 && (
          <div className="space-y-3 pt-4 border-t border-slate-200/80 max-h-80 overflow-y-auto pr-1">
            {messages.map((msg) => {
              const isUser = msg.role === "user";
              const isSpeakingThis = speakingMessageId === msg.id;
              return (
                <div
                  key={msg.id}
                  className={`flex ${isUser ? "justify-end" : "justify-start"} animate-fade-in-up`}
                >
                  <div
                    className={`max-w-[92%] rounded-2xl px-4 py-3 text-sm sm:text-base leading-relaxed shadow-xs ${
                      isUser
                        ? "bg-gradient-to-br from-teal-600 to-teal-700 text-white font-semibold"
                        : "bg-slate-50 border border-slate-200 text-[#0F172A]"
                    }`}
                  >
                    <p>{msg.text}</p>
                    {!isUser && (
                      <div className="mt-2.5 pt-2 border-t border-slate-200/80 flex items-center justify-between gap-3">
                        <span className="text-xs text-slate-500 font-mono tabular-nums">
                          {msg.timestamp}
                        </span>
                        <button
                          type="button"
                          onClick={() => onSpeakMessage(msg)}
                          className="min-h-[36px] px-3 py-1 rounded-full bg-white hover:bg-teal-50 border border-slate-200 text-teal-700 text-xs font-bold inline-flex items-center gap-1.5 transition-colors whitespace-nowrap shadow-2xs"
                        >
                          {isSpeakingThis ? (
                            <>
                              <Square className="w-3 h-3 fill-current" aria-hidden="true" />
                              <span>Stop</span>
                            </>
                          ) : (
                            <>
                              <Volume2 className="w-3.5 h-3.5" aria-hidden="true" />
                              <span>Suniye</span>
                            </>
                          )}
                        </button>
                      </div>
                    )}
                  </div>
                </div>
              );
            })}

            {isAsking && (
              <div className="flex justify-start">
                <div className="rounded-2xl px-4 py-3 bg-teal-50 border border-teal-200 text-sm font-semibold text-teal-800">
                  Kagaz-Sathi is checking the paper to answer…
                </div>
              </div>
            )}
            <div ref={endOfMessagesRef} />
          </div>
        )}

        {/* Text Input Fallback Bar */}
        <form onSubmit={handleSubmit} className="flex items-center gap-2.5 pt-1">
          <input
            type="text"
            value={input}
            onChange={(e) => setInput(e.target.value)}
            placeholder={
              isListening
                ? "Listening… speak in Hindi, Hinglish, or English"
                : 'Type or tap mic: "Kya yeh khali pet le sakte hain?"'
            }
            className="flex-1 min-h-[48px] px-4 rounded-2xl bg-white/95 border border-slate-300 focus:border-teal-600 focus:ring-2 focus:ring-teal-500/20 text-sm sm:text-base text-[#0F172A] placeholder:text-slate-400 focus:outline-none shadow-2xs"
          />

          <button
            type="submit"
            disabled={!input.trim() || isAsking}
            aria-label="Send question"
            className="btn-3d-teal min-h-[48px] px-5 rounded-full disabled:opacity-45 font-bold text-sm inline-flex items-center gap-2 shrink-0 whitespace-nowrap"
          >
            <Send className="w-4 h-4" aria-hidden="true" />
            <span className="hidden sm:inline">Ask</span>
          </button>
        </form>

        {micError && (
          <p role="alert" className="text-xs font-medium text-amber-800 bg-amber-50 border border-amber-200 rounded-xl px-3 py-2">
            {micError}
          </p>
        )}
      </section>
    );
  }
);
