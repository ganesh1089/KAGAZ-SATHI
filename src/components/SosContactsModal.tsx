import React, { useEffect, useState } from "react";
import { Lock, Phone, ShieldAlert, UserRound, X } from "lucide-react";
import type { FamilySosProfile } from "../types";

interface SosContactsModalProps {
  isOpen: boolean;
  profile: FamilySosProfile;
  onSave: (updated: FamilySosProfile) => void;
  onClose: () => void;
}

const BLOOD_GROUPS = ["A+", "A-", "B+", "B-", "AB+", "AB-", "O+", "O-", "Unknown"];

export const SosContactsModal: React.FC<SosContactsModalProps> = ({
  isOpen,
  profile,
  onSave,
  onClose,
}) => {
  const [draft, setDraft] = useState<FamilySosProfile>(profile);
  const [savedFeedback, setSavedFeedback] = useState(false);

  useEffect(() => {
    if (isOpen) {
      setDraft(profile);
      setSavedFeedback(false);
    }
  }, [isOpen, profile]);

  useEffect(() => {
    if (!isOpen) return;
    const handleKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    window.addEventListener("keydown", handleKey);
    return () => window.removeEventListener("keydown", handleKey);
  }, [isOpen, onClose]);

  if (!isOpen) return null;

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    onSave({
      patientName: draft.patientName.trim() || "Family Member",
      bloodGroup: draft.bloodGroup.trim() || "Unknown",
      medicalCondition: draft.medicalCondition.trim(),
      contact1: {
        name: draft.contact1.name.trim() || "Contact 1",
        phone: draft.contact1.phone.trim(),
      },
      contact2: {
        name: draft.contact2.name.trim() || "Contact 2",
        phone: draft.contact2.phone.trim(),
      },
    });
    setSavedFeedback(true);
    window.setTimeout(() => {
      onClose();
    }, 320);
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="sos-modal-title"
      className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/45 backdrop-blur-sm animate-fade-in-up"
      onClick={onClose}
    >
      <div
        className="w-full max-w-lg rounded-3xl bg-white/95 backdrop-blur-xl border border-white shadow-[0_24px_60px_-15px_rgba(15,23,42,0.22)] overflow-hidden"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="flex items-center justify-between gap-3 px-6 py-4 border-b border-slate-200/80 bg-gradient-to-r from-rose-50/80 via-white to-teal-50/70">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-2xl bg-red-100 border border-red-200 text-red-600 flex items-center justify-center shrink-0 shadow-sm">
              <ShieldAlert className="w-5 h-5" aria-hidden="true" />
            </div>
            <div>
              <h2 id="sos-modal-title" className="text-base sm:text-lg font-extrabold text-[#0F172A]">
                Family SOS &amp; ICE Profile
              </h2>
              <p className="text-xs text-slate-600">
                Saved locally for 1-touch WhatsApp, SMS &amp; GPS emergency alerts
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={onClose}
            aria-label="Close SOS Contacts modal"
            className="min-h-[40px] min-w-[40px] rounded-xl bg-white hover:bg-slate-100 border border-slate-200 text-slate-600 flex items-center justify-center transition-colors shadow-xs"
          >
            <X className="w-4 h-4" aria-hidden="true" />
          </button>
        </div>

        {/* Form */}
        <form onSubmit={handleSubmit} className="p-6 space-y-5 max-h-[80vh] overflow-y-auto">
          {/* Patient Medical Card */}
          <div className="space-y-3">
            <div className="flex items-center gap-2 text-xs font-bold tracking-wide text-teal-700">
              <UserRound className="w-4 h-4" aria-hidden="true" />
              <span>Patient Medical ID (Sent with SOS)</span>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              <label className="sm:col-span-2 block space-y-1">
                <span className="text-xs font-semibold text-slate-700">Patient Full Name</span>
                <input
                  type="text"
                  value={draft.patientName}
                  onChange={(e) => setDraft({ ...draft, patientName: e.target.value })}
                  placeholder="e.g. Rajesh Sharma"
                  className="w-full min-h-[44px] px-3.5 rounded-xl bg-slate-50/90 border border-slate-300 focus:border-teal-600 focus:bg-white text-sm text-[#0F172A] placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-teal-500/20"
                />
              </label>

              <label className="block space-y-1">
                <span className="text-xs font-semibold text-slate-700">Blood Group</span>
                <select
                  value={draft.bloodGroup}
                  onChange={(e) => setDraft({ ...draft, bloodGroup: e.target.value })}
                  className="w-full min-h-[44px] px-3 rounded-xl bg-slate-50/90 border border-slate-300 focus:border-teal-600 focus:bg-white text-sm font-mono font-bold text-[#0F172A] focus:outline-none focus:ring-2 focus:ring-teal-500/20"
                >
                  {BLOOD_GROUPS.map((bg) => (
                    <option key={bg} value={bg}>
                      {bg}
                    </option>
                  ))}
                </select>
              </label>
            </div>

            <label className="block space-y-1">
              <span className="text-xs font-semibold text-slate-700">
                Medical Condition / Allergies (Optional)
              </span>
              <input
                type="text"
                value={draft.medicalCondition}
                onChange={(e) => setDraft({ ...draft, medicalCondition: e.target.value })}
                placeholder="e.g. Diabetes, High BP, Penicillin allergy"
                className="w-full min-h-[44px] px-3.5 rounded-xl bg-slate-50/90 border border-slate-300 focus:border-teal-600 focus:bg-white text-sm text-[#0F172A] placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-teal-500/20"
              />
            </label>
          </div>

          {/* 2 Family Emergency Contacts */}
          <div className="space-y-3 pt-4 border-t border-slate-200/80">
            <div className="flex items-center gap-2 text-xs font-bold tracking-wide text-red-600">
              <Phone className="w-4 h-4" aria-hidden="true" />
              <span>2 Family Emergency Contacts (ICE)</span>
            </div>

            {/* Contact 1 */}
            <div className="p-4 rounded-2xl bg-slate-50/90 border border-slate-200 grid grid-cols-1 sm:grid-cols-2 gap-3">
              <label className="block space-y-1">
                <span className="text-xs font-semibold text-slate-700">Contact 1 Name</span>
                <input
                  type="text"
                  value={draft.contact1.name}
                  onChange={(e) =>
                    setDraft({
                      ...draft,
                      contact1: { ...draft.contact1, name: e.target.value },
                    })
                  }
                  placeholder="e.g. Papa / Maa"
                  className="w-full min-h-[44px] px-3 rounded-xl bg-white border border-slate-300 focus:border-teal-600 text-sm text-[#0F172A] focus:outline-none focus:ring-2 focus:ring-teal-500/20"
                />
              </label>
              <label className="block space-y-1">
                <span className="text-xs font-semibold text-slate-700">
                  Phone / WhatsApp Number
                </span>
                <input
                  type="tel"
                  value={draft.contact1.phone}
                  onChange={(e) =>
                    setDraft({
                      ...draft,
                      contact1: { ...draft.contact1, phone: e.target.value },
                    })
                  }
                  placeholder="+91 98110 XXXXX"
                  className="w-full min-h-[44px] px-3 rounded-xl bg-white border border-slate-300 focus:border-teal-600 text-sm font-mono text-[#0F172A] focus:outline-none focus:ring-2 focus:ring-teal-500/20"
                />
              </label>
            </div>

            {/* Contact 2 */}
            <div className="p-4 rounded-2xl bg-slate-50/90 border border-slate-200 grid grid-cols-1 sm:grid-cols-2 gap-3">
              <label className="block space-y-1">
                <span className="text-xs font-semibold text-slate-700">Contact 2 Name</span>
                <input
                  type="text"
                  value={draft.contact2.name}
                  onChange={(e) =>
                    setDraft({
                      ...draft,
                      contact2: { ...draft.contact2, name: e.target.value },
                    })
                  }
                  placeholder="e.g. Bhai / Sister / Spouse"
                  className="w-full min-h-[44px] px-3 rounded-xl bg-white border border-slate-300 focus:border-teal-600 text-sm text-[#0F172A] focus:outline-none focus:ring-2 focus:ring-teal-500/20"
                />
              </label>
              <label className="block space-y-1">
                <span className="text-xs font-semibold text-slate-700">
                  Phone / WhatsApp Number
                </span>
                <input
                  type="tel"
                  value={draft.contact2.phone}
                  onChange={(e) =>
                    setDraft({
                      ...draft,
                      contact2: { ...draft.contact2, phone: e.target.value },
                    })
                  }
                  placeholder="+91 98110 XXXXX"
                  className="w-full min-h-[44px] px-3 rounded-xl bg-white border border-slate-300 focus:border-teal-600 text-sm font-mono text-[#0F172A] focus:outline-none focus:ring-2 focus:ring-teal-500/20"
                />
              </label>
            </div>
          </div>

          {/* Actions */}
          <div className="flex items-center justify-end gap-3 pt-4 border-t border-slate-200/80">
            <button
              type="button"
              onClick={onClose}
              className="btn-3d-white min-h-[44px] px-5 py-2 rounded-full font-semibold text-sm"
            >
              Cancel
            </button>
            <button
              type="submit"
              className="btn-3d-emerald min-h-[44px] px-6 py-2 rounded-full font-bold text-sm inline-flex items-center gap-2"
            >
              <Lock className="w-4 h-4 shrink-0" aria-hidden="true" />
              <span>{savedFeedback ? "Saved & Locked!" : "Save & Lock"}</span>
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};
