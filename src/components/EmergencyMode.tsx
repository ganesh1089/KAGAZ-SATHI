import React, { useCallback, useEffect, useRef, useState } from "react";
import {
  AlertOctagon,
  ArrowLeft,
  Camera,
  Check,
  CheckCircle2,
  ClipboardCopy,
  Edit3,
  HeartPulse,
  MapPin,
  MessageCircle,
  MessageSquare,
  PhoneCall,
  ShieldAlert,
  Square,
  Stethoscope,
  Timer,
  Upload,
  Volume2,
  XCircle,
  Zap,
} from "lucide-react";
import type {
  EmergencyTriageResult,
  FamilySosProfile,
  KeyPoolMeta,
  ScannedDocument,
  SupportedLanguage,
  TriageSeverity,
} from "../types";
import { compressImageFile } from "../utils/imageCompress";
import {
  buildSmsUrl,
  buildSosMessageText,
  buildTelHref,
  buildWhatsAppUrl,
} from "../utils/sosStorage";
import { speakText, stopSpeaking } from "../utils/speech";
import { AudioWaveBars } from "./AnalysisPanel";

interface EmergencyModeProps {
  profile: FamilySosProfile;
  language: SupportedLanguage;
  autoSpeak: boolean;
  initialDemoDoc: ScannedDocument | null;
  onExit: () => void;
  onOpenContactsModal: () => void;
  onKeyPoolUpdate: (meta: KeyPoolMeta) => void;
}

const QUICK_INJURY_CHIPS = [
  {
    id: "deep-cut",
    label: "Deep Cut / Bleeding",
    prompt:
      "Deep bleeding cut on forearm or hand from glass/knife in home kitchen. Bleeding steadily. Give immediate golden-hour first-aid steps and myths to avoid.",
  },
  {
    id: "burn-injury",
    label: "Burn Injury",
    prompt:
      "Hot cooking oil or boiling water scald burn on hand/forearm with painful redness and small blisters. Give immediate golden-hour burn first-aid steps and strictly warn against toothpaste/haldi/ice.",
  },
  {
    id: "unconscious",
    label: "Unconscious / Fainting",
    prompt:
      "Family member suddenly collapsed and is unresponsive or fainted at home. Give immediate airway, breathing check, recovery position, and CPR guidance while 108 ambulance is on the way.",
  },
  {
    id: "snake-dog-bite",
    label: "Snake / Dog Bite",
    prompt:
      "Suspected snake bite or stray dog bite on leg/arm in India. Give immediate safe first-aid steps and strict warning against cutting wound, sucking venom, tight tourniquet, or applying chilli/haldi.",
  },
];

const SEVERITY_STYLES: Record<
  TriageSeverity,
  { badge: string; panel: string; label: string }
> = {
  CRITICAL: {
    badge: "bg-red-600 text-white",
    panel: "bg-gradient-to-br from-red-50/95 via-white to-rose-50/90 border-red-300",
    label: "CRITICAL — CALL 108 IMMEDIATELY",
  },
  URGENT: {
    badge: "bg-amber-500 text-slate-950",
    panel: "bg-gradient-to-br from-amber-50/95 via-white to-orange-50/85 border-amber-300",
    label: "URGENT — FIRST AID + HOSPITAL VISIT",
  },
  MILD: {
    badge: "bg-emerald-600 text-white",
    panel: "bg-gradient-to-br from-emerald-50/95 via-white to-teal-50/85 border-emerald-300",
    label: "MILD — SAFE HOME FIRST AID",
  },
};

const FALLBACK_COORDS = { lat: 28.6139, lng: 77.209 };

