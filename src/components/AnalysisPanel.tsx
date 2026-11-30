import React, { useEffect, useState } from "react";
import {
  AlertOctagon,
  AlertTriangle,
  Check,
  CheckCircle2,
  CheckSquare,
  ChevronDown,
  ClipboardList,
  ClipboardPen,
  ExternalLink,
  FastForward,
  FileSignature,
  Globe,
  Languages,
  PenLine,
  Pill,
  RotateCcw,
  SearchCheck,
  ShieldAlert,
  ShieldCheck,
  Square,
  Stethoscope,
  Timer,
  Volume2,
  Zap,
} from "lucide-react";
import type {
  DocumentAnalysis,
  DocumentType,
  FormActionType,
  FormFillingStep,
  SafetyStatus,
  SupportedLanguage,
} from "../types";
import { DEMO_SCENARIOS, type DemoScenarioMeta } from "../utils/canvasDemos";

interface AnalysisPanelProps {
  analysis: DocumentAnalysis | null;
  analyzedLanguage: SupportedLanguage | null;
  selectedLanguage: SupportedLanguage;
  isAnalyzing: boolean;
  elapsedSeconds: number;
  lastLatencySec: number | null;
  error: string | null;
  isSpeaking: boolean;
  speakingStepIndex: number | null;
  activeVoiceLabel: string | null;
  autoSpeak: boolean;
  onToggleAutoSpeak: () => void;
  onToggleSpeak: () => void;
  onSpeakFormStep: (step: FormFillingStep, stepIndex: number) => void;
  onSpeakAllFormSteps: (steps: FormFillingStep[]) => void;
  onRetry: () => void;
  onReanalyzeInLanguage: () => void;
  onRunDemo: (demo: DemoScenarioMeta) => void;
}

const LANGUAGE_NAMES: Record<SupportedLanguage, string> = {
  hinglish: "Desi Hinglish",
  hindi: "Shuddh Hindi (हिंदी)",
  english: "Simple English",
};

const DOC_TYPE_LABELS: Record<DocumentType, string> = {
  MEDICINE_SINGLE: "Single Medicine Strip",
  MEDICINE_COMBINATION: "Medicine Combination Audit",
  HOSPITAL_OR_RETAIL_BILL: "Hospital / Retail Bill Audit",
  LEGAL_DOCUMENT: "Legal Document Audit",
  BLANK_FORM_GUIDE: "Blank Form Filling Guide",
};

const SAFETY_META: Record<
  SafetyStatus,
  {
    label: string;
    bannerClass: string;
    badgeClass: string;
    icon: React.FC<{ className?: string }>;
    isDanger: boolean;
  }
> = {
  SAFE: {
    label: "SAFE — CLEAR TO PROCEED",
    bannerClass:
      "bg-gradient-to-br from-emerald-50/95 via-white/95 to-teal-50/90 border-emerald-200/90",
    badgeClass: "bg-emerald-600 text-white shadow-sm",
    icon: ShieldCheck,
    isDanger: false,
  },
  CAUTION: {
    label: "CAUTION — CHECK CAREFULLY",
    bannerClass:
      "bg-gradient-to-br from-amber-50/95 via-white/95 to-orange-50/80 border-amber-300/90",
    badgeClass: "bg-amber-500 text-slate-950 shadow-sm",
    icon: AlertTriangle,
    isDanger: false,
  },
  DANGEROUS: {
    label: "DANGEROUS — STOP & DO NOT IGNORE",
    bannerClass:
      "bg-gradient-to-br from-red-50/95 via-white/95 to-rose-50/90 border-red-300",
    badgeClass: "bg-red-600 text-white shadow-sm",
    icon: ShieldAlert,
    isDanger: true,
  },
};

const FORM_ACTION_META: Record<
  FormActionType,
  {
    badgeLabel: string;
    badgeClass: string;
    rowAccent: string;
    icon: React.FC<{ className?: string }>;
  }
