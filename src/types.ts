export type SupportedLanguage = "hinglish" | "hindi" | "english";

export type DocumentType =
  | "MEDICINE_SINGLE"
  | "MEDICINE_COMBINATION"
  | "HOSPITAL_OR_RETAIL_BILL"
  | "LEGAL_DOCUMENT"
  | "BLANK_FORM_GUIDE";

export type SafetyStatus = "SAFE" | "CAUTION" | "DANGEROUS";

export type FormActionType =
  | "WRITE"
  | "TICK_YES"
  | "DO_NOT_TICK"
  | "LEAVE_BLANK"
  | "SIGN_HERE";

export interface IngredientBreakdownItem {
  salt_name: string;
  strength: string;
  simple_desi_meaning: string;
  precaution_or_side_effect: string;
}

export interface DrugVerificationProof {
  salt_composition_math: string;
  interaction_status: "NO_CONFLICT" | "MONITOR" | "DANGEROUS_CLASH";
  interaction_check_detail: string;
  verified_via_search?: boolean;
  grounding_sources?: Array<{ title: string; uri: string }>;
}

export interface FormFillingStep {
  field_label_on_paper: string;
  action_type: FormActionType;
  simple_desi_instruction: string;
  example_value: string;
}

export interface DocumentAnalysis {
  document_type: DocumentType;
  safety_status: SafetyStatus;
  headline_verdict: string;
  ingredients_breakdown: IngredientBreakdownItem[];
  drug_verification?: DrugVerificationProof;
  combination_or_bill_audit: string[];
  usage_guidance: string;
  spoken_summary: string;
  form_filling_steps?: FormFillingStep[];
}

export type TriageSeverity = "CRITICAL" | "URGENT" | "MILD";

export interface EmergencyTriageResult {
  severity_level: TriageSeverity;
  injury_summary: string;
  immediate_dos: string[];
  strict_donts: string[];
  hospital_handover_note: string;
  spoken_emergency_guide: string;
}

export interface IceContact {
  name: string;
  phone: string;
}

export interface FamilySosProfile {
  patientName: string;
  bloodGroup: string;
  medicalCondition: string;
  contact1: IceContact;
  contact2: IceContact;
}

export interface KeyPoolMeta {
  activeSlot: number;
  poolSize: number;
  failoverOccurred?: boolean;
  switchedFromSlot?: number;
  autoSwitchReady?: boolean;
  modelUsed?: string;
  elapsedMs?: number;
}

export interface ScannedDocument {
  id: string;
  name: string;
  mimeType: string;
  base64Data: string;
  previewUrl: string;
  source: "camera" | "upload" | "demo";
  compressedKB?: number;
  analysisHint?: "medicine" | "bill" | "form" | "emergency" | "general";
}

export interface QAMessage {
  id: string;
  role: "user" | "assistant";
  text: string;
  spokenText?: string;
  timestamp: string;
}
