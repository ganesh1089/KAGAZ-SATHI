import React from "react";
import { Heart } from "lucide-react";

/**
 * Compact, live animated ECG Heartbeat + beating hearts visual displayed cleanly
 * on the front hero corner using the existing Teal (#0D9488) & Coral Red (#EF4444) palette.
 */
export const HeroHeartbeatPulse: React.FC = () => {
  return (
    <div
      aria-hidden="true"
      className="pointer-events-none select-none hidden sm:flex items-center gap-3 px-4 py-2.5 rounded-3xl glass-card-3d shrink-0"
    >
      {/* Animated Beating Heart with Soft Ripple */}
      <div className="relative flex items-center justify-center w-10 h-10 shrink-0">
        <span className="absolute inset-0 rounded-full bg-red-400/30 animate-heart-ripple" />
        <span className="relative w-9 h-9 rounded-2xl bg-rose-50 border border-rose-200/90 flex items-center justify-center shadow-2xs">
          <Heart className="w-5 h-5 text-red-500 fill-red-500 animate-lub-dub" />
        </span>
      </div>

      {/* Animated Flowing ECG Heartbeat Waveform */}
      <div className="w-36 h-10 overflow-hidden flex items-center">
        <svg
          viewBox="0 0 220 56"
          fill="none"
          xmlns="http://www.w3.org/2000/svg"
          className="w-full h-full"
        >
          <defs>
            <linearGradient id="heroEcgGrad" x1="0" y1="28" x2="220" y2="28" gradientUnits="userSpaceOnUse">
              <stop offset="0%" stopColor="#0D9488" stopOpacity="0.3" />
              <stop offset="50%" stopColor="#0D9488" stopOpacity="1" />
              <stop offset="85%" stopColor="#EF4444" stopOpacity="1" />
              <stop offset="100%" stopColor="#EF4444" stopOpacity="0.4" />
            </linearGradient>
          </defs>
          {/* Quiet baseline guide */}
          <path
            d="M0 30 H44 L54 30 L62 19 L70 38 L78 8 L88 47 L96 26 L104 30 H144 L152 21 L160 36 L168 12 L177 44 L185 28 L193 30 H220"
            stroke="#CBD5E1"
            strokeWidth="1.5"
            strokeLinecap="round"
            strokeLinejoin="round"
            opacity="0.55"
          />
          {/* Live animated pulse line */}
          <path
            d="M0 30 H44 L54 30 L62 19 L70 38 L78 8 L88 47 L96 26 L104 30 H144 L152 21 L160 36 L168 12 L177 44 L185 28 L193 30 H220"
            stroke="url(#heroEcgGrad)"
            strokeWidth="2.6"
            strokeLinecap="round"
            strokeLinejoin="round"
            className="animate-ecg-trace"
          />
        </svg>
      </div>

      {/* Tiny companion heart accent */}
      <Heart
        className="w-3.5 h-3.5 text-teal-600/80 fill-teal-500/70 animate-lub-dub shrink-0"
        style={{ animationDelay: "180ms" }}
      />
    </div>
  );
};

/**
 * Delicate corner background ECG heartbeat + floating hearts watermark
 * sitting behind glass cards so it adds living healthcare motion with zero clutter.
 */
export const CornerHeartbeatWatermark: React.FC = () => {
  return (
    <div
      aria-hidden="true"
      className="pointer-events-none select-none fixed bottom-16 right-4 sm:right-8 -z-10 opacity-55"
    >
      <div className="relative flex items-center gap-2">
        <svg
          viewBox="0 0 260 72"
          fill="none"
          xmlns="http://www.w3.org/2000/svg"
          className="w-48 sm:w-64 h-14 sm:h-16"
        >
          <defs>
            <linearGradient id="cornerEcgGrad" x1="0" y1="36" x2="260" y2="36" gradientUnits="userSpaceOnUse">
              <stop offset="0%" stopColor="#0D9488" stopOpacity="0" />
              <stop offset="35%" stopColor="#0D9488" stopOpacity="0.65" />
              <stop offset="75%" stopColor="#EF4444" stopOpacity="0.7" />
              <stop offset="100%" stopColor="#2563EB" stopOpacity="0" />
            </linearGradient>
          </defs>
          <path
            d="M0 38 H56 L68 25 L78 48 L90 10 L102 60 L114 32 L124 38 H172 L182 26 L192 46 L202 16 L212 54 L222 35 L232 38 H260"
            stroke="url(#cornerEcgGrad)"
            strokeWidth="2.5"
            strokeLinecap="round"
            strokeLinejoin="round"
            className="animate-ecg-trace"
          />
        </svg>

        <div className="relative flex items-center justify-center">
          <Heart className="w-6 h-6 text-red-400/80 fill-red-400/50 animate-lub-dub" />
          <Heart
            className="w-3.5 h-3.5 text-teal-500/75 fill-teal-400/55 animate-lub-dub -mt-5 -ml-1"
            style={{ animationDelay: "260ms" }}
          />
        </div>
      </div>
    </div>
  );
};
