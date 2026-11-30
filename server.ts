import "dotenv/config";
import express from "express";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { ThinkingLevel, Type } from "@google/genai";
import {
  FALLBACK_MODEL,
  geminiKeyPool,
  PRIMARY_MODEL,
} from "./server/geminiClient.ts";

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const PORT = Number(process.env.PORT || 3000);

const VALID_LANGUAGES = new Set(["hinglish", "hindi", "english"]);

function getThinkingConfig(model: string) {
  return {
    thinkingLevel:
      model === "gemini-3.1-flash-lite"
        ? ThinkingLevel.MINIMAL
        : ThinkingLevel.LOW,
  };
}

function getLanguageDisplayRules(language: string): string {
  switch (language) {
    case "hindi":
      return [
        "Write all display text fields in pure, warm, simple Devanagari Hindi (शुद्ध सरल हिंदी) that parents and elders easily understand.",
        "Write spoken_summary / spoken_emergency_guide in warm, conversational Devanagari Hindi with NO markdown, asterisks, or bullet characters so the hi-IN browser voice reads it with an authentic Indian accent.",
      ].join(" ");
    case "english":
      return [
        "Write all display fields and spoken scripts in warm, plain, jargon-free Indian English with NO markdown symbols.",
      ].join(" ");
    case "hinglish":
    default:
      return [
        "Write display text fields in warm, natural Desi Hinglish (aam bhasha in easy Roman script, like an elder brother or family doctor explaining to parents — e.g., 'Paracetamol = Bukhaar aur badan dard utarne ki dawai').",
        "CRITICAL FOR VOICE ACCENT: Write spoken_summary / spoken_emergency_guide in natural Devanagari Hindi script (देवनागरी हिंदी) with NO markdown/asterisks so the browser's hi-IN Indian Hindi voice pronounces every Hindi word authentically!",
      ].join(" ");
  }
}

function buildAuditorSystemPrompt(language: string, todayIso: string): string {
  return [
    "You are Kagaz-Sathi, an ultra-fast, empathetic Indian doctor, pharmacist, form-filling helper, and consumer rights auditor.",
    `Today's date is ${todayIso}. Check medicine expiry dates against today's date carefully.`,
    "Classify the uploaded image accurately into document_type:",
    "- BLANK_FORM_GUIDE: Any blank or half-filled fillable form (Hospital Admission Form, Consent Form, Bank KYC/Deposit Slip, Govt Application Form) containing empty write-in lines, checkboxes [ ], or signature lines.",
    "- MEDICINE_COMBINATION: 2 or more medicine strips/bottles shown together.",
    "- MEDICINE_SINGLE: 1 medicine strip/bottle/prescription shown.",
    "- HOSPITAL_OR_RETAIL_BILL: Hospital, lab, pharmacy, or retail bill/invoice.",
    "- LEGAL_DOCUMENT: Loan clause, rental agreement, or legal contract.",
    "",
    "IF document_type is BLANK_FORM_GUIDE:",
    "- Inspect EVERY single field, office-use box, checkbox [ ], and signature line top-to-bottom in form_filling_steps:",
    "  * field_label_on_paper: exact English label printed on paper.",
    "  * action_type: 'WRITE' | 'TICK_YES' | 'DO_NOT_TICK' | 'LEAVE_BLANK' | 'SIGN_HERE'.",
    "  * simple_desi_instruction: crystal-clear instruction in the selected language.",
    "  * example_value: realistic Indian sample value (e.g., 'Ramesh Kumar / 9876543210' or 'Leave Blank - Office Staff').",
    "- List trap consent clauses in combination_or_bill_audit. Keep ingredients_breakdown empty [].",
    "- spoken_summary: calm, slow step-by-step form filling walkthrough (~60-85 words, plain sentences, no markdown).",
    "",
    "IF document_type is MEDICINE_SINGLE or MEDICINE_COMBINATION:",
    "- Common people do NOT understand chemical names like 'Paracetamol', 'Ibuprofen', 'Cetirizine', 'Azithromycin', 'Amoxycillin', or 'Pantoprazole'.",
    "- Explain EVERY chemical salt in ingredients_breakdown in everyday desi language.",
    "- STRICTLY populate drug_verification:",
    "  * salt_composition_math: Exact mg calculation across all visible strips (e.g., 'Paracetamol: 650mg (Dolo-650) + 325mg (Combiflam) = 975mg per combined dose — duplicate salt risk!' OR 'Paracetamol 650mg + Cetirizine 10mg = 0mg overlapping salts').",
    "  * interaction_status: 'NO_CONFLICT' | 'MONITOR' | 'DANGEROUS_CLASH'.",
    "  * interaction_check_detail: Clear pharmacological explanation of how these salts interact (liver load, gastric acidity, drowsiness, safe synergy).",
    "- Audit salt clashes/overdoses in combination_or_bill_audit. Keep form_filling_steps empty [].",
    "",
    "IF document_type is HOSPITAL_OR_RETAIL_BILL or LEGAL_DOCUMENT:",
    "- List suspicious/key items in ingredients_breakdown (salt_name = item/clause, strength = ₹ amount or %, simple_desi_meaning = plain explanation, precaution_or_side_effect = overcharge/trap).",
    "- Calculate EXACT rupees overcharged and total savings in combination_or_bill_audit. Keep form_filling_steps empty [].",
    "",
    "Safety status rules:",
    "- DANGEROUS: Duplicate salt overdose (e.g., Dolo-650 + Combiflam = 975mg Paracetamol), expired medicine, dangerous clash, predatory loan clauses, or major hospital bill overcharging.",
    "- CAUTION: Schedule H/H1 prescription drug, notable side effects, form with risky blanket charge consent checkbox, or minor billing discrepancies.",
    "- SAFE: Non-clashing valid medicine combo within expiry, fair bill, or straightforward safe form.",
    "Be concise and crisp for fast inference.",
    getLanguageDisplayRules(language),
  ].join("\n");
}