export const EmergencyMode: React.FC<EmergencyModeProps> = ({
  profile,
  language,
  autoSpeak,
  initialDemoDoc,
  onExit,
  onOpenContactsModal,
  onKeyPoolUpdate,
}) => {
  const [gpsStatus, setGpsStatus] = useState<"idle" | "locating" | "ready">("idle");
  const [coords, setCoords] = useState<{ lat: number; lng: number } | null>(null);
  const [isFallbackLocation, setIsFallbackLocation] = useState(false);
  const [copiedSos, setCopiedSos] = useState(false);

  const [triageDoc, setTriageDoc] = useState<ScannedDocument | null>(null);
  const [activeChipId, setActiveChipId] = useState<string | null>(null);
  const [triageResult, setTriageResult] = useState<EmergencyTriageResult | null>(null);
  const [isTriaging, setIsTriaging] = useState(false);
  const [triageError, setTriageError] = useState<string | null>(null);
  const [elapsedSec, setElapsedSec] = useState(0);
  const [finalLatencySec, setFinalLatencySec] = useState<number | null>(null);
  const [isSpeakingGuide, setIsSpeakingGuide] = useState(false);

  const [cprActive, setCprActive] = useState(false);
  const [cprBeatCount, setCprBeatCount] = useState(0);
  const [cprPulseTick, setCprPulseTick] = useState(false);
  const audioCtxRef = useRef<AudioContext | null>(null);
  const cprIntervalRef = useRef<number | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const cameraInputRef = useRef<HTMLInputElement | null>(null);
  const lastInitialDemoIdRef = useRef<string | null>(null);

  useEffect(() => {
    if (!isTriaging) return;
    const startedAt = performance.now();
    setElapsedSec(0);
    const id = window.setInterval(() => {
      setElapsedSec((performance.now() - startedAt) / 1000);
    }, 80);
    return () => window.clearInterval(id);
  }, [isTriaging]);

  const stopCprMetronome = useCallback(() => {
    if (cprIntervalRef.current !== null) {
      window.clearInterval(cprIntervalRef.current);
      cprIntervalRef.current = null;
    }
    setCprActive(false);
    setCprPulseTick(false);
  }, []);

  const playCprClick = useCallback((isCycleAccent: boolean) => {
    try {
      const AudioCtx =
        window.AudioContext ||
        (window as unknown as { webkitAudioContext: typeof AudioContext })
          .webkitAudioContext;
      if (!audioCtxRef.current) {
        audioCtxRef.current = new AudioCtx();
      }
      const ctx = audioCtxRef.current;
      if (ctx.state === "suspended") {
        void ctx.resume();
      }
      const now = ctx.currentTime;
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = "triangle";
      osc.frequency.setValueAtTime(isCycleAccent ? 1080 : 780, now);
      gain.gain.setValueAtTime(0.001, now);
      gain.gain.exponentialRampToValueAtTime(0.35, now + 0.01);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.085);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(now);
      osc.stop(now + 0.09);
    } catch {
      // Ignore audio errors if blocked
    }
  }, []);

  const toggleCprMetronome = () => {
    if (cprActive) {
      stopCprMetronome();
      return;
    }
    setCprBeatCount(1);
    setCprActive(true);
    setCprPulseTick(true);
    playCprClick(true);
    window.setTimeout(() => setCprPulseTick(false), 180);

    let count = 1;
    cprIntervalRef.current = window.setInterval(() => {
      count += 1;
      setCprBeatCount(count);
      setCprPulseTick(true);
      playCprClick(count % 30 === 1);
      window.setTimeout(() => setCprPulseTick(false), 180);
    }, 545);
  };

  useEffect(() => {
    return () => {
      stopCprMetronome();
      stopSpeaking();
      if (audioCtxRef.current) {
        void audioCtxRef.current.close().catch(() => {});
        audioCtxRef.current = null;
      }
    };
  }, [stopCprMetronome]);

  const speakGuide = useCallback(
    (text: string) => {
      speakText(text, language, {
        rate: 0.88,
        onStart: () => setIsSpeakingGuide(true),
        onEnd: () => setIsSpeakingGuide(false),
        onError: () => setIsSpeakingGuide(false),
      });
    },
    [language]
  );

  const runTriage = useCallback(
    async (opts: { doc?: ScannedDocument | null; scenarioText?: string; chipId?: string | null }) => {
      stopSpeaking();
      setIsSpeakingGuide(false);
      setIsTriaging(true);
      setTriageError(null);
      setFinalLatencySec(null);
      if (opts.chipId !== undefined) setActiveChipId(opts.chipId);

      const clientStart = performance.now();
      try {
        const res = await fetch("/api/triage", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            mimeType: opts.doc?.mimeType,
            data: opts.doc?.base64Data,
            scenarioText: opts.scenarioText,
            language,
          }),
        });

        const payload = await res.json().catch(() => ({}));
        if (payload.keyMeta) {
          onKeyPoolUpdate({ ...payload.keyMeta, autoSwitchReady: true });
        }

        if (!res.ok || !payload.triage) {
          throw new Error(
            payload.error || "Could not complete first-aid triage. Call 108 immediately if severe."
          );
        }

        const result = payload.triage as EmergencyTriageResult;
        const durationSec = (performance.now() - clientStart) / 1000;
        setFinalLatencySec(durationSec);
        setTriageResult(result);

        if (autoSpeak && result.spoken_emergency_guide) {
          window.setTimeout(() => speakGuide(result.spoken_emergency_guide), 160);
        }
      } catch (err: unknown) {
        setTriageError(
          err instanceof Error
            ? err.message
            : "Network error during triage. Call 108 Ambulance immediately."
        );
      } finally {
        setIsTriaging(false);
      }
    },
    [autoSpeak, language, onKeyPoolUpdate, speakGuide]
  );

  useEffect(() => {
    if (initialDemoDoc && initialDemoDoc.id !== lastInitialDemoIdRef.current) {
      lastInitialDemoIdRef.current = initialDemoDoc.id;
      setTriageDoc(initialDemoDoc);
      void runTriage({
        doc: initialDemoDoc,
        scenarioText:
          "Kitchen hot-oil scald burn + deep forearm cut shown in assessment card. Provide immediate Golden-Hour first-aid Do's, Indian myth Don'ts, and hospital handover note.",
        chipId: "burn-injury",
      });
    }
  }, [initialDemoDoc, runTriage]);

  const handleFetchGpsAndPrepareSos = () => {
    setGpsStatus("locating");
    setCopiedSos(false);

    if (!("geolocation" in navigator)) {
      setCoords(FALLBACK_COORDS);
      setIsFallbackLocation(true);
      setGpsStatus("ready");
      return;
    }

    navigator.geolocation.getCurrentPosition(
      (pos) => {
        setCoords({
          lat: Number(pos.coords.latitude.toFixed(6)),
          lng: Number(pos.coords.longitude.toFixed(6)),
        });
        setIsFallbackLocation(false);
        setGpsStatus("ready");
      },
      () => {
        setCoords(FALLBACK_COORDS);
        setIsFallbackLocation(true);
        setGpsStatus("ready");
      },
      { enableHighAccuracy: true, timeout: 5000, maximumAge: 15000 }
    );
  };

  const handleInjuryFileSelect = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = "";
    if (!file) return;

    try {
      const compressed = await compressImageFile(file);
      const doc: ScannedDocument = {
        id: `triage-${Date.now()}`,
        name: file.name || "Injury Photo",
        mimeType: compressed.mimeType,
        base64Data: compressed.base64Data,
        previewUrl: compressed.dataUrl,
        source: "upload",
        compressedKB: compressed.compressedKB,
        analysisHint: "emergency",
      };
      setTriageDoc(doc);
      void runTriage({ doc, chipId: null });
    } catch {
      setTriageError("Could not read photo. Tap any quick injury chip below for instant guidance.");
    }
  };

  const mapsUrl = coords
    ? `https://maps.google.com/?q=${coords.lat},${coords.lng}`
    : "";
  const coordsLabel = coords ? `${coords.lat}, ${coords.lng}` : "";
  const sosMessage = coords
    ? buildSosMessageText({
        profile,
        mapsUrl,
        coordsLabel,
        isFallbackLocation,
        triageSummary: triageResult?.injury_summary,
      })
    : "";

  const handleCopySos = async () => {
    if (!sosMessage) return;
    try {
      await navigator.clipboard.writeText(sosMessage);
      setCopiedSos(true);
      window.setTimeout(() => setCopiedSos(false), 2000);
    } catch {
      // Clipboard fallback ignored
    }
  };

  const contacts = [profile.contact1, profile.contact2].filter(
    (c) => c.name.trim() || c.phone.trim()
  );

  const severityMeta = triageResult
    ? SEVERITY_STYLES[triageResult.severity_level] || SEVERITY_STYLES.URGENT
    : null;

  return (
    <div className="space-y-6 perspective-stage animate-fade-in-up">
      {/* Top Return & Emergency Banner */}
      <div className="flex flex-wrap items-center justify-between gap-3 pb-4 border-b border-rose-200/80">
        <div className="flex items-center gap-3">
          <button
            type="button"
            onClick={() => {
              stopCprMetronome();
              stopSpeaking();
              onExit();
            }}
            className="btn-3d-white min-h-[44px] px-4 py-2 rounded-full font-bold text-sm inline-flex items-center gap-2 whitespace-nowrap"
          >
            <ArrowLeft className="w-4 h-4 shrink-0" aria-hidden="true" />
            <span>Back to Auditor</span>
          </button>

          <div>
            <h1 className="text-xl sm:text-2xl font-extrabold text-[#0F172A] tracking-tight flex items-center gap-2">
              <ShieldAlert className="w-6 h-6 text-red-600 shrink-0" aria-hidden="true" />
              <span>Emergency Rescue &amp; Golden-Hour Mode</span>
            </h1>
            <p className="text-xs sm:text-sm text-[#334155]">
              Large high-contrast buttons for shaky hands · 108 Ambulance, Family GPS SOS &amp; AI First-Aid
            </p>
          </div>
        </div>

        <button
          type="button"
          onClick={onOpenContactsModal}
          className="btn-3d-white min-h-[44px] px-4 py-2 rounded-full font-bold text-xs sm:text-sm inline-flex items-center gap-2 whitespace-nowrap"
        >
          <Edit3 className="w-4 h-4 text-teal-600 shrink-0" aria-hidden="true" />
          <span>
            Patient: {profile.patientName} ({profile.bloodGroup})
          </span>
        </button>
      </div>

      {/* 1. GIANT HARDCODED 108 AMBULANCE & 112 EMERGENCY STRIP */}
      <section aria-label="Direct Emergency Helplines" className="grid grid-cols-1 sm:grid-cols-2 gap-4">
        <a
          href="tel:108"
          className="btn-3d-red min-h-[70px] px-6 py-4 rounded-3xl font-extrabold text-lg sm:text-xl flex items-center justify-center gap-3 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-red-600"
        >
          <PhoneCall className="w-6 h-6 shrink-0" aria-hidden="true" />
          <span>CALL 108 AMBULANCE NOW</span>
        </a>

        <a
          href="tel:112"
          className="btn-3d-amber min-h-[70px] px-6 py-4 rounded-3xl font-extrabold text-lg sm:text-xl flex items-center justify-center gap-3 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-amber-500"
        >
          <PhoneCall className="w-6 h-6 shrink-0" aria-hidden="true" />
          <span>CALL 112 NATIONAL EMERGENCY</span>
        </a>
      </section>

      {/* Main 2-Column Emergency Workspace */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        {/* LEFT COLUMN: Family Live GPS SOS + 110 BPM CPR Pacer */}
        <div className="lg:col-span-5 space-y-6">
          {/* 2. ONE-TOUCH FAMILY SOS & LIVE GPS */}
          <section
            aria-label="Family SOS and Live GPS Alert"
            className="glass-card-3d rounded-3xl border-rose-200 p-5 space-y-4"
          >
            <div className="flex items-start justify-between gap-3">
              <div>
                <h2 className="text-lg font-extrabold text-[#0F172A]">
                  1-Touch Family SOS &amp; Live GPS
                </h2>
                <p className="text-xs text-slate-600 mt-0.5">
                  Sends Patient Medical ID + Google Maps GPS link via WhatsApp &amp; SMS
                </p>
              </div>
              <button
                type="button"
                onClick={onOpenContactsModal}
                className="btn-3d-white min-h-[36px] px-3 py-1 rounded-full text-xs font-bold whitespace-nowrap"
              >
                Edit ICE
              </button>
            </div>

            <button
              type="button"
              onClick={handleFetchGpsAndPrepareSos}
              disabled={gpsStatus === "locating"}
              className="btn-3d-red w-full min-h-[60px] px-5 py-3.5 rounded-full disabled:opacity-55 font-extrabold text-base inline-flex items-center justify-center gap-2.5"
            >
              <MapPin className="w-5 h-5 shrink-0" aria-hidden="true" />
              <span>
                {gpsStatus === "locating"
                  ? "Fetching Live GPS Location…"
                  : gpsStatus === "ready"
                  ? "Refresh Live GPS & SOS Links"
                  : "SEND SOS & LIVE GPS TO FAMILY"}
              </span>
            </button>

            {gpsStatus === "ready" && coords && (
              <div className="space-y-3.5 pt-3 border-t border-slate-200/80 animate-fade-in-up">
                <div className="p-3.5 rounded-2xl bg-slate-50 border border-slate-200 flex items-center justify-between gap-2 text-xs">
                  <div className="min-w-0">
                    <p className="font-bold text-emerald-700">
                      {isFallbackLocation
                        ? "Approx Location Ready (GPS blocked)"
                        : "Live GPS Locked"}
                    </p>
                    <a
                      href={mapsUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="font-mono text-blue-600 hover:underline truncate block mt-0.5 font-medium"
                    >
                      {mapsUrl}
                    </a>
                  </div>
                  <button
                    type="button"
                    onClick={() => void handleCopySos()}
                    className="btn-3d-white min-h-[36px] px-3 py-1 rounded-full text-xs font-bold inline-flex items-center gap-1.5 shrink-0"
                  >
                    {copiedSos ? (
                      <>
                        <Check className="w-3.5 h-3.5 text-emerald-600" aria-hidden="true" />
                        <span>Copied</span>
                      </>
                    ) : (
                      <>
                        <ClipboardCopy className="w-3.5 h-3.5" aria-hidden="true" />
                        <span>Copy</span>
                      </>
                    )}
                  </button>
                </div>

                {/* 1-Tap WhatsApp, SMS & Call cards for both saved contacts */}
                <div className="space-y-2.5">
                  {contacts.map((contact, idx) => (
                    <div
                      key={`${contact.name}-${idx}`}
                      className="p-3.5 rounded-2xl bg-white border border-slate-200 shadow-xs space-y-2.5"
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-sm font-extrabold text-[#0F172A] truncate">
                          {contact.name}
                        </span>
                        <a
                          href={buildTelHref(contact.phone)}
                          className="font-mono text-xs font-bold text-teal-700 hover:underline tabular-nums shrink-0"
                        >
                          {contact.phone}
                        </a>
                      </div>
                      <div className="grid grid-cols-2 gap-2">
                        <a
                          href={buildWhatsAppUrl(contact.phone, sosMessage)}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="btn-3d-emerald min-h-[46px] px-3 py-2 rounded-full font-extrabold text-xs sm:text-sm inline-flex items-center justify-center gap-1.5"
                        >
                          <MessageCircle className="w-4 h-4 shrink-0" aria-hidden="true" />
                          <span>WhatsApp SOS</span>
                        </a>
                        <a
                          href={buildSmsUrl(contact.phone, sosMessage)}
                          className="btn-3d-blue min-h-[46px] px-3 py-2 rounded-full font-extrabold text-xs sm:text-sm inline-flex items-center justify-center gap-1.5"
                        >
                          <MessageSquare className="w-4 h-4 shrink-0" aria-hidden="true" />
                          <span>Send SMS</span>
                        </a>
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            )}
          </section>

          {/* 3. CPR 110 BPM RHYTHM METRONOME (WEB AUDIO API) */}
          <section
            aria-label="CPR 110 BPM Rhythm Pacer"
            className={`glass-card-3d rounded-3xl p-5 space-y-4 transition-colors ${
              cprActive ? "bg-rose-50/90 border-rose-300" : ""
            }`}
          >
            <div className="flex items-center justify-between gap-3">
              <div className="flex items-center gap-3">
                <div
                  className={`w-12 h-12 rounded-2xl border flex items-center justify-center shrink-0 transition-transform shadow-sm ${
                    cprActive
                      ? "bg-red-600 border-red-500 text-white"
                      : "bg-rose-50 border-rose-200 text-red-600"
                  } ${cprPulseTick ? "scale-110" : "scale-100"}`}
                >
                  <HeartPulse className="w-6 h-6" aria-hidden="true" />
                </div>
                <div>
                  <h2 className="text-base font-extrabold text-[#0F172A]">
                    CPR Rhythm Beat (110 BPM)
                  </h2>
                  <p className="text-xs text-[#334155]">
                    Push hard &amp; fast in center of chest · 30 compressions cycle
                  </p>
                </div>
              </div>

              {cprActive && (
                <div className="text-right shrink-0">
                  <div className="font-mono text-2xl font-extrabold text-red-600 tabular-nums leading-none">
                    {((cprBeatCount - 1) % 30) + 1}
                    <span className="text-xs text-slate-500 font-normal">/30</span>
                  </div>
                  <span className="text-[11px] font-mono font-bold text-slate-600 tabular-nums">
                    Total: {cprBeatCount}
                  </span>
                </div>
              )}
            </div>

            <button
              type="button"
              onClick={toggleCprMetronome}
              className={`w-full min-h-[54px] px-5 py-3 rounded-full font-extrabold text-sm sm:text-base inline-flex items-center justify-center gap-2 ${
                cprActive ? "btn-3d-amber" : "btn-3d-white"
              }`}
            >
              {cprActive ? (
                <>
                  <Square className="w-4 h-4 fill-current shrink-0" aria-hidden="true" />
                  <span>Stop CPR Beat (110 BPM Active)</span>
                </>
              ) : (
                <>
                  <HeartPulse className="w-5 h-5 text-red-600 shrink-0" aria-hidden="true" />
                  <span>Start CPR Rhythm Beat (110 BPM)</span>
                </>
              )}
            </button>
          </section>
        </div>

        {/* RIGHT COLUMN: Visual Injury & Golden-Hour First-Aid Triage */}
        <div className="lg:col-span-7 space-y-5">
          {/* Quick Injury Chips + Photo Upload */}
          <section
            aria-label="Visual Injury and Golden-Hour First-Aid Triage"
            className="glass-card-3d rounded-3xl p-5 space-y-4"
          >
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <h2 className="text-lg font-extrabold text-[#0F172A]">
                  Golden-Hour First-Aid Triage (3–5s)
                </h2>
                <p className="text-xs sm:text-sm text-[#334155]">
                  Tap an emergency below or capture/upload an injury photo for immediate Do&apos;s &amp; Don&apos;ts
                </p>
              </div>
              <span className="font-mono text-xs font-bold text-teal-700 inline-flex items-center gap-1">
                <Zap className="w-3.5 h-3.5" aria-hidden="true" />
                <span>Fast Flash Mode</span>
              </span>
            </div>

            {/* 4 Quick 3D Chips */}
            <div className="grid grid-cols-2 gap-2.5">
              {QUICK_INJURY_CHIPS.map((chip) => {
                const isActive = activeChipId === chip.id;
                return (
                  <button
                    key={chip.id}
                    type="button"
                    disabled={isTriaging}
                    onClick={() => {
                      setTriageDoc(null);
                      void runTriage({ scenarioText: chip.prompt, chipId: chip.id });
                    }}
                    className={`card-3d-tilt min-h-[54px] px-4 py-2.5 rounded-2xl border text-left font-bold text-sm disabled:opacity-50 ${
                      isActive
                        ? "btn-3d-red border-transparent"
                        : "bg-white border-slate-200 hover:border-rose-300 text-[#0F172A] shadow-xs"
                    }`}
                  >
                    {chip.label}
                  </button>
                );
              })}
            </div>

            {/* Injury Photo Capture / Upload */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 pt-1">
              <input
                ref={cameraInputRef}
                type="file"
                accept="image/*"
                capture="environment"
                onChange={(e) => void handleInjuryFileSelect(e)}
                className="sr-only"
              />
              <input
                ref={fileInputRef}
                type="file"
                accept="image/jpeg,image/png,image/webp"
                onChange={(e) => void handleInjuryFileSelect(e)}
                className="sr-only"
              />
              <button
                type="button"
                disabled={isTriaging}
                onClick={() => cameraInputRef.current?.click()}
                className="btn-3d-teal min-h-[48px] px-5 py-2.5 rounded-full disabled:opacity-50 font-extrabold text-sm inline-flex items-center justify-center gap-2"
              >
                <Camera className="w-4 h-4 shrink-0" aria-hidden="true" />
                <span>Capture Injury Photo</span>
              </button>
              <button
                type="button"
                disabled={isTriaging}
                onClick={() => fileInputRef.current?.click()}
                className="btn-3d-white min-h-[48px] px-5 py-2.5 rounded-full disabled:opacity-50 font-bold text-sm inline-flex items-center justify-center gap-2"
              >
                <Upload className="w-4 h-4 shrink-0 text-blue-600" aria-hidden="true" />
                <span>Upload Photo (Auto-800px)</span>
              </button>
            </div>

            {triageDoc && (
              <div className="pt-3 border-t border-slate-200/80 space-y-2">
                <div className="flex items-center justify-between text-xs text-slate-600">
                  <span className="font-bold text-[#0F172A] truncate">{triageDoc.name}</span>
                  {triageDoc.compressedKB && (
                    <span className="font-mono font-bold text-teal-700 tabular-nums shrink-0">
                      {triageDoc.compressedKB} KB compressed
                    </span>
                  )}
                </div>
                <div className="relative rounded-2xl overflow-hidden bg-slate-900 border border-slate-200 shadow-xs">
                  {isTriaging && (
                    <div
                      aria-hidden="true"
                      className="pointer-events-none absolute inset-0 z-10 overflow-hidden bg-teal-950/15"
                    >
                      <div className="animate-laser-sweep absolute inset-x-0 top-0 h-full">
                        <div className="h-[3px] w-full bg-gradient-to-r from-transparent via-rose-400 to-transparent shadow-[0_0_18px_4px_rgba(244,63,94,0.75)]" />
                        <div className="h-12 w-full bg-gradient-to-b from-rose-400/25 to-transparent" />
                      </div>
                    </div>
                  )}
                  <img
                    src={triageDoc.previewUrl}
                    alt={`Emergency assessment preview: ${triageDoc.name}`}
                    className="w-full max-h-[210px] object-contain"
                  />
                </div>
              </div>
            )}
          </section>

          {/* Live Loading Timer */}
          {isTriaging && (
            <section
              aria-live="polite"
              aria-busy="true"
              className="glass-card-3d rounded-3xl border-rose-200 p-6 space-y-4 animate-fade-in-up"
            >
              <div className="flex items-center justify-between gap-3">
                <div className="inline-flex items-center gap-2 px-3.5 py-1.5 rounded-full bg-rose-50 border border-rose-200 text-sm font-extrabold text-rose-700">
                  <Timer className="w-4 h-4 animate-pulse" aria-hidden="true" />
                  <span className="font-mono tabular-nums">
                    ⚡ Analyzing Emergency… {elapsedSec.toFixed(1)}s
                  </span>
                </div>
                <span className="text-xs font-semibold text-slate-500">Low-latency Flash Triage</span>
              </div>
              <div className="space-y-2.5">
                <div className="h-6 w-2/3 rounded-xl bg-slate-200/80 animate-pulse" />
                <div className="h-14 w-full rounded-2xl bg-slate-100 animate-pulse" />
                <div className="h-14 w-full rounded-2xl bg-slate-100 animate-pulse" />
              </div>
            </section>
          )}

          {/* Error Banner */}
          {triageError && !isTriaging && (
            <div
              role="alert"
              className="glass-card-3d rounded-3xl border-red-300 bg-red-50/90 p-5 text-sm font-semibold text-red-800"
            >
              {triageError}
            </div>
          )}

          {/* Triage Result */}
          {triageResult && severityMeta && !isTriaging && (
            <section
              aria-label="Emergency Triage Guidance"
              className="space-y-4 animate-fade-in-up"
            >
              {/* Severity Header + Voice Readout */}
              <div className={`glass-card-3d rounded-3xl border p-5 space-y-4 ${severityMeta.panel}`}>
                <div className="flex flex-wrap items-center justify-between gap-2.5">
                  <span
                    className={`inline-flex items-center gap-2 px-4 py-1.5 rounded-full text-xs sm:text-sm font-extrabold tracking-wide shadow-xs ${severityMeta.badge}`}
                  >
                    <AlertOctagon className="w-4 h-4 shrink-0" aria-hidden="true" />
                    <span>{severityMeta.label}</span>
                  </span>

                  {finalLatencySec !== null && (
                    <span className="inline-flex items-center gap-1 font-mono text-xs font-bold text-teal-700 tabular-nums">
                      <Zap className="w-3.5 h-3.5 text-teal-600" aria-hidden="true" />
                      <span>Verified in {finalLatencySec.toFixed(1)}s</span>
                    </span>
                  )}
                </div>

                <h3 className="text-xl sm:text-2xl font-extrabold text-[#0F172A] leading-snug">
                  {triageResult.injury_summary}
                </h3>

                <div className="flex flex-wrap items-center gap-3 pt-3 border-t border-slate-200/80">
                  <button
                    type="button"
                    onClick={() => {
                      if (isSpeakingGuide) {
                        stopSpeaking();
                        setIsSpeakingGuide(false);
                      } else {
                        speakGuide(triageResult.spoken_emergency_guide);
                      }
                    }}
                    className={`min-h-[48px] px-5 py-2.5 rounded-full font-extrabold text-sm inline-flex items-center gap-2.5 ${
                      isSpeakingGuide ? "btn-3d-amber" : "btn-3d-teal"
                    }`}
                  >
                    {isSpeakingGuide ? (
                      <>
                        <Square className="w-4 h-4 fill-current" aria-hidden="true" />
                        <span>Stop Voice Guide</span>
                        <AudioWaveBars active />
                      </>
                    ) : (
                      <>
                        <Volume2 className="w-5 h-5" aria-hidden="true" />
                        <span>Suniye — Hands-Free First-Aid</span>
                      </>
                    )}
                  </button>
                  <p className="text-sm text-[#334155] font-medium flex-1 min-w-[200px]">
                    {triageResult.spoken_emergency_guide}
                  </p>
                </div>
              </div>

              {/* Immediate DO's & Strict DON'Ts Grid */}
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                <div className="glass-card-3d card-3d-tilt rounded-3xl border-emerald-200 bg-emerald-50/40 p-5 space-y-3">
                  <div className="flex items-center gap-2 text-emerald-700 font-extrabold text-base">
                    <CheckCircle2 className="w-5 h-5 shrink-0" aria-hidden="true" />
                    <span>IMMEDIATE DO&apos;S (TURANT KAREIN)</span>
                  </div>
                  <ol className="space-y-2.5">
                    {triageResult.immediate_dos.map((step, i) => (
                      <li key={i} className="flex items-start gap-2.5 text-sm sm:text-base text-[#0F172A] font-medium leading-relaxed">
                        <span className="font-mono text-xs font-extrabold text-emerald-700 mt-1 shrink-0 tabular-nums">
                          {String(i + 1).padStart(2, "0")}
                        </span>
                        <span>{step}</span>
                      </li>
                    ))}
                  </ol>
                </div>

                <div className="glass-card-3d card-3d-tilt rounded-3xl border-red-200 bg-red-50/55 p-5 space-y-3">
                  <div className="flex items-center gap-2 text-red-700 font-extrabold text-base">
                    <XCircle className="w-5 h-5 shrink-0" aria-hidden="true" />
                    <span>STRICT DON&apos;TS (YEH BILKUL NA KAREIN)</span>
                  </div>
                  <ul className="space-y-2.5">
                    {triageResult.strict_donts.map((dont, i) => (
                      <li key={i} className="flex items-start gap-2.5 text-sm sm:text-base text-[#0F172A] font-medium leading-relaxed">
                        <span className="font-mono text-xs font-extrabold text-red-600 mt-1 shrink-0">
                          ✕
                        </span>
                        <span>{dont}</span>
                      </li>
                    ))}
                  </ul>
                </div>
              </div>

              {/* Hospital Handover Note */}
              {triageResult.hospital_handover_note && (
                <div className="glass-card-3d rounded-3xl p-5 space-y-2">
                  <div className="flex items-center gap-2 text-sm font-extrabold text-blue-700">
                    <Stethoscope className="w-4 h-4 shrink-0" aria-hidden="true" />
                    <span>Doctor / Ambulance Handover Summary</span>
                  </div>
                  <p className="text-sm sm:text-base text-[#334155] leading-relaxed font-medium">
                    {triageResult.hospital_handover_note}
                  </p>
                </div>
              )}
            </section>
          )}
        </div>
      </div>
    </div>
  );
};
