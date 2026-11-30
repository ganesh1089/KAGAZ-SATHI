import { useCallback, useEffect, useRef, useState } from "react";
import {
  HeartPulse,
  KeyRound,
  Mic,
  Shield,
  ShieldAlert,
  Square,
  UserRoundCheck,
  Volume2,
} from "lucide-react";
import type {
  DocumentAnalysis,
  FamilySosProfile,
  KeyPoolMeta,
  QAMessage,
  ScannedDocument,
  SupportedLanguage,
} from "./types";
import {
  renderDemoScenarioToDocument,
  type DemoScenarioId,
  type DemoScenarioMeta,
} from "./utils/canvasDemos";
import {
  countConfiguredContacts,
  loadSosProfile,
  saveSosProfile,
} from "./utils/sosStorage";
import { speakText, stopSpeaking } from "./utils/speech";
import { ScannerPanel, type InputTab } from "./components/ScannerPanel";
import { AnalysisPanel, AudioWaveBars } from "./components/AnalysisPanel";
import { FollowUpQA, type FollowUpQAHandle } from "./components/FollowUpQA";
import { SosContactsModal } from "./components/SosContactsModal";
import { EmergencyMode } from "./components/EmergencyMode";
import {
  CornerHeartbeatWatermark,
  HeroHeartbeatPulse,
} from "./components/HeartbeatVisual";

const LANGUAGE_OPTIONS: Array<{ id: SupportedLanguage; shortLabel: string; label: string }> = [
  { id: "hinglish", shortLabel: "Hinglish", label: "Hinglish" },
  { id: "hindi", shortLabel: "हिंदी", label: "हिंदी" },
  { id: "english", shortLabel: "English", label: "English" },
];

