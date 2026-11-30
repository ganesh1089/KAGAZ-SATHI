import React, { useCallback, useEffect, useRef, useState } from "react";
import {
  AlertTriangle,
  Camera,
  CameraOff,
  ClipboardPen,
  FileText,
  HeartPulse,
  ReceiptIndianRupee,
  RefreshCw,
  ScanLine,
  ShieldCheck,
  Upload,
  Zap,
} from "lucide-react";
import type { ScannedDocument } from "../types";
import {
  DEMO_SCENARIOS,
  type DemoScenarioId,
  type DemoScenarioMeta,
} from "../utils/canvasDemos";
import { compressImageFile, compressSourceToJpeg } from "../utils/imageCompress";

export type InputTab = "camera" | "upload" | "demos";

interface ScannerPanelProps {
  activeTab: InputTab;
  onTabChange: (tab: InputTab) => void;
  currentDoc: ScannedDocument | null;
  isAnalyzing: boolean;
  activeDemoId: DemoScenarioId | null;
  onDocumentReady: (doc: ScannedDocument) => void;
  onRunDemo: (demo: DemoScenarioMeta) => void;
}

const ACCEPTED_MIME_TYPES = [
  "image/jpeg",
  "image/jpg",
  "image/png",
  "image/webp",
  "application/pdf",
];

const LaserScanOverlay: React.FC = () => (
  <div
    aria-hidden="true"
    className="pointer-events-none absolute inset-0 z-10 overflow-hidden bg-teal-950/12"
  >
    <div className="animate-laser-sweep absolute inset-x-0 top-0 h-full">
      <div className="h-[3px] w-full bg-gradient-to-r from-transparent via-teal-400 to-transparent shadow-[0_0_18px_4px_rgba(20,184,166,0.75)]" />
      <div className="h-14 w-full bg-gradient-to-b from-teal-400/25 to-transparent" />
    </div>
    <div className="absolute bottom-3 left-1/2 -translate-x-1/2 px-3.5 py-1.5 rounded-full bg-white/92 backdrop-blur-md border border-teal-200 shadow-md text-xs font-extrabold text-teal-800 whitespace-nowrap">
      ⚡ Scanning text, salts &amp; clauses…
    </div>
  </div>
);

