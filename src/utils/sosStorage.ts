import type { FamilySosProfile } from "../types";

const STORAGE_KEY = "kagaz_sathi_ice_contacts_v1";

export const DEFAULT_SOS_PROFILE: FamilySosProfile = {
  patientName: "Rajesh Sharma",
  bloodGroup: "B+",
  medicalCondition: "Mild BP / No known drug allergy",
  contact1: {
    name: "Papa",
    phone: "+91 98110 42108",
  },
  contact2: {
    name: "Bhai",
    phone: "+91 98110 55219",
  },
};

export function loadSosProfile(): FamilySosProfile {
  if (typeof window === "undefined") return DEFAULT_SOS_PROFILE;
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) return DEFAULT_SOS_PROFILE;
    const parsed = JSON.parse(raw) as Partial<FamilySosProfile>;
    return {
      patientName: parsed.patientName?.trim() || DEFAULT_SOS_PROFILE.patientName,
      bloodGroup: parsed.bloodGroup?.trim() || DEFAULT_SOS_PROFILE.bloodGroup,
      medicalCondition:
        parsed.medicalCondition !== undefined
          ? parsed.medicalCondition
          : DEFAULT_SOS_PROFILE.medicalCondition,
      contact1: {
        name: parsed.contact1?.name ?? DEFAULT_SOS_PROFILE.contact1.name,
        phone: parsed.contact1?.phone ?? DEFAULT_SOS_PROFILE.contact1.phone,
      },
      contact2: {
        name: parsed.contact2?.name ?? DEFAULT_SOS_PROFILE.contact2.name,
        phone: parsed.contact2?.phone ?? DEFAULT_SOS_PROFILE.contact2.phone,
      },
    };
  } catch {
    return DEFAULT_SOS_PROFILE;
  }
}

export function saveSosProfile(profile: FamilySosProfile): void {
  if (typeof window === "undefined") return;
  try {
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(profile));
  } catch {
    // Ignore storage quota errors gracefully
  }
}

export function countConfiguredContacts(profile: FamilySosProfile): number {
  let count = 0;
  if (sanitizePhoneDigits(profile.contact1.phone).length >= 10) count += 1;
  if (sanitizePhoneDigits(profile.contact2.phone).length >= 10) count += 1;
  return count;
}

/**
 * Normalizes an Indian or international phone string to digits suitable for wa.me links.
 * 10-digit Indian mobile numbers automatically receive the "91" country prefix.
 */
export function sanitizePhoneDigits(phone: string): string {
  const digits = phone.replace(/\D/g, "");
  if (digits.length === 10) {
    return `91${digits}`;
  }
  return digits;
}

export function buildTelHref(phone: string): string {
  const cleaned = phone.replace(/[^\d+]/g, "");
  return `tel:${cleaned || "108"}`;
}

export interface SosMessageContext {
  profile: FamilySosProfile;
  mapsUrl: string;
  coordsLabel: string;
  isFallbackLocation: boolean;
  triageSummary?: string;
}

export function buildSosMessageText(ctx: SosMessageContext): string {
  const lines = [
    "EMERGENCY SOS ALERT — NEED HELP IMMEDIATELY",
    `Patient: ${ctx.profile.patientName || "Family Member"}`,
    `Blood Group: ${ctx.profile.bloodGroup || "Unknown"}`,
    `Medical Info: ${ctx.profile.medicalCondition || "None listed"}`,
  ];

  if (ctx.triageSummary) {
    lines.push(`Injury / Triage: ${ctx.triageSummary}`);
  }

  lines.push(
    `Live Location${ctx.isFallbackLocation ? " (Approx)" : ""}: ${ctx.mapsUrl}`
  );
  lines.push(`Coordinates: ${ctx.coordsLabel}`);
  lines.push("Sent via Kagaz-Sathi Emergency Rescue. Please call back or reach immediately.");

  return lines.join("\n");
}

export function buildWhatsAppUrl(phone: string, message: string): string {
  const digits = sanitizePhoneDigits(phone);
  const encoded = encodeURIComponent(message);
  return digits
    ? `https://wa.me/${digits}?text=${encoded}`
    : `https://wa.me/?text=${encoded}`;
}

export function buildSmsUrl(phone: string, message: string): string {
  const cleaned = phone.replace(/[^\d+]/g, "");
  const encoded = encodeURIComponent(message);
  return `sms:${cleaned}?body=${encoded}`;
}