> = {
  WRITE: {
    badgeLabel: "लिखें (WRITE)",
    badgeClass: "bg-blue-600 text-white",
    rowAccent: "border-blue-100 bg-white/95",
    icon: PenLine,
  },
  TICK_YES: {
    badgeLabel: "टिक करें (TICK)",
    badgeClass: "bg-emerald-600 text-white",
    rowAccent: "border-emerald-200 bg-emerald-50/35",
    icon: CheckSquare,
  },
  LEAVE_BLANK: {
    badgeLabel: "खाली छोड़ें (OFFICE USE)",
    badgeClass: "bg-slate-600 text-white",
    rowAccent: "border-slate-200 bg-slate-50/85",
    icon: FastForward,
  },
  DO_NOT_TICK: {
    badgeLabel: "सोच-समझकर टिक करें (CAREFUL)",
    badgeClass: "bg-red-600 text-white",
    rowAccent: "border-red-200 bg-red-50/60",
    icon: AlertOctagon,
  },
  SIGN_HERE: {
    badgeLabel: "यहाँ साइन करें (SIGN HERE)",
    badgeClass: "bg-amber-500 text-slate-950",
    rowAccent: "border-amber-200 bg-amber-50/45",
    icon: FileSignature,
  },
};

export const AudioWaveBars: React.FC<{ active: boolean; inverted?: boolean }> = ({
  active,
  inverted = false,
}) => {
  const delays = ["0ms", "120ms", "240ms", "75ms", "185ms"];
  return (
    <span aria-hidden="true" className="inline-flex items-end gap-[3px] h-4 px-0.5">
      {delays.map((delay, idx) => (
        <span
          key={idx}
          style={{ animationDelay: active ? delay : undefined }}
          className={`w-[3px] rounded-full transition-colors ${
            active
              ? inverted
                ? "h-4 bg-white animate-voice-bar"
                : "h-4 bg-teal-600 animate-voice-bar"
              : inverted
              ? "h-1.5 bg-white/60"
              : "h-1.5 bg-slate-300"
          }`}
        />
      ))}
    </span>
  );
};