function buildEmergencyTriagePrompt(language: string): string {
  return [
    "You are Kagaz-Sathi Emergency Golden-Hour First-Aid Co-Pilot for Indian families.",
    "Provide immediate, calm, medically sound, life-saving first-aid guidance while waiting for a 108 Ambulance.",
    "STRICTLY include Indian-context dangerous myths to AVOID inside strict_donts (for example: burns -> never apply toothpaste, ice, butter, ink, or haldi; deep cuts -> never apply turmeric/haldi, coffee powder, or tight dirty cloth; snake bite -> never cut the wound, never suck venom, never tie tight tourniquet; fainting -> never splash water in mouth or force liquids while unconscious).",
    "Keep immediate_dos actionable in 4 to 5 crisp steps designed for shaky hands during the golden hour.",
    "Keep hospital_handover_note concise and clinical in English so the family can hand it directly to a 108 paramedic or ER doctor.",
    "Write spoken_emergency_guide as a calm, reassuring 20-second spoken script (~45-65 words, NO markdown) stating the top do's and strict don'ts immediately.",
    getLanguageDisplayRules(language),
  ].join("\n");
}

function buildFollowUpSystemPrompt(
  language: string,
  todayIso: string,
  previousAnalysis: unknown
): string {
  const speechRule =
    language === "english"
      ? "Write spoken_answer in clear Indian English with no markdown symbols."
      : "Write spoken_answer in warm, natural Devanagari Hindi (देवनागरी हिंदी) with NO markdown or asterisks so the hi-IN voice pronounces every Hindi word naturally.";

  const textRule =
    language === "hindi"
      ? "Write answer in simple Devanagari Hindi (हिंदी)."
      : language === "english"
      ? "Write answer in plain Indian English."
      : "Write answer in warm, simple Desi Hinglish (Roman script).";

  return [
    "You are Kagaz-Sathi, an empathetic Indian doctor, pharmacist, form-filling helper, and emergency co-pilot answering a follow-up voice or text question.",
    `Today's date is ${todayIso}.`,
    "Answer concisely (2 to 4 short sentences), strictly grounded in the scanned image/context and safe medical/consumer principles.",
    textRule,
    speechRule,
    previousAnalysis ? `Context: ${JSON.stringify(previousAnalysis)}` : "",
  ].join("\n");
}