export default function App() {
  const [viewMode, setViewMode] = useState<"auditor" | "emergency">("auditor");
  const [sosProfile, setSosProfile] = useState<FamilySosProfile>(() => loadSosProfile());
  const [isSosModalOpen, setIsSosModalOpen] = useState(false);
  const [emergencyDemoDoc, setEmergencyDemoDoc] = useState<ScannedDocument | null>(null);

  const [activeTab, setActiveTab] = useState<InputTab>("demos");
  const [language, setLanguage] = useState<SupportedLanguage>("hinglish");
  const [currentDoc, setCurrentDoc] = useState<ScannedDocument | null>(null);
  const [activeDemoId, setActiveDemoId] = useState<DemoScenarioId | null>(null);

  const [analysis, setAnalysis] = useState<DocumentAnalysis | null>(null);
  const [analyzedLanguage, setAnalyzedLanguage] = useState<SupportedLanguage | null>(null);
  const [isAnalyzing, setIsAnalyzing] = useState(false);
  const [elapsedSeconds, setElapsedSeconds] = useState(0);
  const [lastLatencySec, setLastLatencySec] = useState<number | null>(null);
  const [error, setError] = useState<string | null>(null);

  const [autoSpeak, setAutoSpeak] = useState(true);
  const [isSpeakingSummary, setIsSpeakingSummary] = useState(false);
  const [speakingStepIndex, setSpeakingStepIndex] = useState<number | null>(null);
  const [activeVoiceLabel, setActiveVoiceLabel] = useState<string | null>(null);

  const [qaMessages, setQaMessages] = useState<QAMessage[]>([]);
  const [isAsking, setIsAsking] = useState(false);
  const [speakingMessageId, setSpeakingMessageId] = useState<string | null>(null);

  const [keyPoolMeta, setKeyPoolMeta] = useState<KeyPoolMeta>({
    activeSlot: 1,
    poolSize: 1,
    autoSwitchReady: true,
  });

  const resultsRef = useRef<HTMLDivElement | null>(null);
  const qaRef = useRef<FollowUpQAHandle | null>(null);
  const autoSpeakRef = useRef(autoSpeak);

  useEffect(() => {
    autoSpeakRef.current = autoSpeak;
  }, [autoSpeak]);

  useEffect(() => {
    if (!isAnalyzing) return;
    const startedAt = performance.now();
    setElapsedSeconds(0);
    const id = window.setInterval(() => {
      setElapsedSeconds((performance.now() - startedAt) / 1000);
    }, 80);
    return () => window.clearInterval(id);
  }, [isAnalyzing]);

  useEffect(() => {
    if (typeof window !== "undefined" && "speechSynthesis" in window) {
      window.speechSynthesis.getVoices();
    }

    fetch("/api/health")
      .then((res) => (res.ok ? res.json() : null))
      .then((data) => {
        if (data?.keyPool) {
          setKeyPoolMeta(data.keyPool);
        }
      })
      .catch(() => {
        // Non-fatal
      });

    return () => {
      stopSpeaking();
    };
  }, []);

  const handleSaveSosProfile = (updated: FamilySosProfile) => {
    setSosProfile(updated);
    saveSosProfile(updated);
  };

  const speakSummary = useCallback(
    (summaryText: string, targetLanguage: SupportedLanguage, slow = false) => {
      setSpeakingMessageId(null);
      setSpeakingStepIndex(null);
      speakText(summaryText, targetLanguage, {
        rate: slow ? 0.84 : 0.95,
        onStart: (voiceLabel) => {
          setIsSpeakingSummary(true);
          setActiveVoiceLabel(voiceLabel);
        },
        onEnd: () => setIsSpeakingSummary(false),
        onError: () => setIsSpeakingSummary(false),
      });
    },
    []
  );

  const analyzeDocument = useCallback(
    async (doc: ScannedDocument, targetLanguage: SupportedLanguage) => {
      stopSpeaking();
      setIsSpeakingSummary(false);
      setSpeakingStepIndex(null);
      setSpeakingMessageId(null);
      setIsAnalyzing(true);
      setLastLatencySec(null);
      setError(null);
      setQaMessages([]);

      const clientStart = performance.now();

      try {
        const response = await fetch("/api/analyze", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            mimeType: doc.mimeType,
            data: doc.base64Data,
            language: targetLanguage,
            hint: doc.analysisHint,
          }),
        });

        const payload = await response.json().catch(() => ({}));
        if (payload.keyMeta) {
          setKeyPoolMeta({ ...payload.keyMeta, autoSwitchReady: true });
        }

        if (!response.ok || !payload.analysis) {
          throw new Error(
            payload.error || "Could not analyze this paper. Please try again."
          );
        }

        const result = payload.analysis as DocumentAnalysis;
        const durationSec = (performance.now() - clientStart) / 1000;
        setLastLatencySec(durationSec);
        setAnalysis(result);
        setAnalyzedLanguage(targetLanguage);

        if (autoSpeakRef.current && result.spoken_summary) {
          const isForm = result.document_type === "BLANK_FORM_GUIDE";
          window.setTimeout(() => {
            speakSummary(result.spoken_summary, targetLanguage, isForm);
          }, 180);
        }

        if (window.innerWidth < 1024) {
          window.setTimeout(() => {
            resultsRef.current?.scrollIntoView({ behavior: "smooth", block: "start" });
          }, 140);
        }
      } catch (err: unknown) {
        setError(
          err instanceof Error
            ? err.message
            : "Something went wrong while analyzing this document."
        );
      } finally {
        setIsAnalyzing(false);
      }
    },
    [speakSummary]
  );

  const handleDocumentReady = useCallback(
    (doc: ScannedDocument) => {
      setViewMode("auditor");
      setActiveDemoId(null);
      setCurrentDoc(doc);
      void analyzeDocument(doc, language);
    },
    [analyzeDocument, language]
  );

  const handleRunDemo = useCallback(
    (demo: DemoScenarioMeta) => {
      if (isAnalyzing) return;
      try {
        const renderedDoc = renderDemoScenarioToDocument(demo.id);
        if (demo.id === "emergency-triage") {
          stopSpeaking();
          setIsSpeakingSummary(false);
          setEmergencyDemoDoc(renderedDoc);
          setViewMode("emergency");
          window.scrollTo({ top: 0, behavior: "smooth" });
          return;
        }

        setViewMode("auditor");
        setActiveDemoId(demo.id);
        setActiveTab("demos");
        setCurrentDoc(renderedDoc);
        void analyzeDocument(renderedDoc, language);
      } catch (err: unknown) {
        setError(
          err instanceof Error ? err.message : `Could not render ${demo.title}.`
        );
      }
    },
    [analyzeDocument, isAnalyzing, language]
  );

  const handleToggleSpeakSummary = () => {
    if (!analysis?.spoken_summary) return;
    if (isSpeakingSummary) {
      stopSpeaking();
      setIsSpeakingSummary(false);
      return;
    }
    const isForm = analysis.document_type === "BLANK_FORM_GUIDE";
    speakSummary(analysis.spoken_summary, analyzedLanguage || language, isForm);
  };

  const handleSpeakFormStep = useCallback(
    (
      step: NonNullable<DocumentAnalysis["form_filling_steps"]>[number],
      stepIndex: number
    ) => {
      if (speakingStepIndex === stepIndex) {
        stopSpeaking();
        setSpeakingStepIndex(null);
        return;
      }
      setIsSpeakingSummary(false);
      setSpeakingMessageId(null);
      const targetLang = analyzedLanguage || language;
      const prefix = `Step ${stepIndex + 1}. ${step.field_label_on_paper}. `;
      const exampleTail =
        step.example_value && step.action_type === "WRITE"
          ? targetLang === "english"
            ? ` Example: ${step.example_value}.`
            : ` Udaharan: ${step.example_value}.`
          : "";

      speakText(`${prefix}${step.simple_desi_instruction}${exampleTail}`, targetLang, {
        rate: 0.84,
        onStart: (voiceLabel) => {
          setSpeakingStepIndex(stepIndex);
          setActiveVoiceLabel(voiceLabel);
        },
        onEnd: () => setSpeakingStepIndex(null),
        onError: () => setSpeakingStepIndex(null),
      });
    },
    [analyzedLanguage, language, speakingStepIndex]
  );

  const handleSpeakAllFormSteps = useCallback(
    (steps: NonNullable<DocumentAnalysis["form_filling_steps"]>) => {
      if (!steps.length) return;
      if (isSpeakingSummary) {
        stopSpeaking();
        setIsSpeakingSummary(false);
        return;
      }
      const targetLang = analyzedLanguage || language;
      const script = steps
        .map(
          (step, idx) =>
            `Step ${idx + 1}. ${step.field_label_on_paper}. ${step.simple_desi_instruction}.`
        )
        .join(" ");
      speakSummary(script, targetLang, true);
    },
    [analyzedLanguage, isSpeakingSummary, language, speakSummary]
  );

  const handleSpeakMessage = useCallback(
    (msg: QAMessage) => {
      if (speakingMessageId === msg.id) {
        stopSpeaking();
        setSpeakingMessageId(null);
        return;
      }
      setIsSpeakingSummary(false);
      setSpeakingStepIndex(null);
      speakText(msg.spokenText || msg.text, language, {
        onStart: () => setSpeakingMessageId(msg.id),
        onEnd: () => setSpeakingMessageId(null),
        onError: () => setSpeakingMessageId(null),
      });
    },
    [language, speakingMessageId]
  );

  const handleAskQuestion = async (questionText: string, autoSpeakReply: boolean) => {
    if (!currentDoc || !analysis || isAsking) return;

    const userMsg: QAMessage = {
      id: `q-${Date.now()}`,
      role: "user",
      text: questionText,
      timestamp: new Date().toLocaleTimeString("en-IN", {
        hour: "2-digit",
        minute: "2-digit",
      }),
    };

    setQaMessages((prev) => [...prev, userMsg]);
    setIsAsking(true);

    try {
      const response = await fetch("/api/followup", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          mimeType: currentDoc.mimeType,
          data: currentDoc.base64Data,
          language,
          previousAnalysis: analysis,
          history: qaMessages.map((m) => ({ role: m.role, text: m.text })),
          question: questionText,
        }),
      });

      const payload = await response.json().catch(() => ({}));
      if (payload.keyMeta) {
        setKeyPoolMeta({ ...payload.keyMeta, autoSwitchReady: true });
      }

      if (!response.ok || !payload.answer) {
        throw new Error(
          payload.error || "Could not answer right now. Please try again."
        );
      }

      const assistantMsg: QAMessage = {
        id: `a-${Date.now() + 1}`,
        role: "assistant",
        text: payload.answer,
        spokenText: payload.spoken_answer || payload.answer,
        timestamp: new Date().toLocaleTimeString("en-IN", {
          hour: "2-digit",
          minute: "2-digit",
        }),
      };

      setQaMessages((prev) => [...prev, assistantMsg]);

      if (autoSpeakReply) {
        setIsSpeakingSummary(false);
        setSpeakingStepIndex(null);
        speakText(assistantMsg.spokenText || assistantMsg.text, language, {
          onStart: () => setSpeakingMessageId(assistantMsg.id),
          onEnd: () => setSpeakingMessageId(null),
          onError: () => setSpeakingMessageId(null),
        });
      }
    } catch (err: unknown) {
      const errMsg =
        err instanceof Error ? err.message : "Could not reach Gemini right now.";
      setQaMessages((prev) => [
        ...prev,
        {
          id: `err-${Date.now() + 1}`,
          role: "assistant",
          text: errMsg,
          timestamp: new Date().toLocaleTimeString("en-IN", {
            hour: "2-digit",
            minute: "2-digit",
          }),
        },
      ]);
    } finally {
      setIsAsking(false);
    }
  };

  const configuredSosCount = countConfiguredContacts(sosProfile);
  const isAnyAudioPlaying =
    isSpeakingSummary || speakingMessageId !== null || speakingStepIndex !== null;
  const keyPoolLabel =
    keyPoolMeta.poolSize > 1
      ? `Key #${keyPoolMeta.activeSlot} / ${keyPoolMeta.poolSize} · Auto-Switch Ready`
      : `Key #${Math.max(1, keyPoolMeta.activeSlot)} · Failover Ready`;

  return (
    <div className="relative min-h-screen flex flex-col text-[#0F172A] pb-20 overflow-x-clip">
      {/* Soft Floating Mesh Radial Blobs (Light Healthcare Atmosphere) */}
      <div aria-hidden="true" className="pointer-events-none fixed inset-0 -z-10 overflow-hidden">
        <div className="absolute -top-28 -left-24 w-[440px] h-[440px] rounded-full bg-sky-200/45 blur-3xl" />
        <div className="absolute top-1/4 -right-24 w-[420px] h-[420px] rounded-full bg-teal-200/40 blur-3xl" />
        <div className="absolute -bottom-32 left-1/3 w-[520px] h-[380px] rounded-full bg-blue-100/60 blur-3xl" />
      </div>

      {/* Subtle Corner Animated Heartbeat Watermark */}
      <CornerHeartbeatWatermark />

      {/* Top Floating Glass Navbar */}
      <header className="sticky top-0 z-30 glass-navbar">
        <div className="mx-auto flex h-16 max-w-7xl items-center justify-between gap-4 px-4 sm:px-6 lg:px-8">
          {/* Zone 1: 3D Floating Animated Medical Shield + Brand Title */}
          <button
            type="button"
            onClick={() => setViewMode("auditor")}
            className="inline-flex items-center gap-2.5 text-lg font-extrabold tracking-tight text-[#0F172A] whitespace-nowrap shrink-0 focus-visible:outline-2 focus-visible:outline-teal-600 rounded-xl"
          >
            <span className="animate-float-shield w-9 h-9 rounded-2xl bg-gradient-to-br from-teal-500 via-teal-600 to-blue-600 text-white flex items-center justify-center shadow-[0_8px_18px_-4px_rgba(13,148,136,0.48),inset_0_1px_1px_rgba(255,255,255,0.4)] shrink-0">
              <Shield className="h-5 w-5" aria-hidden="true" />
            </span>
            <span>Kagaz-Sathi</span>
          </button>

          {/* Zone 2: Clean Segmented Language Pills (Desktop) */}
          <div
            role="group"
            aria-label="Language selection"
            className="hidden md:inline-flex items-center gap-1 p-1 rounded-full bg-slate-100/95 border border-slate-200/90 shadow-inner"
          >
            {LANGUAGE_OPTIONS.map((opt) => {
              const active = language === opt.id;
              return (
                <button
                  key={opt.id}
                  type="button"
                  aria-pressed={active}
                  onClick={() => setLanguage(opt.id)}
                  className={`min-h-[36px] px-4 py-1.5 rounded-full text-xs sm:text-sm font-bold transition-all whitespace-nowrap shrink-0 focus-visible:outline-2 focus-visible:outline-teal-600 ${
                    active
                      ? "bg-white text-teal-700 shadow-sm border border-teal-100"
                      : "text-slate-600 hover:text-[#0F172A]"
                  }`}
                >
                  {opt.label}
                </button>
              );
            })}
          </div>

          {/* Zone 3: Compact SOS Contacts (2/2) + Pulsing Soft Red Halo Emergency SOS Button */}
          <div className="flex items-center gap-2.5 shrink-0">
            <button
              type="button"
              onClick={() => setIsSosModalOpen(true)}
              className="btn-3d-white min-h-[40px] px-3.5 py-2 rounded-full font-bold text-xs sm:text-sm inline-flex items-center gap-1.5 whitespace-nowrap shrink-0 focus-visible:outline-2 focus-visible:outline-teal-600"
            >
              <UserRoundCheck className="w-4 h-4 text-teal-600 shrink-0" aria-hidden="true" />
              <span className="hidden sm:inline">SOS Contacts</span>
              <span className="font-mono text-xs font-extrabold text-teal-700 tabular-nums">
                ({configuredSosCount}/2)
              </span>
            </button>

            <div className="relative inline-flex shrink-0">
              {viewMode !== "emergency" && (
                <span
                  aria-hidden="true"
                  className="pointer-events-none absolute inset-0 rounded-full bg-red-500/45 animate-sos-halo"
                />
              )}
              <button
                type="button"
                onClick={() => {
                  stopSpeaking();
                  setIsSpeakingSummary(false);
                  setViewMode((prev) => (prev === "emergency" ? "auditor" : "emergency"));
                  window.scrollTo({ top: 0, behavior: "smooth" });
                }}
                className={`relative min-h-[40px] px-4 py-2 rounded-full font-extrabold text-xs sm:text-sm inline-flex items-center gap-1.5 whitespace-nowrap shrink-0 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-red-500 ${
                  viewMode === "emergency" ? "btn-3d-teal" : "btn-3d-red"
                }`}
              >
                {viewMode === "emergency" ? (
                  <>
                    <Shield className="w-4 h-4 shrink-0" aria-hidden="true" />
                    <span>Auditor Mode</span>
                  </>
                ) : (
                  <>
                    <ShieldAlert className="w-4 h-4 shrink-0" aria-hidden="true" />
                    <span>Emergency SOS</span>
                  </>
                )}
              </button>
            </div>
          </div>
        </div>
      </header>

      <main className="mx-auto w-full max-w-7xl flex-1 px-4 py-6 sm:px-6 sm:py-8 lg:px-8">
        {viewMode === "emergency" ? (
          <EmergencyMode
            profile={sosProfile}
            language={language}
            autoSpeak={autoSpeak}
            initialDemoDoc={emergencyDemoDoc}
            onExit={() => setViewMode("auditor")}
            onOpenContactsModal={() => setIsSosModalOpen(true)}
            onKeyPoolUpdate={(meta) => setKeyPoolMeta(meta)}
          />
        ) : (
          <>
            {/* Compact Hero Intro + Live Animated Heartbeat Pulse + Mobile Language Selector */}
            <div className="flex flex-col gap-4 pb-6 lg:flex-row lg:items-center lg:justify-between">
              <div className="max-w-2xl space-y-1.5">
                <h1 className="text-2xl sm:text-3xl lg:text-[34px] font-extrabold text-[#0F172A] tracking-tight leading-tight">
                  AI Health, Document &amp; Emergency Co-Pilot
                </h1>
                <p className="text-sm sm:text-base text-[#334155] leading-relaxed">
                  Verify medicine salts in seconds, catch duplicate overdose &amp; hospital bill overcharges, fill English forms line-by-line, and trigger 1-touch 108/GPS Emergency SOS.
                </p>
              </div>

              <HeroHeartbeatPulse />

              {/* Mobile Language Selector */}
              <div
                role="group"
                aria-label="Language selection mobile"
                className="inline-flex md:hidden items-center gap-1 p-1 rounded-full bg-white/85 border border-slate-200 shadow-xs self-start"
              >
                {LANGUAGE_OPTIONS.map((opt) => {
                  const active = language === opt.id;
                  return (
                    <button
                      key={opt.id}
                      type="button"
                      aria-pressed={active}
                      onClick={() => setLanguage(opt.id)}
                      className={`min-h-[38px] px-3.5 py-1.5 rounded-full text-xs font-bold transition-all whitespace-nowrap shrink-0 ${
                        active
                          ? "bg-teal-600 text-white shadow-xs"
                          : "text-slate-600 hover:text-[#0F172A]"
                      }`}
                    >
                      {opt.shortLabel}
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Responsive 2-Column Desktop Workspace */}
            <div className="grid grid-cols-1 gap-7 lg:grid-cols-12 lg:items-start">
              {/* Left Column: Center Scanner & 5-Demo 3D Deck */}
              <div className="lg:col-span-5">
                <ScannerPanel
                  activeTab={activeTab}
                  onTabChange={setActiveTab}
                  currentDoc={currentDoc}
                  isAnalyzing={isAnalyzing}
                  activeDemoId={activeDemoId}
                  onDocumentReady={handleDocumentReady}
                  onRunDemo={handleRunDemo}
                />
              </div>

              {/* Right Column: Structured Results Stage */}
              <div ref={resultsRef} className="lg:col-span-7 space-y-6">
                <AnalysisPanel
                  analysis={analysis}
                  analyzedLanguage={analyzedLanguage}
                  selectedLanguage={language}
                  isAnalyzing={isAnalyzing}
                  elapsedSeconds={elapsedSeconds}
                  lastLatencySec={lastLatencySec}
                  error={error}
                  isSpeaking={isSpeakingSummary}
                  speakingStepIndex={speakingStepIndex}
                  activeVoiceLabel={activeVoiceLabel}
                  autoSpeak={autoSpeak}
                  onToggleAutoSpeak={() => setAutoSpeak((prev) => !prev)}
                  onToggleSpeak={handleToggleSpeakSummary}
                  onSpeakFormStep={handleSpeakFormStep}
                  onSpeakAllFormSteps={handleSpeakAllFormSteps}
                  onRetry={() => {
                    if (currentDoc) {
                      void analyzeDocument(currentDoc, language);
                    }
                  }}
                  onReanalyzeInLanguage={() => {
                    if (currentDoc) {
                      void analyzeDocument(currentDoc, language);
                    }
                  }}
                  onRunDemo={handleRunDemo}
                />

                {analysis && currentDoc && !isAnalyzing && (
                  <FollowUpQA
                    ref={qaRef}
                    analysis={analysis}
                    language={language}
                    messages={qaMessages}
                    isAsking={isAsking}
                    speakingMessageId={speakingMessageId}
                    onAskQuestion={handleAskQuestion}
                    onSpeakMessage={handleSpeakMessage}
                  />
                )}
              </div>
            </div>
          </>
        )}
      </main>

      {/* Family SOS & ICE Contacts Modal */}
      <SosContactsModal
        isOpen={isSosModalOpen}
        profile={sosProfile}
        onSave={handleSaveSosProfile}
        onClose={() => setIsSosModalOpen(false)}
      />

      {/* Sticky Glass Voice & Mic Q&A Bar */}
      <div className="fixed bottom-0 inset-x-0 z-30 glass-bottom-bar">
        <div className="mx-auto flex h-15 max-w-7xl items-center justify-between gap-3 px-4 sm:px-6 lg:px-8">
          <div className="flex items-center gap-2.5 min-w-0">
            {viewMode === "auditor" ? (
              <>
                <button
                  type="button"
                  disabled={!analysis?.spoken_summary}
                  onClick={() => {
                    if (isAnyAudioPlaying) {
                      stopSpeaking();
                      setIsSpeakingSummary(false);
                      setSpeakingStepIndex(null);
                      setSpeakingMessageId(null);
                    } else {
                      handleToggleSpeakSummary();
                    }
                  }}
                  className={`min-h-[40px] px-4 py-1.5 rounded-full text-xs sm:text-sm font-bold inline-flex items-center gap-2 whitespace-nowrap shrink-0 disabled:opacity-40 ${
                    isAnyAudioPlaying ? "btn-3d-amber" : "btn-3d-white"
                  }`}
                >
                  {isAnyAudioPlaying ? (
                    <>
                      <Square className="w-3.5 h-3.5 fill-current shrink-0" aria-hidden="true" />
                      <span>Stop</span>
                      <AudioWaveBars active />
                    </>
                  ) : (
                    <>
                      <Volume2 className="w-4 h-4 text-teal-600 shrink-0" aria-hidden="true" />
                      <span>Replay Voice</span>
                    </>
                  )}
                </button>

                <button
                  type="button"
                  disabled={!analysis || isAnalyzing}
                  onClick={() => qaRef.current?.triggerVoiceQuestion()}
                  className="btn-3d-teal min-h-[40px] px-4 py-1.5 rounded-full disabled:opacity-45 text-xs sm:text-sm font-bold inline-flex items-center gap-1.5 whitespace-nowrap shrink-0"
                >
                  <Mic className="w-4 h-4 shrink-0" aria-hidden="true" />
                  <span className="hidden sm:inline">Bol Kar Puchein</span>
                  <span className="sm:hidden">Voice Q&amp;A</span>
                </button>
              </>
            ) : (
              <a
                href="tel:108"
                className="btn-3d-red min-h-[40px] px-4 py-1.5 rounded-full text-xs sm:text-sm font-extrabold inline-flex items-center gap-1.5 whitespace-nowrap shrink-0"
              >
                <HeartPulse className="w-4 h-4 shrink-0" aria-hidden="true" />
                <span>Call 108 Ambulance</span>
              </a>
            )}
          </div>

          <div className="flex items-center gap-1.5 text-xs text-slate-600 truncate">
            <KeyRound className="w-3.5 h-3.5 text-teal-600 shrink-0 hidden sm:block" aria-hidden="true" />
            <span className="font-mono font-semibold tabular-nums truncate">{keyPoolLabel}</span>
          </div>
        </div>
      </div>
    </div>
  );
}