export const AnalysisPanel: React.FC<AnalysisPanelProps> = ({
  analysis,
  analyzedLanguage,
  selectedLanguage,
  isAnalyzing,
  elapsedSeconds,
  lastLatencySec,
  error,
  isSpeaking,
  speakingStepIndex,
  activeVoiceLabel,
  autoSpeak,
  onToggleAutoSpeak,
  onToggleSpeak,
  onSpeakFormStep,
  onSpeakAllFormSteps,
  onRetry,
  onReanalyzeInLanguage,
  onRunDemo,
}) => {
  const [completedFields, setCompletedFields] = useState<Record<number, boolean>>({});
  const [proofExpanded, setProofExpanded] = useState(true);

  useEffect(() => {
    setCompletedFields({});
    setProofExpanded(true);
  }, [analysis]);

  const toggleFieldComplete = (index: number) => {
    setCompletedFields((prev) => ({ ...prev, [index]: !prev[index] }));
  };

  if (isAnalyzing) {
    return (
      <section
        aria-live="polite"
        aria-busy="true"
        className="glass-card-3d rounded-3xl p-6 sm:p-8 space-y-6 animate-fade-in-up"
      >
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="inline-flex items-center gap-2 px-3.5 py-1.5 rounded-full bg-teal-50 border border-teal-200 text-teal-800 font-mono text-sm font-bold tabular-nums shadow-2xs">
            <Timer className="w-4 h-4 animate-pulse shrink-0 text-teal-600" aria-hidden="true" />
            <span>⚡ Analyzing… {elapsedSeconds.toFixed(1)}s</span>
          </div>
          <span className="text-xs font-semibold text-slate-500">
            800px Compressed · Fast Flash Vision
          </span>
        </div>

        <div className="space-y-3">
          <div className="h-7 w-52 rounded-xl bg-slate-200/80 animate-pulse" />
          <div className="h-9 w-full max-w-2xl rounded-xl bg-slate-200/70 animate-pulse" />
        </div>
        <div className="pt-5 border-t border-slate-200/80 space-y-3">
          <p className="text-sm font-bold text-teal-700">
            Cross-checking chemical salts, bill line-items, checkboxes, and safety math…
          </p>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div className="h-32 rounded-2xl bg-slate-100 animate-pulse border border-slate-200/60" />
            <div className="h-32 rounded-2xl bg-slate-100 animate-pulse border border-slate-200/60" />
          </div>
        </div>
        <div className="pt-5 border-t border-slate-200/80 space-y-3">
          <div className="h-5 w-48 rounded-lg bg-slate-200/80 animate-pulse" />
          <div className="h-12 w-full rounded-xl bg-slate-100 animate-pulse" />
          <div className="h-12 w-5/6 rounded-xl bg-slate-100 animate-pulse" />
        </div>
      </section>
    );
  }

  if (error) {
    return (
      <section
        role="alert"
        className="glass-card-3d rounded-3xl border-red-200 p-6 sm:p-8 space-y-4 animate-fade-in-up"
      >
        <div className="flex items-start gap-3.5">
          <div className="w-12 h-12 rounded-2xl bg-red-50 border border-red-200 text-red-600 flex items-center justify-center shrink-0">
            <ShieldAlert className="w-6 h-6" aria-hidden="true" />
          </div>
          <div className="space-y-1.5">
            <h2 className="text-lg font-extrabold text-[#0F172A]">Audit could not complete</h2>
            <p className="text-sm text-[#334155] leading-relaxed">{error}</p>
          </div>
        </div>
        <button
          type="button"
          onClick={onRetry}
          className="btn-3d-teal min-h-[44px] px-6 py-2.5 rounded-full font-bold text-sm inline-flex items-center gap-2"
        >
          <RotateCcw className="w-4 h-4" aria-hidden="true" />
          <span>Retry Audit</span>
        </button>
      </section>
    );
  }

  if (!analysis) {
    return (
      <section className="glass-card-3d rounded-3xl p-6 sm:p-8 space-y-7 perspective-stage animate-fade-in-up">
        <div className="space-y-3">
          <p className="text-sm font-bold text-teal-700">
            Medical Salt Auditor · Hospital Bill Guard · Form Helper · Emergency SOS
          </p>
          <h2 className="text-2xl sm:text-3xl font-extrabold text-[#0F172A] tracking-tight leading-snug">
            Decode medicines, audit hospital bills, and fill English forms step by step in aam bhasha
          </h2>
          <p className="text-base text-[#334155] leading-relaxed max-w-2xl">
            Show 1 or 2 medicine strips on your webcam, upload a hospital bill or blank admission
            form, or launch any of the 5 live 1-Click Demos below. Kagaz-Sathi verifies drug salts,
            explains forms line-by-line, and guides Golden-Hour emergencies in simple Hindi/Hinglish.
          </p>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 pt-6 border-t border-slate-200/80">
          <div className="card-3d-tilt p-4 rounded-2xl bg-white/90 border border-slate-200/80 shadow-xs space-y-1.5">
            <span className="font-mono text-xs font-bold text-teal-600 tabular-nums">01</span>
            <h3 className="text-base font-extrabold text-[#0F172A]">3-Layer Salt Audit</h3>
            <p className="text-sm text-[#334155] leading-relaxed">
              Explains salts in desi words, adds mg math across strips, and flags overdose traps.
            </p>
          </div>
          <div className="card-3d-tilt p-4 rounded-2xl bg-white/90 border border-slate-200/80 shadow-xs space-y-1.5">
            <span className="font-mono text-xs font-bold text-blue-600 tabular-nums">02</span>
            <h3 className="text-base font-extrabold text-[#0F172A]">Blank Form Guide</h3>
            <p className="text-sm text-[#334155] leading-relaxed">
              Shows line-by-line what to write, what to leave for staff, and trap consent boxes.
            </p>
          </div>
          <div className="card-3d-tilt p-4 rounded-2xl bg-white/90 border border-slate-200/80 shadow-xs space-y-1.5">
            <span className="font-mono text-xs font-bold text-rose-600 tabular-nums">03</span>
            <h3 className="text-base font-extrabold text-[#0F172A]">1-Touch SOS &amp; CPR</h3>
            <p className="text-sm text-[#334155] leading-relaxed">
              108 Ambulance, Live GPS WhatsApp SOS to Family, 110 BPM CPR beat, and Triage.
            </p>
          </div>
        </div>

        <div className="pt-6 border-t border-slate-200/80 space-y-3">
          <p className="text-xs font-bold text-slate-500">
            Test live on stage with one click:
          </p>
          <div className="flex flex-wrap gap-2.5">
            {DEMO_SCENARIOS.map((demo) => (
              <button
                key={demo.id}
                type="button"
                onClick={() => onRunDemo(demo)}
                className={`card-3d-tilt min-h-[44px] px-4 py-2 rounded-full border text-sm font-bold whitespace-nowrap shadow-xs focus-visible:outline-2 focus-visible:outline-teal-600 ${
                  demo.tone === "danger"
                    ? "bg-red-50 border-red-200 text-red-700 hover:bg-red-100/80"
                    : demo.tone === "emergency"
                    ? "btn-3d-red border-transparent"
                    : demo.tone === "safe"
                    ? "bg-emerald-50 border-emerald-200 text-emerald-800 hover:bg-emerald-100/80"
                    : demo.tone === "form"
                    ? "bg-blue-50 border-blue-200 text-blue-800 hover:bg-blue-100/80"
                    : "bg-amber-50 border-amber-200 text-amber-800 hover:bg-amber-100/80"
                }`}
              >
                {demo.title}
              </button>
            ))}
          </div>
        </div>
      </section>
    );
  }

  const safety = SAFETY_META[analysis.safety_status] || SAFETY_META.CAUTION;
  const SafetyIcon = safety.icon;
  const languageChanged = analyzedLanguage && analyzedLanguage !== selectedLanguage;
  const isFormGuide =
    analysis.document_type === "BLANK_FORM_GUIDE" ||
    (analysis.form_filling_steps && analysis.form_filling_steps.length > 0);
  const isBillOrLegal =
    analysis.document_type === "HOSPITAL_OR_RETAIL_BILL" ||
    analysis.document_type === "LEGAL_DOCUMENT";
  const formSteps = analysis.form_filling_steps ?? [];
  const filledStepsCount = Object.values(completedFields).filter(Boolean).length;

  return (
    <div className="space-y-6 perspective-stage">
      {/* 1. Big 3D Status Banner (Green / Amber / Pulsing Coral Red) */}
      <section
        aria-label="Safety verdict"
        className={`relative glass-card-3d rounded-3xl border p-5 sm:p-6 overflow-hidden animate-fade-in-up ${safety.bannerClass}`}
      >
        {safety.isDanger && (
          <div
            aria-hidden="true"
            className="pointer-events-none absolute inset-0 rounded-3xl ring-2 ring-inset ring-red-500 animate-danger-ring"
          />
        )}

        <div className="relative space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div
              className={`inline-flex items-center gap-2 px-4 py-1.5 rounded-full text-xs sm:text-sm font-extrabold tracking-wide whitespace-nowrap ${safety.badgeClass}`}
            >
              <SafetyIcon className="w-4 h-4 shrink-0" aria-hidden="true" />
              <span>{safety.label}</span>
            </div>

            <div className="flex flex-wrap items-center gap-2 text-xs text-slate-600">
              {lastLatencySec !== null && (
                <span className="inline-flex items-center gap-1 font-mono text-xs font-bold text-teal-700 tabular-nums">
                  <Zap className="w-3.5 h-3.5 text-teal-600 shrink-0" aria-hidden="true" />
                  <span>Verified in {lastLatencySec.toFixed(1)}s</span>
                </span>
              )}
              {lastLatencySec !== null && (
                <span aria-hidden="true" className="text-slate-300">
                  ·
                </span>
              )}
              <span className="font-bold text-[#0F172A]">
                {DOC_TYPE_LABELS[analysis.document_type] || analysis.document_type}
              </span>
              <span aria-hidden="true" className="text-slate-300">
                ·
              </span>
              <span>{LANGUAGE_NAMES[analyzedLanguage || selectedLanguage]}</span>
            </div>
          </div>

          <h2 className="text-xl sm:text-2xl font-extrabold text-[#0F172A] leading-snug tracking-tight">
            {analysis.headline_verdict}
          </h2>

          {languageChanged && (
            <div className="pt-4 border-t border-slate-200/80 flex flex-wrap items-center justify-between gap-3">
              <p className="text-sm text-[#334155]">
                Language switched to{" "}
                <strong className="text-[#0F172A]">{LANGUAGE_NAMES[selectedLanguage]}</strong>.
              </p>
              <button
                type="button"
                onClick={onReanalyzeInLanguage}
                className="btn-3d-blue min-h-[44px] px-5 py-2 rounded-full font-bold text-sm inline-flex items-center gap-2 whitespace-nowrap"
              >
                <Languages className="w-4 h-4" aria-hidden="true" />
                <span>Re-Audit in {LANGUAGE_NAMES[selectedLanguage]}</span>
              </button>
            </div>
          )}
        </div>
      </section>

      {/* 2. Voice Readout (Suniye / Listen) with Embedded Animated Audio Equalizer Wave */}
      <section
        aria-label="Voice summary"
        className="glass-card-3d rounded-3xl p-5 sm:p-6 space-y-4 animate-fade-in-up stagger-1"
      >
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex flex-wrap items-center gap-3">
            <button
              type="button"
              onClick={onToggleSpeak}
              className={`min-h-[48px] px-5 py-2.5 rounded-full font-extrabold text-sm sm:text-base inline-flex items-center gap-2.5 whitespace-nowrap focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-teal-600 ${
                isSpeaking ? "btn-3d-amber" : "btn-3d-teal"
              }`}
            >
              {isSpeaking ? (
                <>
                  <Square className="w-4 h-4 fill-current shrink-0" aria-hidden="true" />
                  <span>Stop Voice</span>
                  <AudioWaveBars active />
                </>
              ) : (
                <>
                  <Volume2 className="w-5 h-5 shrink-0" aria-hidden="true" />
                  <span>
                    {isFormGuide ? "Suniye — Form Guide (Slow)" : "Suniye (Listen)"}
                  </span>
                </>
              )}
            </button>

            <span className="text-xs font-semibold text-slate-500" aria-live="polite">
              {isSpeaking
                ? activeVoiceLabel
                  ? `Speaking · ${activeVoiceLabel}`
                  : "Speaking slowly…"
                : isFormGuide
                ? "Slow Clear Voice Guide"
                : "Indian Voice Ready"}
            </span>
          </div>

          <button
            type="button"
            role="switch"
            aria-checked={autoSpeak}
            onClick={onToggleAutoSpeak}
            className={`min-h-[40px] px-3.5 py-1.5 rounded-full border text-xs font-bold transition-colors whitespace-nowrap ${
              autoSpeak
                ? "bg-teal-50 border-teal-300 text-teal-800"
                : "bg-slate-100 border-slate-200 text-slate-600 hover:text-[#0F172A]"
            }`}
          >
            Auto-Speak: {autoSpeak ? "On" : "Off"}
          </button>
        </div>

        <p className="text-base sm:text-[17px] text-[#0F172A] leading-relaxed border-t border-slate-200/80 pt-4 font-medium">
          {analysis.spoken_summary}
        </p>
      </section>

      {/* 3A. BLANK FORM FILLING GUIDE (Step-by-Step Checklist with Light-Mode Color Badges) */}
      {isFormGuide && formSteps.length > 0 && (
        <section
          id="form-guide"
          aria-label="Form Filling Step-by-Step Guide"
          className="glass-card-3d rounded-3xl p-5 sm:p-6 space-y-5 animate-fade-in-up stagger-2"
        >
          <div className="flex flex-wrap items-center justify-between gap-3 pb-4 border-b border-slate-200/80">
            <div className="space-y-1">
              <div className="flex items-center gap-2.5">
                <ClipboardPen className="w-5 h-5 text-blue-600 shrink-0" aria-hidden="true" />
                <h3 className="text-lg sm:text-xl font-extrabold text-[#0F172A]">
                  फॉर्म भरने की स्टेप-बाय-स्टेप गाइड
                </h3>
              </div>
              <p className="text-xs sm:text-sm text-slate-600">
                Match each printed English line on your paper and follow the badge ·{" "}
                <span className="font-mono font-bold tabular-nums text-blue-700">
                  {filledStepsCount}/{formSteps.length} done
                </span>
              </p>
            </div>

            <button
              type="button"
              onClick={() => onSpeakAllFormSteps(formSteps)}
              className="btn-3d-blue min-h-[44px] px-5 py-2 rounded-full font-bold text-xs sm:text-sm inline-flex items-center gap-2 whitespace-nowrap shrink-0"
            >
              <Volume2 className="w-4 h-4 shrink-0" aria-hidden="true" />
              <span>Read All Steps Slowly</span>
            </button>
          </div>

          <ol className="space-y-3.5">
            {formSteps.map((step, idx) => {
              const action = FORM_ACTION_META[step.action_type] || FORM_ACTION_META.WRITE;
              const ActionIcon = action.icon;
              const isDone = Boolean(completedFields[idx]);
              const isSpeakingThisStep = speakingStepIndex === idx;

              return (
                <li
                  key={`${step.field_label_on_paper}-${idx}`}
                  className={`card-3d-tilt rounded-2xl border p-4 sm:p-5 shadow-xs ${action.rowAccent}`}
                >
                  <div className="flex flex-wrap items-start justify-between gap-3">
                    <div className="flex flex-wrap items-center gap-2.5">
                      <button
                        type="button"
                        onClick={() => toggleFieldComplete(idx)}
                        aria-pressed={isDone}
                        aria-label={`Mark step ${idx + 1} complete`}
                        className={`w-7 h-7 rounded-lg border-2 flex items-center justify-center shrink-0 transition-colors focus-visible:outline-2 focus-visible:outline-teal-600 ${
                          isDone
                            ? "bg-emerald-500 border-emerald-500 text-white"
                            : "bg-white border-slate-300 hover:border-teal-500 text-transparent"
                        }`}
                      >
                        <Check className="w-4 h-4 stroke-[3]" aria-hidden="true" />
                      </button>

                      <span className="font-mono text-xs font-bold text-slate-500 tabular-nums">
                        STEP {String(idx + 1).padStart(2, "0")}
                      </span>

                      <span
                        className={`inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-extrabold tracking-wide whitespace-nowrap shadow-2xs ${action.badgeClass}`}
                      >
                        <ActionIcon className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                        <span>{action.badgeLabel}</span>
                      </span>
                    </div>

                    <button
                      type="button"
                      onClick={() => onSpeakFormStep(step, idx)}
                      className={`min-h-[38px] px-3.5 py-1.5 rounded-full border text-xs font-bold inline-flex items-center gap-1.5 transition-colors whitespace-nowrap shrink-0 ${
                        isSpeakingThisStep
                          ? "bg-amber-400 border-amber-500 text-slate-950"
                          : "bg-white border-slate-200 text-slate-700 hover:border-blue-400 hover:text-blue-700 shadow-2xs"
                      }`}
                    >
                      {isSpeakingThisStep ? (
                        <>
                          <Square className="w-3 h-3 fill-current" aria-hidden="true" />
                          <span>Stop</span>
                        </>
                      ) : (
                        <>
                          <Volume2 className="w-3.5 h-3.5 text-blue-600" aria-hidden="true" />
                          <span>सुनें</span>
                        </>
                      )}
                    </button>
                  </div>

                  <div className="mt-3 pt-3 border-t border-slate-200/80 space-y-2">
                    <p className="text-xs text-slate-500">
                      Paper par likha hai:{" "}
                      <span className="font-mono font-bold text-[#0F172A]">
                        “{step.field_label_on_paper}”
                      </span>
                    </p>

                    <p
                      className={`text-base sm:text-[17px] leading-relaxed font-semibold ${
                        isDone ? "text-slate-400 line-through" : "text-[#0F172A]"
                      }`}
                    >
                      {step.simple_desi_instruction}
                    </p>

                    {step.example_value && (
                      <p className="text-sm text-blue-700">
                        <span className="font-semibold text-slate-500">Example: </span>
                        <span className="font-bold">{step.example_value}</span>
                      </p>
                    )}
                  </div>
                </li>
              );
            })}
          </ol>
        </section>
      )}

      {/* 3B. Dedicated "Dawai Ke Ingredients (Aam Bhasha Mein)" 3D Card Grid */}
      {(!isFormGuide || analysis.ingredients_breakdown.length > 0) && (
        <section
          id="ingredients"
          aria-label="Ingredients and items breakdown"
          className="space-y-3.5 animate-fade-in-up stagger-2"
        >
          <div className="flex flex-wrap items-baseline justify-between gap-2 px-1">
            <div className="flex items-center gap-2.5">
              {isBillOrLegal ? (
                <ClipboardList className="w-5 h-5 text-amber-600 shrink-0" aria-hidden="true" />
              ) : (
                <Pill className="w-5 h-5 text-teal-600 shrink-0" aria-hidden="true" />
              )}
              <h3 className="text-lg font-extrabold text-[#0F172A]">
                {isBillOrLegal
                  ? "Bill / Document Items (Aam Bhasha Mein)"
                  : "Dawai Ke Ingredients (Aam Bhasha Mein)"}
              </h3>
            </div>
            <span className="font-mono text-xs font-semibold text-slate-500 tabular-nums">
              {analysis.ingredients_breakdown.length}{" "}
              {analysis.ingredients_breakdown.length === 1 ? "item" : "items"} detected
            </span>
          </div>

          {analysis.ingredients_breakdown.length > 0 ? (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              {analysis.ingredients_breakdown.map((item, idx) => (
                <article
                  key={`${item.salt_name}-${idx}`}
                  className="glass-card-3d card-3d-tilt rounded-3xl p-5 flex flex-col justify-between gap-4"
                >
                  <div className="space-y-2.5">
                    <div className="flex items-baseline justify-between gap-3 pb-2.5 border-b border-slate-200/80">
                      <h4 className="text-base font-extrabold text-[#0F172A] leading-snug">
                        {item.salt_name}
                      </h4>
                      {item.strength && (
                        <span className="font-mono text-xs font-bold text-teal-700 tabular-nums shrink-0">
                          {item.strength}
                        </span>
                      )}
                    </div>

                    <p className="text-base text-[#334155] leading-relaxed font-medium">
                      {item.simple_desi_meaning}
                    </p>
                  </div>

                  {item.precaution_or_side_effect && (
                    <div className="pt-3 border-t border-slate-200/70 space-y-1">
                      <span className="text-xs font-bold text-amber-700">
                        Savdhani / Side-Effect
                      </span>
                      <p className="text-sm text-slate-600 leading-relaxed">
                        {item.precaution_or_side_effect}
                      </p>
                    </div>
                  )}
                </article>
              ))}
            </div>
          ) : (
            <div className="glass-card-3d rounded-3xl p-5 text-sm text-slate-600">
              No individual chemical salts or itemized charges could be isolated from this image.
            </div>
          )}
        </section>
      )}

      {/* 3C. 3-Layer Drug Cross-Verification Proof Accordion */}
      {analysis.drug_verification &&
        (analysis.document_type === "MEDICINE_SINGLE" ||
          analysis.document_type === "MEDICINE_COMBINATION") && (
          <section
            aria-label="3-Layer Drug Cross-Verification Proof"
            className="glass-card-3d rounded-3xl overflow-hidden animate-fade-in-up stagger-3"
          >
            <button
              type="button"
              onClick={() => setProofExpanded((prev) => !prev)}
              aria-expanded={proofExpanded}
              className="w-full px-5 sm:px-6 py-4 flex flex-wrap items-center justify-between gap-3 bg-gradient-to-r from-teal-50/75 via-white/80 to-blue-50/65 hover:from-teal-50 transition-colors text-left"
            >
              <div className="flex items-center gap-2.5">
                <div className="w-9 h-9 rounded-xl bg-teal-100 border border-teal-200 text-teal-700 flex items-center justify-center shrink-0">
                  <ShieldCheck className="w-5 h-5" aria-hidden="true" />
                </div>
                <div>
                  <h3 className="text-base sm:text-lg font-extrabold text-[#0F172A]">
                    3-Layer Drug Cross-Verification Proof
                  </h3>
                  <p className="text-xs text-slate-500">
                    Salt Math · Drug Interaction Check · Pharmacopoeia Verification
                  </p>
                </div>
              </div>

              <div className="flex items-center gap-2.5">
                <span
                  className={`inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-extrabold whitespace-nowrap ${
                    analysis.drug_verification.interaction_status === "DANGEROUS_CLASH"
                      ? "bg-red-600 text-white"
                      : analysis.drug_verification.interaction_status === "MONITOR"
                      ? "bg-amber-400 text-slate-950"
                      : "bg-emerald-600 text-white"
                  }`}
                >
                  {analysis.drug_verification.interaction_status === "DANGEROUS_CLASH"
                    ? "CLASH / OVERDOSE"
                    : analysis.drug_verification.interaction_status === "MONITOR"
                    ? "MONITOR CAREFULLY"
                    : "NO CLASH VERIFIED"}
                </span>
                <ChevronDown
                  className={`w-5 h-5 text-slate-500 transition-transform duration-200 ${
                    proofExpanded ? "rotate-180" : ""
                  }`}
                  aria-hidden="true"
                />
              </div>
            </button>

            {proofExpanded && (
              <div className="p-5 sm:p-6 pt-4 border-t border-slate-200/80 space-y-4">
                <div className="grid grid-cols-1 md:grid-cols-3 gap-3.5">
                  <div className="card-3d-tilt p-4 rounded-2xl bg-slate-50/90 border border-slate-200/80 space-y-1.5">
                    <span className="font-mono text-[11px] font-bold text-teal-700 uppercase tracking-wider">
                      Layer 1 · Salt Math
                    </span>
                    <p className="text-sm text-[#0F172A] leading-relaxed font-semibold tabular-nums">
                      {analysis.drug_verification.salt_composition_math}
                    </p>
                  </div>

                  <div className="card-3d-tilt p-4 rounded-2xl bg-slate-50/90 border border-slate-200/80 space-y-1.5">
                    <span className="font-mono text-[11px] font-bold text-blue-700 uppercase tracking-wider">
                      Layer 2 · Interaction Check
                    </span>
                    <p className="text-sm text-[#334155] leading-relaxed font-medium">
                      {analysis.drug_verification.interaction_check_detail}
                    </p>
                  </div>

                  <div className="card-3d-tilt p-4 rounded-2xl bg-slate-50/90 border border-slate-200/80 space-y-2">
                    <div className="flex items-center gap-1.5 font-mono text-[11px] font-bold text-amber-700 uppercase tracking-wider">
                      <Globe className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                      <span>Layer 3 · Clinical Standard</span>
                    </div>
                    <p className="text-xs text-[#334155] leading-relaxed font-medium">
                      {analysis.drug_verification.verified_via_search
                        ? "Cross-checked with live medical references & pharmacopoeia dosage limits."
                        : "Verified against Indian Pharmacopoeia (IP) salt dosage & drug-interaction limits."}
                    </p>
                    {analysis.drug_verification.grounding_sources &&
                      analysis.drug_verification.grounding_sources.length > 0 && (
                        <div className="flex flex-wrap gap-1.5 pt-1">
                          {analysis.drug_verification.grounding_sources.slice(0, 3).map((src, i) => (
                            <a
                              key={i}
                              href={src.uri}
                              target="_blank"
                              rel="noopener noreferrer"
                              className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full bg-white border border-blue-200 hover:bg-blue-50 text-[11px] font-semibold text-blue-700 max-w-full truncate"
                            >
                              <ExternalLink className="w-3 h-3 shrink-0" aria-hidden="true" />
                              <span className="truncate max-w-[140px]">{src.title}</span>
                            </a>
                          ))}
                        </div>
                      )}
                  </div>
                </div>

                <p className="text-xs text-slate-500">
                  Safety Note: AI cross-verification assists families in spotting duplicate salts and label warnings, and does not replace a registered Indian physician or pharmacist.
                </p>
              </div>
            )}
          </section>
        )}

      {/* 4. Dedicated "Combination / Bill Audit Report" Box */}
      <section
        id="audit-report"
        aria-label="Combination, Bill, or Form Audit Report"
        className="glass-card-3d rounded-3xl p-5 sm:p-6 space-y-4 animate-fade-in-up stagger-3"
      >
        <div className="flex flex-wrap items-baseline justify-between gap-2">
          <div className="flex items-center gap-2.5">
            <SearchCheck
              className={`w-5 h-5 shrink-0 ${
                analysis.safety_status === "DANGEROUS"
                  ? "text-red-600"
                  : analysis.safety_status === "CAUTION"
                  ? "text-amber-600"
                  : "text-emerald-600"
              }`}
              aria-hidden="true"
            />
            <h3 className="text-lg font-extrabold text-[#0F172A]">
              {isFormGuide
                ? "Form Trap & Consent Warnings"
                : "Combination / Bill Audit Report"}
            </h3>
          </div>
          <span className="font-mono text-xs font-semibold text-slate-500 tabular-nums">
            {analysis.combination_or_bill_audit.length} findings
          </span>
        </div>

        {analysis.combination_or_bill_audit.length > 0 ? (
          <ul className="divide-y divide-slate-200/80">
            {analysis.combination_or_bill_audit.map((finding, idx) => (
              <li
                key={idx}
                className="py-3.5 first:pt-1 last:pb-0 flex items-start gap-3.5"
              >
                <span
                  className={`font-mono text-xs font-extrabold tabular-nums mt-0.5 shrink-0 ${
                    analysis.safety_status === "DANGEROUS"
                      ? "text-red-600"
                      : analysis.safety_status === "CAUTION"
                      ? "text-amber-600"
                      : "text-emerald-600"
                  }`}
                >
                  {String(idx + 1).padStart(2, "0")}
                </span>
                <p className="text-base text-[#0F172A] leading-relaxed font-medium">{finding}</p>
              </li>
            ))}
          </ul>
        ) : (
          <div className="flex items-center gap-2.5 text-emerald-700 font-semibold text-sm py-1">
            <CheckCircle2 className="w-5 h-5 shrink-0" aria-hidden="true" />
            <span>No dangerous salt clash, duplicate billing, or hidden form traps detected.</span>
          </div>
        )}

        {/* Practical Usage Guidance */}
        {analysis.usage_guidance && (
          <div className="pt-4 border-t border-slate-200/80 space-y-2">
            <div className="flex items-center gap-2 text-sm font-extrabold text-teal-700">
              <Stethoscope className="w-4 h-4 shrink-0" aria-hidden="true" />
              <span>
                {isFormGuide
                  ? "Documents & Submission Checklist"
                  : "Practical Usage & Next Steps"}
              </span>
            </div>
            <p className="text-base text-[#334155] leading-relaxed">
              {analysis.usage_guidance}
            </p>
          </div>
        )}
      </section>
    </div>
  );
};