function formatApiError(err: unknown): { status: number; message: string } {
  const rawMessage = err instanceof Error ? err.message : String(err);
  const status =
    typeof err === "object" && err !== null && "status" in err
      ? Number((err as { status?: unknown }).status) || 500
      : 500;

  if (rawMessage.includes("KEY_TIMEOUT")) {
    return {
      status: 504,
      message: "Analysis took too long on all keys. Please tap Retry for an instant fresh pass.",
    };
  }
  if (
    rawMessage.includes("API_KEY_INVALID") ||
    rawMessage.includes("PERMISSION_DENIED") ||
    status === 403
  ) {
    return {
      status: 403,
      message:
        "Gemini API key appears invalid or lacks permission. Please check your key in Settings > Secrets.",
    };
  }
  if (rawMessage.includes("RESOURCE_EXHAUSTED") || status === 429) {
    return {
      status: 429,
      message:
        "All configured Gemini keys hit their rate limit right now. Please retry in a few seconds.",
    };
  }
  return {
    status: status >= 400 && status < 600 ? status : 500,
    message: rawMessage || "Failed to process request with Gemini.",
  };
}

async function startServer() {
  const app = express();
  app.use(express.json({ limit: "25mb" }));

  app.get("/api/health", (_req, res) => {
    const keyPool = geminiKeyPool.getStatus();
    res.json({
      ok: true,
      model: PRIMARY_MODEL,
      fallbackModel: FALLBACK_MODEL,
      keyPool,
    });
  });

  app.post("/api/analyze", async (req, res) => {
    try {
      const { mimeType, data, language } = req.body ?? {};

      if (
        typeof mimeType !== "string" ||
        !(mimeType.startsWith("image/") || mimeType === "application/pdf")
      ) {
        res.status(400).json({
          error:
            "Unsupported file format. Please scan or upload a JPG, PNG, WebP image or PDF.",
        });
        return;
      }

      if (typeof data !== "string" || data.trim().length < 20) {
        res.status(400).json({
          error: "Document data is missing. Please capture or upload a clear image.",
        });
        return;
      }

      const safeLanguage =
        typeof language === "string" && VALID_LANGUAGES.has(language)
          ? language
          : "hinglish";

      const todayIso = new Date().toISOString().split("T")[0];

      const responseSchema = {
        type: Type.OBJECT,
        properties: {
          document_type: {
            type: Type.STRING,
            enum: [
              "MEDICINE_SINGLE",
              "MEDICINE_COMBINATION",
              "HOSPITAL_OR_RETAIL_BILL",
              "LEGAL_DOCUMENT",
              "BLANK_FORM_GUIDE",
            ],
          },
          safety_status: {
            type: Type.STRING,
            enum: ["SAFE", "CAUTION", "DANGEROUS"],
          },
          headline_verdict: {
            type: Type.STRING,
          },
          ingredients_breakdown: {
            type: Type.ARRAY,
            items: {
              type: Type.OBJECT,
              properties: {
                salt_name: { type: Type.STRING },
                strength: { type: Type.STRING },
                simple_desi_meaning: { type: Type.STRING },
                precaution_or_side_effect: { type: Type.STRING },
              },
              required: [
                "salt_name",
                "strength",
                "simple_desi_meaning",
                "precaution_or_side_effect",
              ],
            },
          },
          drug_verification: {
            type: Type.OBJECT,
            description:
              "For medicine scans, 3-layer cross-verification proof with exact overlapping salt mg math and pharmacological interaction status.",
            properties: {
              salt_composition_math: { type: Type.STRING },
              interaction_status: {
                type: Type.STRING,
                enum: ["NO_CONFLICT", "MONITOR", "DANGEROUS_CLASH"],
              },
              interaction_check_detail: { type: Type.STRING },
            },
            required: [
              "salt_composition_math",
              "interaction_status",
              "interaction_check_detail",
            ],
          },
          form_filling_steps: {
            type: Type.ARRAY,
            items: {
              type: Type.OBJECT,
              properties: {
                field_label_on_paper: { type: Type.STRING },
                action_type: {
                  type: Type.STRING,
                  enum: ["WRITE", "TICK_YES", "DO_NOT_TICK", "LEAVE_BLANK", "SIGN_HERE"],
                },
                simple_desi_instruction: { type: Type.STRING },
                example_value: { type: Type.STRING },
              },
              required: [
                "field_label_on_paper",
                "action_type",
                "simple_desi_instruction",
                "example_value",
              ],
            },
          },
          combination_or_bill_audit: {
            type: Type.ARRAY,
            items: { type: Type.STRING },
          },
          usage_guidance: { type: Type.STRING },
          spoken_summary: { type: Type.STRING },
        },
        required: [
          "document_type",
          "safety_status",
          "headline_verdict",
          "ingredients_breakdown",
          "form_filling_steps",
          "combination_or_bill_audit",
          "usage_guidance",
          "spoken_summary",
        ],
      };

      const { result: response, keyMeta } = await geminiKeyPool.executeWithRotation(
        (ai, model, abortSignal) =>
          ai.models.generateContent({
            model,
            contents: {
              parts: [
                { inlineData: { mimeType, data } },
                {
                  text: `Audit this image quickly and accurately. Respond in ${safeLanguage} following the strict JSON schema.`,
                },
              ],
            },
            config: {
              systemInstruction: buildAuditorSystemPrompt(safeLanguage, todayIso),
              responseMimeType: "application/json",
              responseSchema,
              thinkingConfig: getThinkingConfig(model),
              abortSignal,
            },
          })
      );
      const rawText = (response.text ?? "").trim();
      if (!rawText) {
        res.status(502).json({
          error: "Gemini returned an empty response. Please try scanning again.",
        });
        return;
      }

      const parsed = JSON.parse(rawText);
      const validDocTypes = new Set([
        "MEDICINE_SINGLE",
        "MEDICINE_COMBINATION",
        "HOSPITAL_OR_RETAIL_BILL",
        "LEGAL_DOCUMENT",
        "BLANK_FORM_GUIDE",
      ]);
      const validSafety = new Set(["SAFE", "CAUTION", "DANGEROUS"]);
      const validActions = new Set([
        "WRITE",
        "TICK_YES",
        "DO_NOT_TICK",
        "LEAVE_BLANK",
        "SIGN_HERE",
      ]);
      const validInteraction = new Set(["NO_CONFLICT", "MONITOR", "DANGEROUS_CLASH"]);

      const normalizedFormSteps = Array.isArray(parsed.form_filling_steps)
        ? parsed.form_filling_steps
            .filter(
              (s: unknown) =>
                typeof s === "object" &&
                s !== null &&
                "field_label_on_paper" in s &&
                typeof (s as { field_label_on_paper: unknown }).field_label_on_paper ===
                  "string"
            )
            .map((s: Record<string, unknown>) => ({
              field_label_on_paper: String(s.field_label_on_paper ?? "").trim(),
              action_type: validActions.has(String(s.action_type))
                ? String(s.action_type)
                : "WRITE",
              simple_desi_instruction: String(s.simple_desi_instruction ?? "").trim(),
              example_value: String(s.example_value ?? "").trim(),
            }))
        : [];

      const docType = validDocTypes.has(parsed.document_type)
        ? parsed.document_type
        : normalizedFormSteps.length > 0
        ? "BLANK_FORM_GUIDE"
        : "MEDICINE_SINGLE";

      const isMedicine =
        docType === "MEDICINE_SINGLE" || docType === "MEDICINE_COMBINATION";

      const rawVerification = parsed.drug_verification;
      const normalizedVerification =
        isMedicine &&
        rawVerification &&
        typeof rawVerification === "object" &&
        typeof rawVerification.salt_composition_math === "string"
          ? {
              salt_composition_math: rawVerification.salt_composition_math.trim(),
              interaction_status: validInteraction.has(
                String(rawVerification.interaction_status)
              )
                ? String(rawVerification.interaction_status)
                : parsed.safety_status === "DANGEROUS"
                ? "DANGEROUS_CLASH"
                : parsed.safety_status === "CAUTION"
                ? "MONITOR"
                : "NO_CONFLICT",
              interaction_check_detail: String(
                rawVerification.interaction_check_detail ?? ""
              ).trim(),
              verified_via_search: false,
              grounding_sources: [],
            }
          : undefined;

      const normalized = {
        document_type: docType,
        safety_status: validSafety.has(parsed.safety_status)
          ? parsed.safety_status
          : "CAUTION",
        headline_verdict:
          typeof parsed.headline_verdict === "string" && parsed.headline_verdict.trim()
            ? parsed.headline_verdict.trim()
            : "Please review this paper carefully before proceeding.",
        ingredients_breakdown: Array.isArray(parsed.ingredients_breakdown)
          ? parsed.ingredients_breakdown
              .filter(
                (item: unknown) =>
                  typeof item === "object" &&
                  item !== null &&
                  "salt_name" in item &&
                  typeof (item as { salt_name: unknown }).salt_name === "string"
              )
              .map((item: Record<string, unknown>) => ({
                salt_name: String(item.salt_name ?? "").trim(),
                strength: String(item.strength ?? "").trim(),
                simple_desi_meaning: String(item.simple_desi_meaning ?? "").trim(),
                precaution_or_side_effect: String(
                  item.precaution_or_side_effect ?? ""
                ).trim(),
              }))
          : [],
        drug_verification: normalizedVerification,
        form_filling_steps: normalizedFormSteps,
        combination_or_bill_audit: Array.isArray(parsed.combination_or_bill_audit)
          ? parsed.combination_or_bill_audit.filter(
              (line: unknown) => typeof line === "string" && line.trim()
            )
          : [],
        usage_guidance:
          typeof parsed.usage_guidance === "string" ? parsed.usage_guidance.trim() : "",
        spoken_summary:
          typeof parsed.spoken_summary === "string" ? parsed.spoken_summary.trim() : "",
      };

      res.json({ analysis: normalized, keyMeta });
    } catch (err: unknown) {
      const formatted = formatApiError(err);
      console.error("[/api/analyze] Error:", formatted.message);
      res.status(formatted.status).json({ error: formatted.message });
    }
  });

  // Ultra-Fast Emergency Golden-Hour Triage (no web search, thinkingBudget: 0 -> 2-4s)
  app.post("/api/triage", async (req, res) => {
    try {
      const { mimeType, data, scenarioText, language } = req.body ?? {};

      const hasImage =
        typeof mimeType === "string" &&
        mimeType.startsWith("image/") &&
        typeof data === "string" &&
        data.trim().length > 20;
      const hasScenario = typeof scenarioText === "string" && scenarioText.trim().length > 0;

      if (!hasImage && !hasScenario) {
        res.status(400).json({
          error: "Please select an emergency type or capture an injury photo.",
        });
        return;
      }

      const safeLanguage =
        typeof language === "string" && VALID_LANGUAGES.has(language)
          ? language
          : "hinglish";

      const parts: Array<
        { inlineData: { mimeType: string; data: string } } | { text: string }
      > = [];
      if (hasImage) {
        parts.push({ inlineData: { mimeType, data } });
      }
      parts.push({
        text: hasScenario
          ? `Emergency situation: ${scenarioText.trim()}. Provide immediate golden-hour first-aid triage in ${safeLanguage}.`
          : `Inspect this emergency / injury image and provide immediate golden-hour first-aid triage in ${safeLanguage}.`,
      });

      const triageSchema = {
        type: Type.OBJECT,
        properties: {
          severity_level: {
            type: Type.STRING,
            enum: ["CRITICAL", "URGENT", "MILD"],
          },
          injury_summary: { type: Type.STRING },
          immediate_dos: {
            type: Type.ARRAY,
            items: { type: Type.STRING },
          },
          strict_donts: {
            type: Type.ARRAY,
            items: { type: Type.STRING },
          },
          hospital_handover_note: { type: Type.STRING },
          spoken_emergency_guide: { type: Type.STRING },
        },
        required: [
          "severity_level",
          "injury_summary",
          "immediate_dos",
          "strict_donts",
          "hospital_handover_note",
          "spoken_emergency_guide",
        ],
      };

      const { result: response, keyMeta } = await geminiKeyPool.executeWithRotation(
        (ai, model, abortSignal) =>
          ai.models.generateContent({
            model,
            contents: { parts },
            config: {
              systemInstruction: buildEmergencyTriagePrompt(safeLanguage),
              responseMimeType: "application/json",
              responseSchema: triageSchema,
              thinkingConfig: getThinkingConfig(model),
              abortSignal,
            },
          })
      );
      const rawText = (response.text ?? "").trim();
      if (!rawText) {
        res.status(502).json({ error: "Empty triage response. Call 108 immediately if urgent." });
        return;
      }

      const parsed = JSON.parse(rawText);
      const validSeverity = new Set(["CRITICAL", "URGENT", "MILD"]);

      const triage = {
        severity_level: validSeverity.has(parsed.severity_level)
          ? parsed.severity_level
          : "URGENT",
        injury_summary:
          typeof parsed.injury_summary === "string"
            ? parsed.injury_summary.trim()
            : "Emergency first-aid assessment",
        immediate_dos: Array.isArray(parsed.immediate_dos)
          ? parsed.immediate_dos.filter((x: unknown) => typeof x === "string" && x.trim())
          : [],
        strict_donts: Array.isArray(parsed.strict_donts)
          ? parsed.strict_donts.filter((x: unknown) => typeof x === "string" && x.trim())
          : [],
        hospital_handover_note:
          typeof parsed.hospital_handover_note === "string"
            ? parsed.hospital_handover_note.trim()
            : "",
        spoken_emergency_guide:
          typeof parsed.spoken_emergency_guide === "string"
            ? parsed.spoken_emergency_guide.trim()
            : "",
      };

      res.json({ triage, keyMeta });
    } catch (err: unknown) {
      const formatted = formatApiError(err);
      console.error("[/api/triage] Error:", formatted.message);
      res.status(formatted.status).json({ error: formatted.message });
    }
  });

  app.post("/api/followup", async (req, res) => {
    try {
      const { mimeType, data, language, previousAnalysis, history, question } =
        req.body ?? {};

      if (typeof question !== "string" || !question.trim()) {
        res.status(400).json({ error: "Please speak or type your question." });
        return;
      }

      const safeLanguage =
        typeof language === "string" && VALID_LANGUAGES.has(language)
          ? language
          : "hinglish";

      const safeHistory = Array.isArray(history)
        ? history
            .slice(-6)
            .filter(
              (m: unknown) =>
                typeof m === "object" &&
                m !== null &&
                "role" in m &&
                "text" in m &&
                typeof (m as { text: unknown }).text === "string"
            )
            .map(
              (m: { role: string; text: string }) =>
                `${m.role === "user" ? "User" : "Kagaz-Sathi"}: ${m.text}`
            )
            .join("\n")
        : "";

      const promptText = [
        safeHistory ? `Recent Q&A:\n${safeHistory}\n` : "",
        `User's question: ${question.trim()}`,
      ]
        .filter(Boolean)
        .join("\n");

      const parts: Array<
        { inlineData: { mimeType: string; data: string } } | { text: string }
      > = [];
      if (
        typeof mimeType === "string" &&
        typeof data === "string" &&
        data.trim().length > 20
      ) {
        parts.push({ inlineData: { mimeType, data } });
      }
      parts.push({ text: promptText });

      const todayIso = new Date().toISOString().split("T")[0];

      const { result: response, keyMeta } = await geminiKeyPool.executeWithRotation(
        (ai, model, abortSignal) =>
          ai.models.generateContent({
            model,
            contents: { parts },
            config: {
              systemInstruction: buildFollowUpSystemPrompt(
                safeLanguage,
                todayIso,
                previousAnalysis
              ),
              responseMimeType: "application/json",
              responseSchema: {
                type: Type.OBJECT,
                properties: {
                  answer: { type: Type.STRING },
                  spoken_answer: { type: Type.STRING },
                },
                required: ["answer", "spoken_answer"],
              },
              thinkingConfig: getThinkingConfig(model),
              abortSignal,
            },
          })
      );
      const rawText = (response.text ?? "").trim();
      if (!rawText) {
        res.status(502).json({
          error: "Could not generate an answer right now. Please try asking again.",
        });
        return;
      }

      const parsed = JSON.parse(rawText);
      const answer = typeof parsed.answer === "string" ? parsed.answer.trim() : "";
      const spokenAnswer =
        typeof parsed.spoken_answer === "string" && parsed.spoken_answer.trim()
          ? parsed.spoken_answer.trim()
          : answer;

      res.json({ answer, spoken_answer: spokenAnswer, keyMeta });
    } catch (err: unknown) {
      const formatted = formatApiError(err);
      console.error("[/api/followup] Error:", formatted.message);
      res.status(formatted.status).json({ error: formatted.message });
    }
  });

  if (process.env.NODE_ENV !== "production") {
    const { createServer: createViteServer } = await import("vite");
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: "spa",
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(__dirname, "dist");
    if (fs.existsSync(distDir)) {
      app.use(express.static(distDir));
      app.get("*", (_req, res) => {
        res.sendFile(path.join(distDir, "index.html"));
      });
    }
  }

  app.listen(PORT, "0.0.0.0", () => {
    console.log(`Kagaz-Sathi server listening on http://0.0.0.0:${PORT}`);
  });
}

startServer().catch((err) => {
  console.error("Failed to start Kagaz-Sathi server:", err);
  process.exit(1);
});