export const ScannerPanel: React.FC<ScannerPanelProps> = ({
  activeTab,
  onTabChange,
  currentDoc,
  isAnalyzing,
  activeDemoId,
  onDocumentReady,
  onRunDemo,
}) => {
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const motionCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const prevFrameRef = useRef<Uint8ClampedArray | null>(null);
  const stableTicksRef = useRef<number>(0);
  const streamRef = useRef<MediaStream | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const [cameraActive, setCameraActive] = useState(false);
  const [cameraError, setCameraError] = useState<string | null>(null);
  const [facingMode, setFacingMode] = useState<"environment" | "user">("environment");
  const [autoDetect, setAutoDetect] = useState(false);
  const [steadyProgress, setSteadyProgress] = useState(0);

  const [isDragging, setIsDragging] = useState(false);
  const [uploadError, setUploadError] = useState<string | null>(null);

  const stopCamera = useCallback(() => {
    if (streamRef.current) {
      streamRef.current.getTracks().forEach((track) => track.stop());
      streamRef.current = null;
    }
    if (videoRef.current) {
      videoRef.current.srcObject = null;
    }
    setCameraActive(false);
    setSteadyProgress(0);
    stableTicksRef.current = 0;
    prevFrameRef.current = null;
  }, []);

  const startCamera = useCallback(
    async (requestedFacing: "environment" | "user" = facingMode) => {
      setCameraError(null);
      if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) {
        setCameraError(
          "Webcam is unavailable in this browser. Switch to Upload Photo / Bill or 5 Instant Demos."
        );
        return;
      }

      stopCamera();
      try {
        let stream: MediaStream;
        try {
          stream = await navigator.mediaDevices.getUserMedia({
            video: {
              facingMode: { ideal: requestedFacing },
              width: { ideal: 1280 },
              height: { ideal: 720 },
            },
            audio: false,
          });
        } catch {
          stream = await navigator.mediaDevices.getUserMedia({
            video: true,
            audio: false,
          });
        }

        streamRef.current = stream;
        if (videoRef.current) {
          videoRef.current.srcObject = stream;
          await videoRef.current.play();
        }
        setCameraActive(true);
      } catch (err) {
        const name = (err as { name?: string })?.name;
        if (name === "NotAllowedError" || name === "PermissionDeniedError") {
          setCameraError(
            "Camera permission was blocked. Allow camera access in your browser bar, or test immediately with 5 Instant Demos."
          );
        } else {
          setCameraError(
            "No live webcam found right now. Upload a medicine photo / bill or run a 1-Click Demo Scenario."
          );
        }
        setCameraActive(false);
      }
    },
    [facingMode, stopCamera]
  );

  useEffect(() => {
    if (activeTab !== "camera") {
      stopCamera();
    }
    return () => {
      stopCamera();
    };
  }, [activeTab, stopCamera]);

  const captureCurrentFrame = useCallback(() => {
    const video = videoRef.current;
    if (!video || video.readyState < 2) return;

    const compressed = compressSourceToJpeg(
      video,
      video.videoWidth || 1280,
      video.videoHeight || 720
    );

    setSteadyProgress(0);
    stableTicksRef.current = 0;

    onDocumentReady({
      id: `cam-${Date.now()}`,
      name: `Webcam Scan (${new Date().toLocaleTimeString("en-IN", {
        hour: "2-digit",
        minute: "2-digit",
      })})`,
      mimeType: compressed.mimeType,
      base64Data: compressed.base64Data,
      previewUrl: compressed.dataUrl,
      source: "camera",
      compressedKB: compressed.compressedKB,
    });
  }, [onDocumentReady]);

  // Steady-hold auto-detect watcher
  useEffect(() => {
    if (!autoDetect || !cameraActive || isAnalyzing || activeTab !== "camera") {
      setSteadyProgress(0);
      stableTicksRef.current = 0;
      prevFrameRef.current = null;
      return;
    }

    const interval = window.setInterval(() => {
      const video = videoRef.current;
      const motionCanvas = motionCanvasRef.current;
      if (!video || !motionCanvas || video.readyState < 2) return;

      const w = 96;
      const h = 54;
      motionCanvas.width = w;
      motionCanvas.height = h;
      const ctx = motionCanvas.getContext("2d", { willReadFrequently: true });
      if (!ctx) return;

      ctx.drawImage(video, 0, 0, w, h);
      const pixels = ctx.getImageData(0, 0, w, h).data;

      let lumaSum = 0;
      let edgeEnergy = 0;
      for (let i = 0; i < pixels.length; i += 16) {
        const luma = 0.299 * pixels[i] + 0.587 * pixels[i + 1] + 0.114 * pixels[i + 2];
        lumaSum += luma;
        if (i >= 16) {
          const prevLuma =
            0.299 * pixels[i - 16] +
            0.587 * pixels[i - 15] +
            0.114 * pixels[i - 14];
          edgeEnergy += Math.abs(luma - prevLuma);
        }
      }
      const sampleCount = pixels.length / 16;
      const hasSubject = lumaSum / sampleCount > 28 && edgeEnergy / sampleCount > 5.5;

      if (!hasSubject) {
        stableTicksRef.current = 0;
        setSteadyProgress(0);
        prevFrameRef.current = new Uint8ClampedArray(pixels);
        return;
      }

      if (prevFrameRef.current && prevFrameRef.current.length === pixels.length) {
        let diffSum = 0;
        for (let i = 0; i < pixels.length; i += 16) {
          diffSum +=
            Math.abs(pixels[i] - prevFrameRef.current[i]) +
            Math.abs(pixels[i + 1] - prevFrameRef.current[i + 1]) +
            Math.abs(pixels[i + 2] - prevFrameRef.current[i + 2]);
        }
        const avgDiff = diffSum / (sampleCount * 3);

        if (avgDiff < 12) {
          stableTicksRef.current += 1;
          setSteadyProgress(Math.min(100, Math.round((stableTicksRef.current / 5) * 100)));
          if (stableTicksRef.current >= 5) {
            captureCurrentFrame();
            setAutoDetect(false);
          }
        } else {
          stableTicksRef.current = 0;
          setSteadyProgress(0);
        }
      }

      prevFrameRef.current = new Uint8ClampedArray(pixels);
    }, 320);

    return () => window.clearInterval(interval);
  }, [autoDetect, cameraActive, isAnalyzing, activeTab, captureCurrentFrame]);

  const handleFlipCamera = () => {
    const next = facingMode === "environment" ? "user" : "environment";
    setFacingMode(next);
    if (cameraActive) {
      void startCamera(next);
    }
  };

  const processFile = useCallback(
    async (file: File) => {
      setUploadError(null);
      const normalizedType = file.type.toLowerCase();
      if (!ACCEPTED_MIME_TYPES.includes(normalizedType)) {
        setUploadError("Please upload a JPG, PNG, WebP image or a PDF bill.");
        return;
      }
      if (file.size > 15 * 1024 * 1024) {
        setUploadError("File exceeds 15 MB. Please select a smaller photo or PDF.");
        return;
      }

      if (normalizedType === "application/pdf") {
        const reader = new FileReader();
        reader.onload = () => {
          if (typeof reader.result !== "string") {
            setUploadError("Could not read this PDF file.");
            return;
          }
          const dataUrl = reader.result;
          const base64Data = dataUrl.includes(",") ? dataUrl.split(",")[1] : dataUrl;
          onDocumentReady({
            id: `upload-${Date.now()}`,
            name: file.name,
            mimeType: "application/pdf",
            base64Data,
            previewUrl: dataUrl,
            source: "upload",
            compressedKB: Math.max(1, Math.round(file.size / 1024)),
          });
        };
        reader.onerror = () => setUploadError("Failed to read PDF. Please try again.");
        reader.readAsDataURL(file);
        return;
      }

      try {
        const compressed = await compressImageFile(file);
        onDocumentReady({
          id: `upload-${Date.now()}`,
          name: file.name,
          mimeType: compressed.mimeType,
          base64Data: compressed.base64Data,
          previewUrl: compressed.dataUrl,
          source: "upload",
          compressedKB: compressed.compressedKB,
        });
      } catch {
        setUploadError("Failed to compress image. Please try another photo.");
      }
    },
    [onDocumentReady]
  );

  const handleFileInputChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (file) void processFile(file);
    e.target.value = "";
  };

  const handleDrop = (e: React.DragEvent<HTMLDivElement>) => {
    e.preventDefault();
    setIsDragging(false);
    const file = e.dataTransfer.files?.[0];
    if (file) void processFile(file);
  };

  return (
    <section
      id="scanner"
      aria-label="Document & Medicine Input Studio"
      className="glass-card-3d rounded-3xl overflow-hidden"
    >
      {/* 3 Input Mode Tabs */}
      <div className="p-4 border-b border-slate-200/80 bg-white/60">
        <div
          role="tablist"
          aria-label="Choose input source"
          className="grid grid-cols-3 gap-1.5 p-1.5 bg-slate-100/90 border border-slate-200/80 rounded-2xl"
        >
          <button
            type="button"
            role="tab"
            aria-selected={activeTab === "camera"}
            onClick={() => onTabChange("camera")}
            className={`min-h-[44px] px-2.5 py-2 rounded-xl text-xs sm:text-sm font-bold inline-flex items-center justify-center gap-1.5 transition-all whitespace-nowrap focus-visible:outline-2 focus-visible:outline-teal-600 ${
              activeTab === "camera"
                ? "bg-white text-[#0F172A] shadow-sm border border-slate-200/80"
                : "text-slate-600 hover:text-[#0F172A]"
            }`}
          >
            <Camera className="w-4 h-4 shrink-0 text-teal-600" aria-hidden="true" />
            <span className="truncate">Webcam</span>
          </button>

          <button
            type="button"
            role="tab"
            aria-selected={activeTab === "upload"}
            onClick={() => onTabChange("upload")}
            className={`min-h-[44px] px-2.5 py-2 rounded-xl text-xs sm:text-sm font-bold inline-flex items-center justify-center gap-1.5 transition-all whitespace-nowrap focus-visible:outline-2 focus-visible:outline-teal-600 ${
              activeTab === "upload"
                ? "bg-white text-[#0F172A] shadow-sm border border-slate-200/80"
                : "text-slate-600 hover:text-[#0F172A]"
            }`}
          >
            <Upload className="w-4 h-4 shrink-0 text-blue-600" aria-hidden="true" />
            <span className="truncate">Upload</span>
          </button>

          <button
            type="button"
            role="tab"
            aria-selected={activeTab === "demos"}
            onClick={() => onTabChange("demos")}
            className={`min-h-[44px] px-2.5 py-2 rounded-xl text-xs sm:text-sm font-bold inline-flex items-center justify-center gap-1.5 transition-all whitespace-nowrap focus-visible:outline-2 focus-visible:outline-teal-600 ${
              activeTab === "demos"
                ? "bg-gradient-to-r from-teal-600 to-blue-600 text-white shadow-sm"
                : "text-slate-600 hover:text-[#0F172A]"
            }`}
          >
            <Zap className="w-4 h-4 shrink-0" aria-hidden="true" />
            <span className="truncate">5 Demos</span>
          </button>
        </div>
      </div>

      {/* Tab Content */}
      <div className="p-4 sm:p-5 space-y-5">
        {/* TAB 1: LIVE WEBCAM */}
        {activeTab === "camera" && (
          <div className="space-y-4">
            <div className="relative aspect-video w-full rounded-2xl overflow-hidden bg-slate-900 border border-slate-200 shadow-inner">
              <video
                ref={videoRef}
                playsInline
                muted
                className={`w-full h-full object-cover ${cameraActive ? "block" : "hidden"}`}
              />

              {/* Animated Laser Scan Line while Analyzing */}
              {isAnalyzing && <LaserScanOverlay />}

              {/* Document framing guide box */}
              <div
                aria-hidden="true"
                className="pointer-events-none absolute inset-4 sm:inset-6 border border-teal-400/35 rounded-xl"
              >
                <span className="absolute -top-[1px] -left-[1px] w-7 h-7 border-t-[3px] border-l-[3px] border-teal-400 rounded-tl-xl" />
                <span className="absolute -top-[1px] -right-[1px] w-7 h-7 border-t-[3px] border-r-[3px] border-teal-400 rounded-tr-xl" />
                <span className="absolute -bottom-[1px] -left-[1px] w-7 h-7 border-b-[3px] border-l-[3px] border-teal-400 rounded-bl-xl" />
                <span className="absolute -bottom-[1px] -right-[1px] w-7 h-7 border-b-[3px] border-r-[3px] border-teal-400 rounded-br-xl" />
              </div>

              {cameraActive && (
                <>
                  <div className="absolute top-3 left-3 px-2.5 py-1 rounded-lg bg-white/90 backdrop-blur-sm border border-slate-200 text-[11px] font-mono font-semibold text-slate-800 tabular-nums shadow-xs">
                    HD 1280×720 · Un-mirrored
                  </div>
                  <button
                    type="button"
                    onClick={handleFlipCamera}
                    aria-label="Switch front or rear camera"
                    className="absolute top-3 right-3 min-h-[44px] min-w-[44px] rounded-xl bg-white/90 hover:bg-white border border-slate-200 text-slate-800 flex items-center justify-center transition-colors shadow-sm"
                  >
                    <RefreshCw className="w-4 h-4" aria-hidden="true" />
                  </button>
                </>
              )}

              {cameraActive && autoDetect && (
                <div className="absolute inset-x-4 bottom-4 flex items-center justify-between gap-3 px-3.5 py-2.5 rounded-xl bg-white/92 backdrop-blur-md border border-slate-200 shadow-md">
                  <span className="text-xs font-semibold text-slate-800">
                    {steadyProgress > 0
                      ? "Holding steady — scanning automatically…"
                      : "Place medicine strips or bill inside framing guide"}
                  </span>
                  <div className="w-20 h-2 bg-slate-200 rounded-full overflow-hidden shrink-0">
                    <div
                      className="h-full bg-teal-500 transition-transform duration-150 origin-left"
                      style={{ transform: `scaleX(${steadyProgress / 100})` }}
                    />
                  </div>
                </div>
              )}

              {!cameraActive && (
                <div className="absolute inset-0 flex flex-col items-center justify-center p-5 text-center bg-gradient-to-br from-slate-50 via-blue-50/70 to-teal-50/70">
                  <div className="w-14 h-14 rounded-2xl bg-white border border-teal-100 shadow-md flex items-center justify-center mb-3 text-teal-600">
                    {cameraError ? (
                      <CameraOff className="w-6 h-6 text-amber-500" aria-hidden="true" />
                    ) : (
                      <Camera className="w-6 h-6" aria-hidden="true" />
                    )}
                  </div>
                  <p className="text-base font-extrabold text-[#0F172A] mb-1">
                    {cameraError ? "Camera Unavailable" : "HD Medicine & Bill Scanner"}
                  </p>
                  <p className="text-sm text-[#334155] max-w-sm leading-relaxed mb-4">
                    {cameraError ||
                      "Hold 1 or 2 medicine strips side-by-side or a hospital bill inside the guide frame."}
                  </p>
                  <div className="flex flex-wrap items-center justify-center gap-2.5">
                    <button
                      type="button"
                      onClick={() => void startCamera()}
                      className="btn-3d-teal min-h-[44px] px-5 py-2.5 rounded-full font-bold text-sm whitespace-nowrap"
                    >
                      {cameraError ? "Retry Camera" : "Start HD Webcam"}
                    </button>
                    <button
                      type="button"
                      onClick={() => onTabChange("demos")}
                      className="btn-3d-white min-h-[44px] px-4 py-2.5 rounded-full font-semibold text-sm whitespace-nowrap"
                    >
                      Try 5 Instant Demos
                    </button>
                  </div>
                </div>
              )}
            </div>

            {/* Auto-Detect Switch + Primary Scan & Analyze CTA */}
            <div className="flex items-center justify-between gap-3 px-4 py-3 rounded-2xl bg-slate-50/90 border border-slate-200/80">
              <div className="min-w-0">
                <p className="text-xs font-bold text-[#0F172A]">Auto-Detect Steady Capture</p>
                <p className="text-xs text-slate-500 truncate">
                  Captures automatically when paper stays still
                </p>
              </div>
              <button
                type="button"
                role="switch"
                aria-checked={autoDetect}
                disabled={!cameraActive || isAnalyzing}
                onClick={() => setAutoDetect((prev) => !prev)}
                className={`min-h-[38px] px-3.5 py-1.5 rounded-full border text-xs font-bold inline-flex items-center gap-1.5 transition-colors whitespace-nowrap shrink-0 disabled:opacity-45 ${
                  autoDetect
                    ? "bg-teal-50 border-teal-400 text-teal-800"
                    : "bg-white border-slate-300 text-slate-600"
                }`}
              >
                <ScanLine className="w-3.5 h-3.5" aria-hidden="true" />
                <span>{autoDetect ? "On" : "Off"}</span>
              </button>
            </div>

            <div className="flex items-center gap-2.5">
              <button
                type="button"
                disabled={!cameraActive || isAnalyzing}
                onClick={captureCurrentFrame}
                className="btn-3d-teal flex-1 min-h-[54px] px-5 py-3 rounded-full disabled:opacity-45 font-extrabold text-base inline-flex items-center justify-center gap-2.5 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-teal-600 whitespace-nowrap"
              >
                <Camera className="w-5 h-5 shrink-0" aria-hidden="true" />
                <span>{isAnalyzing ? "Auditing Salts & Bill…" : "Scan & Analyze"}</span>
              </button>

              {cameraActive && (
                <button
                  type="button"
                  onClick={stopCamera}
                  className="btn-3d-white min-h-[54px] px-5 py-3 rounded-full font-bold text-sm whitespace-nowrap shrink-0"
                >
                  Stop
                </button>
              )}
            </div>

            <canvas ref={motionCanvasRef} className="hidden" />
          </div>
        )}

        {/* TAB 2: UPLOAD PHOTO / BILL */}
        {activeTab === "upload" && (
          <div className="space-y-4">
            <div
              onDragOver={(e) => {
                e.preventDefault();
                setIsDragging(true);
              }}
              onDragLeave={() => setIsDragging(false)}
              onDrop={handleDrop}
              onClick={() => fileInputRef.current?.click()}
              role="button"
              tabIndex={0}
              onKeyDown={(e) => {
                if (e.key === "Enter" || e.key === " ") {
                  e.preventDefault();
                  fileInputRef.current?.click();
                }
              }}
              className={`rounded-2xl border-2 border-dashed p-7 sm:p-8 text-center cursor-pointer transition-all focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-teal-600 ${
                isDragging
                  ? "border-teal-500 bg-teal-50/70 scale-[1.01]"
                  : "border-slate-300 hover:border-teal-400 bg-gradient-to-b from-slate-50/80 to-blue-50/40"
              }`}
            >
              <input
                ref={fileInputRef}
                type="file"
                accept="image/jpeg,image/png,image/webp,application/pdf"
                onChange={handleFileInputChange}
                className="sr-only"
                aria-label="Upload medicine strip photo, prescription, or hospital bill PDF"
              />
              <div className="w-14 h-14 rounded-2xl bg-white border border-blue-100 shadow-md text-blue-600 flex items-center justify-center mx-auto mb-3.5">
                <Upload className="w-6 h-6" aria-hidden="true" />
              </div>
              <p className="text-base font-extrabold text-[#0F172A] mb-1">
                Drop a medicine photo, form, or hospital bill here
              </p>
              <p className="text-sm text-[#334155] mb-5">
                Auto-compressed to crisp 800px JPEG for sub-5-second AI verification
              </p>
              <span className="btn-3d-blue inline-flex min-h-[44px] items-center justify-center px-6 py-2 rounded-full font-bold text-sm">
                Choose File (JPG · PNG · PDF)
              </span>
            </div>

            {uploadError && (
              <p
                role="alert"
                className="text-sm font-medium text-red-700 bg-red-50 border border-red-200 rounded-2xl px-4 py-3"
              >
                {uploadError}
              </p>
            )}
          </div>
        )}

        {/* TAB 3: 5 BUILT-IN 1-CLICK LIVE DEMO SCENARIOS (3D TACTILE TILES) */}
        {activeTab === "demos" && (
          <div id="demos" className="space-y-3.5 perspective-stage">
            <div className="flex items-baseline justify-between gap-2 px-0.5">
              <h2 className="text-sm font-extrabold text-[#0F172A]">
                5 Instant Live Demos
              </h2>
              <span className="text-xs font-medium text-slate-500">
                1-Click Gemini Audit
              </span>
            </div>

            <div className="space-y-3">
              {DEMO_SCENARIOS.map((demo) => {
                const isRunningThis = isAnalyzing && activeDemoId === demo.id;
                const Icon =
                  demo.tone === "safe"
                    ? ShieldCheck
                    : demo.tone === "danger"
                    ? AlertTriangle
                    : demo.tone === "form"
                    ? ClipboardPen
                    : demo.tone === "emergency"
                    ? HeartPulse
                    : ReceiptIndianRupee;

                const iconBoxClass =
                  demo.tone === "safe"
                    ? "bg-emerald-50 border-emerald-200 text-emerald-600"
                    : demo.tone === "danger"
                    ? "bg-red-50 border-red-200 text-red-600"
                    : demo.tone === "form"
                    ? "bg-blue-50 border-blue-200 text-blue-600"
                    : demo.tone === "emergency"
                    ? "bg-rose-100 border-rose-300 text-rose-600"
                    : "bg-amber-50 border-amber-200 text-amber-600";

                const labelClass =
                  demo.tone === "safe"
                    ? "text-emerald-700"
                    : demo.tone === "danger"
                    ? "text-red-600"
                    : demo.tone === "form"
                    ? "text-blue-700"
                    : demo.tone === "emergency"
                    ? "text-rose-600"
                    : "text-amber-700";

                const activeBorder =
                  activeDemoId === demo.id
                    ? "border-teal-500 ring-2 ring-teal-500/20 bg-white"
                    : demo.tone === "emergency"
                    ? "border-rose-200/90 hover:border-rose-400 bg-gradient-to-r from-white to-rose-50/50"
                    : "border-slate-200/90 hover:border-teal-300 bg-white/95";

                return (
                  <button
                    key={demo.id}
                    type="button"
                    disabled={isAnalyzing}
                    onClick={() => onRunDemo(demo)}
                    className={`card-3d-tilt w-full text-left p-3.5 rounded-2xl border shadow-[0_8px_20px_-10px_rgba(15,23,42,0.12)] flex items-center gap-3.5 min-h-[78px] disabled:opacity-55 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-teal-600 ${activeBorder}`}
                  >
                    <div
                      className={`w-12 h-12 rounded-2xl border flex items-center justify-center shrink-0 shadow-xs ${iconBoxClass}`}
                    >
                      <Icon className="w-5 h-5" aria-hidden="true" />
                    </div>
                    <div className="min-w-0 flex-1">
                      <div className="flex items-center gap-2 text-xs">
                        <span className={`font-bold ${labelClass}`}>
                          {demo.badgeText}
                        </span>
                        <span aria-hidden="true" className="text-slate-300">
                          ·
                        </span>
                        <span className="text-slate-500 font-medium">
                          {isRunningThis
                            ? "Analyzing now…"
                            : demo.tone === "emergency"
                            ? "1-Click Rescue Mode"
                            : "1-Click Audit"}
                        </span>
                      </div>
                      <p className="text-sm sm:text-base font-extrabold text-[#0F172A] truncate mt-0.5">
                        {demo.title}
                      </p>
                      <p className="text-xs text-[#334155] truncate mt-0.5">
                        {demo.subtitle}
                      </p>
                    </div>
                  </button>
                );
              })}
            </div>
          </div>
        )}

        {/* Active Scanned / Canvas-Rendered Document Preview with Animated Laser Scan Line */}
        {currentDoc && (
          <div className="pt-4 border-t border-slate-200/80 space-y-2.5 animate-fade-in-up">
            <div className="flex items-center justify-between gap-2 text-xs text-slate-600">
              <span className="font-bold text-[#0F172A]">
                {currentDoc.source === "demo"
                  ? "Generated Canvas Preview"
                  : currentDoc.source === "camera"
                  ? "Captured Webcam Frame"
                  : "Uploaded Document"}
              </span>
              <span className="truncate max-w-[230px] font-mono tabular-nums text-slate-500">
                {currentDoc.compressedKB ? `${currentDoc.compressedKB} KB · ` : ""}
                {currentDoc.name}
              </span>
            </div>

            {currentDoc.mimeType === "application/pdf" ? (
              <div className="relative overflow-hidden flex items-center gap-3.5 p-4 rounded-2xl bg-slate-50 border border-slate-200">
                {isAnalyzing && <LaserScanOverlay />}
                <div className="w-11 h-11 rounded-xl bg-amber-100 text-amber-700 flex items-center justify-center shrink-0">
                  <FileText className="w-5 h-5" aria-hidden="true" />
                </div>
                <div className="min-w-0">
                  <p className="text-sm font-bold text-[#0F172A] truncate">
                    {currentDoc.name}
                  </p>
                  <p className="text-xs text-slate-600">
                    PDF loaded in context for audit &amp; follow-up Q&amp;A
                  </p>
                </div>
              </div>
            ) : (
              <div className="relative rounded-2xl overflow-hidden bg-slate-900 border border-slate-200 shadow-sm">
                {isAnalyzing && <LaserScanOverlay />}
                <img
                  src={currentDoc.previewUrl}
                  alt={`Preview of ${currentDoc.name}`}
                  referrerPolicy="no-referrer"
                  className="w-full max-h-[300px] object-contain"
                />
              </div>
            )}
          </div>
        )}
      </div>
    </section>
  );
};
