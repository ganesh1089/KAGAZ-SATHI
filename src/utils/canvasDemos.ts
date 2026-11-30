import type { ScannedDocument } from "../types";
import { compressSourceToJpeg } from "./imageCompress";

export type DemoScenarioId =
  | "safe-combo"
  | "dangerous-combo"
  | "hospital-bill"
  | "blank-hospital-form"
  | "emergency-triage";

export interface DemoScenarioMeta {
  id: DemoScenarioId;
  badgeText: string;
  title: string;
  subtitle: string;
  tone: "safe" | "danger" | "caution" | "form" | "emergency";
}

export const DEMO_SCENARIOS: DemoScenarioMeta[] = [
  {
    id: "safe-combo",
    badgeText: "Safe Combo",
    title: "Dolo-650 + Okacet",
    subtitle: "Paracetamol 650mg + Cetirizine 10mg — fever & cold check",
    tone: "safe",
  },
  {
    id: "dangerous-combo",
    badgeText: "Overdose Risk",
    title: "Dolo-650 + Combiflam",
    subtitle: "Duplicate Paracetamol (650mg + 325mg = 975mg) + Ibuprofen clash",
    tone: "danger",
  },
  {
    id: "hospital-bill",
    badgeText: "Bill Overcharge",
    title: "Tricky Hospital Bill Audit",
    subtitle: "Duplicate CBC lab test, ₹2,800 consumables & duplicate nursing fee",
    tone: "caution",
  },
  {
    id: "blank-hospital-form",
    badgeText: "Form Guide",
    title: "Blank Hospital Admission Form",
    subtitle: "UHID (Office Use), Patient Name, Emergency Contact, High-Risk Consent [ ] & Sign",
    tone: "form",
  },
  {
    id: "emergency-triage",
    badgeText: "Emergency SOS",
    title: "Burn / Deep Cut First-Aid Triage",
    subtitle: "Kitchen hot-oil scald burn + bleeding cut — Golden-Hour Do's, Don'ts & 108 SOS",
    tone: "emergency",
  },
];

function drawRoundedRect(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  r: number
) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.lineTo(x + w - r, y);
  ctx.quadraticCurveTo(x + w, y, x + w, y + r);
  ctx.lineTo(x + w, y + h - r);
  ctx.quadraticCurveTo(x + w, y + h, x + w - r, y + h);
  ctx.lineTo(x + r, y + h);
  ctx.quadraticCurveTo(x, y + h, x, y + h - r);
  ctx.lineTo(x, y + r);
  ctx.quadraticCurveTo(x, y, x + r, y);
  ctx.closePath();
}

function drawTableBackground(ctx: CanvasRenderingContext2D, w: number, h: number) {
  const bg = ctx.createRadialGradient(w * 0.5, h * 0.45, 80, w * 0.5, h * 0.5, w * 0.72);
  bg.addColorStop(0, "#1E293B");
  bg.addColorStop(1, "#0B1120");
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, w, h);

  // Subtle surface grain lines
  ctx.strokeStyle = "rgba(255,255,255,0.025)";
  ctx.lineWidth = 1;
  for (let y = 0; y < h; y += 16) {
    ctx.beginPath();
    ctx.moveTo(0, y);
    ctx.lineTo(w, y);
    ctx.stroke();
  }
}

interface StripSpec {
  x: number;
  y: number;
  w: number;
  h: number;
  accentColor: string;
  brandName: string;
  genericHeader: string;
  compositionLines: string[];
  warningTitle?: string;
  warningBody?: string;
  warningRedBox?: boolean;
  manufacturer: string;
  batchStamp: string;
  mrpStamp: string;
}

function drawMedicineStrip(ctx: CanvasRenderingContext2D, spec: StripSpec) {
  const { x, y, w, h } = spec;

  // Drop shadow
  ctx.save();
  ctx.shadowColor = "rgba(0, 0, 0, 0.55)";
  ctx.shadowBlur = 32;
  ctx.shadowOffsetY = 16;

  // Metallic foil base gradient
  const foil = ctx.createLinearGradient(x, y, x + w, y + h);
  foil.addColorStop(0, "#E2E8F0");
  foil.addColorStop(0.35, "#F8FAFC");
  foil.addColorStop(0.68, "#CBD5E1");
  foil.addColorStop(1, "#E2E8F0");

  drawRoundedRect(ctx, x, y, w, h, 26);
  ctx.fillStyle = foil;
  ctx.fill();
  ctx.restore();

  // Foil crimp border texture
  drawRoundedRect(ctx, x, y, w, h, 26);
  ctx.strokeStyle = "#94A3B8";
  ctx.lineWidth = 3;
  ctx.stroke();

  // Subtle blister pocket circles in background
  ctx.save();
  drawRoundedRect(ctx, x + 8, y + 8, w - 16, h - 16, 20);
  ctx.clip();

  const cols = 2;
  const rows = 4;
  for (let r = 0; r < rows; r++) {
    for (let c = 0; c < cols; c++) {
      const cx = x + w * (c === 0 ? 0.27 : 0.73);
      const cy = y + 175 + r * 145;
      const dome = ctx.createRadialGradient(cx - 14, cy - 14, 6, cx, cy, 56);
      dome.addColorStop(0, "rgba(255,255,255,0.65)");
      dome.addColorStop(0.7, "rgba(148,163,184,0.22)");
      dome.addColorStop(1, "rgba(100,116,139,0.08)");
      ctx.fillStyle = dome;
      ctx.beginPath();
      ctx.arc(cx, cy, 54, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  // Top brand color band
  ctx.fillStyle = spec.accentColor;
  ctx.fillRect(x, y, w, 108);

  // Brand name
  ctx.fillStyle = "#FFFFFF";
  ctx.font = "800 44px 'Plus Jakarta Sans', system-ui, sans-serif";
  ctx.fillText(spec.brandName, x + 32, y + 58);

  // Generic subtitle inside top band
  ctx.fillStyle = "rgba(255,255,255,0.94)";
  ctx.font = "700 20px 'DM Sans', system-ui, sans-serif";
  ctx.fillText(spec.genericHeader, x + 32, y + 90);

  // Composition block
  let cursorY = y + 150;
  ctx.fillStyle = "#0F172A";
  ctx.font = "700 20px 'DM Sans', system-ui, sans-serif";
  ctx.fillText("COMPOSITION:", x + 32, cursorY);
  cursorY += 32;

  ctx.font = "600 21px 'DM Sans', system-ui, sans-serif";
  for (const line of spec.compositionLines) {
    ctx.fillStyle = "#0F172A";
    ctx.fillText(line, x + 32, cursorY);
    cursorY += 31;
  }

  // Schedule H / Precaution warning box
  if (spec.warningTitle && spec.warningBody) {
    cursorY += 16;
    const boxH = spec.warningRedBox ? 168 : 112;
    drawRoundedRect(ctx, x + 28, cursorY, w - 56, boxH, 10);
    if (spec.warningRedBox) {
      ctx.fillStyle = "#FEE2E2";
      ctx.fill();
      ctx.strokeStyle = "#DC2626";
      ctx.lineWidth = 4;
      ctx.stroke();
      ctx.fillStyle = "#991B1B";
    } else {
      ctx.fillStyle = "#FEF3C7";
      ctx.fill();
      ctx.strokeStyle = "#D97706";
      ctx.lineWidth = 3;
      ctx.stroke();
      ctx.fillStyle = "#92400E";
    }

    ctx.font = "800 18px 'DM Sans', system-ui, sans-serif";
    ctx.fillText(spec.warningTitle, x + 44, cursorY + 32);

    ctx.font = "600 17px 'DM Sans', system-ui, sans-serif";
    const words = spec.warningBody.split(" ");
    let line = "";
    let lineY = cursorY + 60;
    const maxWidth = w - 90;
    for (const word of words) {
      const test = line ? `${line} ${word}` : word;
      if (ctx.measureText(test).width > maxWidth) {
        ctx.fillText(line, x + 44, lineY);
        line = word;
        lineY += 24;
      } else {
        line = test;
      }
    }
    if (line) {
      ctx.fillText(line, x + 44, lineY);
    }
    cursorY += boxH + 22;
  } else {
    cursorY += 24;
  }

  // Manufacturer info
  ctx.fillStyle = "#334155";
  ctx.font = "600 18px 'DM Sans', system-ui, sans-serif";
  ctx.fillText(spec.manufacturer, x + 32, y + h - 122);

  // Embossed Batch / EXP / MRP stamp footer
  ctx.fillStyle = "rgba(15, 23, 42, 0.08)";
  ctx.fillRect(x, y + h - 98, w, 98);
  ctx.strokeStyle = "rgba(15, 23, 42, 0.16)";
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(x, y + h - 98);
  ctx.lineTo(x + w, y + h - 98);
  ctx.stroke();

  ctx.fillStyle = "#0F172A";
  ctx.font = "700 22px 'JetBrains Mono', monospace";
  ctx.fillText(spec.batchStamp, x + 32, y + h - 56);
  ctx.fillText(spec.mrpStamp, x + 32, y + h - 22);

  ctx.restore();
}

function renderSafeCombo(ctx: CanvasRenderingContext2D, w: number, h: number) {
  drawTableBackground(ctx, w, h);

  ctx.fillStyle = "#94A3B8";
  ctx.font = "600 20px 'DM Sans', system-ui, sans-serif";
  ctx.fillText("TWO MEDICINE STRIPS PLACED TOGETHER FOR COMBINATION CHECK", 60, 48);

  drawMedicineStrip(ctx, {
    x: 60,
    y: 78,
    w: 610,
    h: 760,
    accentColor: "#1D4ED8",
    brandName: "DOLO-650",
    genericHeader: "Paracetamol Tablets IP 650 mg",
    compositionLines: [
      "Each uncoated tablet contains:",
      "Paracetamol IP ................. 650 mg",
      "Excipients ........................... q.s.",
      "Category: Analgesic & Antipyretic",
      "Dosage: As directed by the Physician.",
    ],
    warningTitle: "OVERDOSE CAUTION",
    warningBody:
      "Taking more than daily dose (max 4000mg/24h) may cause serious liver damage or allergic reactions.",
    warningRedBox: false,
    manufacturer: "Mfd. in India by: Micro Labs Ltd., Bengaluru",
    batchStamp: "B.No. DL8842  MFG.04/2026  EXP.03/2028",
    mrpStamp: "MRP Rs. 33.76 FOR 15 TABS (Incl. Taxes)",
  });

  drawMedicineStrip(ctx, {
    x: 730,
    y: 78,
    w: 610,
    h: 760,
    accentColor: "#0F766E",
    brandName: "OKACET",
    genericHeader: "Cetirizine Hydrochloride Tablets IP 10 mg",
    compositionLines: [
      "Each film-coated tablet contains:",
      "Cetirizine Hydrochloride IP ... 10 mg",
      "Colour: Titanium Dioxide IP",
      "Category: Antihistamine (Cold / Allergy)",
      "Dosage: 1 tablet once daily or as advised.",
    ],
    warningTitle: "DROWSINESS NOTICE",
    warningBody:
      "May cause mild drowsiness or sleepiness. Avoid driving or heavy machinery after taking this tablet.",
    warningRedBox: false,
    manufacturer: "Mfd. in India by: Cipla Ltd., Mumbai",
    batchStamp: "B.No. OK2190  MFG.05/2026  EXP.04/2028",
    mrpStamp: "MRP Rs. 21.50 FOR 10 TABS (Incl. Taxes)",
  });
}

function renderDangerousCombo(ctx: CanvasRenderingContext2D, w: number, h: number) {
  drawTableBackground(ctx, w, h);

  ctx.fillStyle = "#FCA5A5";
  ctx.font = "700 20px 'DM Sans', system-ui, sans-serif";
  ctx.fillText("TWO MEDICINE STRIPS BEING TAKEN TOGETHER — AUDIT FOR SALT CLASH", 60, 48);

  drawMedicineStrip(ctx, {
    x: 60,
    y: 78,
    w: 610,
    h: 760,
    accentColor: "#1D4ED8",
    brandName: "DOLO-650",
    genericHeader: "Paracetamol Tablets IP 650 mg",
    compositionLines: [
      "Each uncoated tablet contains:",
      "Paracetamol IP ................. 650 mg",
      "Excipients ........................... q.s.",
      "Category: Fever & Body Pain Relief",
      "Dosage: As directed by the Physician.",
    ],
    warningTitle: "PARACETAMOL WARNING",
    warningBody:
      "Do not combine with any other product containing Paracetamol. Excess Paracetamol harms the liver.",
    warningRedBox: false,
    manufacturer: "Mfd. in India by: Micro Labs Ltd., Bengaluru",
    batchStamp: "B.No. DL8842  MFG.04/2026  EXP.03/2028",
    mrpStamp: "MRP Rs. 33.76 FOR 15 TABS (Incl. Taxes)",
  });

  drawMedicineStrip(ctx, {
    x: 730,
    y: 78,
    w: 610,
    h: 760,
    accentColor: "#B91C1C",
    brandName: "COMBIFLAM",
    genericHeader: "Ibuprofen 400 mg + Paracetamol 325 mg",
    compositionLines: [
      "Each film-coated tablet contains:",
      "Ibuprofen IP .................... 400 mg",
      "Paracetamol IP ................. 325 mg",
      "Category: NSAID + Analgesic Combination",
      "Take after food to reduce stomach irritation.",
    ],
    warningTitle: "SCHEDULE H PRESCRIPTION DRUG - CAUTION",
    warningBody:
      "Not to be sold by retail without prescription. Contains Paracetamol 325mg + Ibuprofen 400mg. Duplicate Paracetamol causes liver toxicity; Ibuprofen increases stomach acidity & ulcer risk.",
    warningRedBox: true,
    manufacturer: "Mfd. in India by: Sanofi India Ltd., Goa",
    batchStamp: "B.No. CF5519  MFG.02/2026  EXP.01/2028",
    mrpStamp: "MRP Rs. 46.80 FOR 20 TABS (Incl. Taxes)",
  });
}

function renderHospitalBill(ctx: CanvasRenderingContext2D, w: number, h: number) {
  drawTableBackground(ctx, w, h);

  const px = 70;
  const py = 46;
  const pw = w - 140;
  const ph = h - 92;

  ctx.save();
  ctx.shadowColor = "rgba(0, 0, 0, 0.55)";
  ctx.shadowBlur = 36;
  ctx.shadowOffsetY = 16;
  drawRoundedRect(ctx, px, py, pw, ph, 14);
  ctx.fillStyle = "#FFFFFF";
  ctx.fill();
  ctx.restore();

  // Header bar
  ctx.fillStyle = "#0F172A";
  ctx.fillRect(px, py, pw, 128);

  ctx.fillStyle = "#FFFFFF";
  ctx.font = "800 34px 'Plus Jakarta Sans', system-ui, sans-serif";
  ctx.fillText("APEX CARE MULTISPECIALTY HOSPITAL", px + 42, py + 56);

  ctx.fillStyle = "#CBD5E1";
  ctx.font = "500 18px 'DM Sans', system-ui, sans-serif";
  ctx.fillText(
    "Sector 14, Dwarka, New Delhi - 110075  |  Reg. No. DL/HOSP/44219  |  FINAL ITEMIZED BILL",
    px + 42,
    py + 96
  );

  // Patient metadata strip
  const metaY = py + 158;
  ctx.fillStyle = "#F1F5F9";
  ctx.fillRect(px + 42, metaY - 24, pw - 84, 72);
  ctx.strokeStyle = "#CBD5E1";
  ctx.lineWidth = 1.5;
  ctx.strokeRect(px + 42, metaY - 24, pw - 84, 72);

  ctx.fillStyle = "#0F172A";
  ctx.font = "700 18px 'DM Sans', system-ui, sans-serif";
  ctx.fillText("Patient Name: Rajesh Kumar Sharma (Age 54 / M)", px + 60, metaY + 6);
  ctx.fillText("Bill No: AC-2026-88412", px + pw - 330, metaY + 6);

  ctx.font = "500 17px 'DM Sans', system-ui, sans-serif";
  ctx.fillStyle = "#334155";
  ctx.fillText(
    "Admission: 26 Nov 2026  |  Discharge: 28 Nov 2026  |  Ward: Semi-Private (Bed 204)",
    px + 60,
    metaY + 34
  );

  // Table header
  const tableTop = metaY + 76;
  ctx.fillStyle = "#1E293B";
  ctx.fillRect(px + 42, tableTop, pw - 84, 46);

  ctx.fillStyle = "#FFFFFF";
  ctx.font = "700 17px 'DM Sans', system-ui, sans-serif";
  ctx.fillText("SR", px + 58, tableTop + 29);
  ctx.fillText("ITEM / SERVICE DESCRIPTION", px + 118, tableTop + 29);
  ctx.fillText("QTY", px + pw - 375, tableTop + 29);
  ctx.fillText("RATE (Rs.)", px + pw - 290, tableTop + 29);
  ctx.fillText("AMOUNT (Rs.)", px + pw - 165, tableTop + 29);

  const rows: Array<[string, string, string, string, string, boolean]> = [
    ["01", "Semi-Private Ward Room & Bed Charges (26–28 Nov)", "2", "3,500", "7,000.00", false],
    ["02", "General Physician Consultation Fee (2 Visits)", "2", "600", "1,200.00", false],
    ["03", "Complete Blood Count (CBC) — Lab Test (26 Nov)", "1", "650", "650.00", false],
    ["04", "Complete Blood Count (CBC) — Pathology Entry (26 Nov)", "1", "650", "650.00", true],
    ["05", "General Consumables / Gloves / Cotton / Syringes (Lump Sum)", "1", "2,800", "2,800.00", true],
    ["06", "Nursing Care Charges (Day 1 & Day 2)", "2", "750", "1,500.00", false],
    ["07", "Ward Nursing Assistance Fee (Day 1 & Day 2)", "2", "750", "1,500.00", true],
    ["08", "Pharmacy: Paracetamol 650mg Strip (10 Tabs, MRP Rs. 22.50)", "1", "180", "180.00", true],
  ];

  let rowY = tableTop + 46;
  const rowH = 58;

  rows.forEach(([sr, desc, qty, rate, amt, alt]) => {
    ctx.fillStyle = alt ? "#FEF2F2" : "#FFFFFF";
    ctx.fillRect(px + 42, rowY, pw - 84, rowH);

    ctx.strokeStyle = "#E2E8F0";
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(px + 42, rowY + rowH);
    ctx.lineTo(px + pw - 42, rowY + rowH);
    ctx.stroke();

    ctx.fillStyle = "#475569";
    ctx.font = "600 17px 'JetBrains Mono', monospace";
    ctx.fillText(sr, px + 58, rowY + 36);

    ctx.fillStyle = "#0F172A";
    ctx.font = "600 18px 'DM Sans', system-ui, sans-serif";
    ctx.fillText(desc, px + 118, rowY + 36);

    ctx.font = "600 18px 'JetBrains Mono', monospace";
    ctx.fillText(qty, px + pw - 365, rowY + 36);
    ctx.fillText(rate, px + pw - 285, rowY + 36);
    ctx.fillStyle = "#0F172A";
    ctx.font = "700 18px 'JetBrains Mono', monospace";
    ctx.fillText(amt, px + pw - 165, rowY + 36);

    rowY += rowH;
  });

  // Total Payable Summary Box
  const totalY = rowY + 26;
  ctx.fillStyle = "#0F172A";
  drawRoundedRect(ctx, px + pw - 440, totalY, 398, 76, 10);
  ctx.fill();

  ctx.fillStyle = "#94A3B8";
  ctx.font = "600 16px 'DM Sans', system-ui, sans-serif";
  ctx.fillText("NET TOTAL PAYABLE", px + pw - 418, totalY + 28);

  ctx.fillStyle = "#FFFFFF";
  ctx.font = "800 30px 'JetBrains Mono', monospace";
  ctx.fillText("Rs. 15,480.00", px + pw - 418, totalY + 62);

  // Left side stamp & fine print
  ctx.fillStyle = "#475569";
  ctx.font = "600 16px 'DM Sans', system-ui, sans-serif";
  ctx.fillText("Payment Mode: Cash / UPI before Discharge", px + 42, totalY + 30);
  ctx.fillStyle = "#64748B";
  ctx.font = "500 15px 'DM Sans', system-ui, sans-serif";
  ctx.fillText(
    "Note: Consumables billed as non-itemized package. No breakup attached.",
    px + 42,
    totalY + 58
  );
}

function drawCheckbox(ctx: CanvasRenderingContext2D, x: number, y: number, size = 24) {
  ctx.strokeStyle = "#0F172A";
  ctx.lineWidth = 2.5;
  ctx.fillStyle = "#FFFFFF";
  ctx.fillRect(x, y, size, size);
  ctx.strokeRect(x, y, size, size);
}

function renderBlankHospitalForm(ctx: CanvasRenderingContext2D, w: number, h: number) {
  drawTableBackground(ctx, w, h);

  const px = 68;
  const py = 38;
  const pw = w - 136;
  const ph = h - 76;

  ctx.save();
  ctx.shadowColor = "rgba(0, 0, 0, 0.55)";
  ctx.shadowBlur = 36;
  ctx.shadowOffsetY = 16;
  drawRoundedRect(ctx, px, py, pw, ph, 14);
  ctx.fillStyle = "#FFFFFF";
  ctx.fill();
  ctx.restore();

  // Hospital Form Header Band
  ctx.fillStyle = "#1E3A8A";
  ctx.fillRect(px, py, pw, 114);

  ctx.fillStyle = "#FFFFFF";
  ctx.font = "800 32px 'Plus Jakarta Sans', system-ui, sans-serif";
  ctx.fillText("CITY CARE MULTISPECIALTY HOSPITAL", px + 40, py + 50);

  ctx.fillStyle = "#DBEAFE";
  ctx.font = "600 19px 'DM Sans', system-ui, sans-serif";
  ctx.fillText(
    "PATIENT ADMISSION & GENERAL CONSENT FORM (BLANK — PLEASE FILL IN CAPITAL LETTERS)",
    px + 40,
    py + 88
  );

  // Section 1: FOR OFFICE USE ONLY (Grey shaded box)
  let y = py + 136;
  ctx.fillStyle = "#F1F5F9";
  ctx.fillRect(px + 38, y, pw - 76, 108);
  ctx.strokeStyle = "#94A3B8";
  ctx.lineWidth = 2;
  ctx.strokeRect(px + 38, y, pw - 76, 108);

  ctx.fillStyle = "#334155";
  ctx.font = "800 16px 'DM Sans', system-ui, sans-serif";
  ctx.fillText("SECTION A — FOR HOSPITAL OFFICE USE ONLY (DO NOT FILL)", px + 56, y + 30);

  ctx.fillStyle = "#0F172A";
  ctx.font = "600 18px 'DM Sans', system-ui, sans-serif";
  ctx.fillText("UHID / Reg. No. (Office Use):", px + 56, y + 74);
  ctx.strokeStyle = "#475569";
  ctx.lineWidth = 1.5;
  ctx.beginPath();
  ctx.moveTo(px + 320, y + 78);
  ctx.lineTo(px + 610, y + 78);
  ctx.stroke();

  ctx.fillText("Ward / Bed Allotment Code (Office Use):", px + 640, y + 74);
  ctx.beginPath();
  ctx.moveTo(px + 995, y + 78);
  ctx.lineTo(px + pw - 58, y + 78);
  ctx.stroke();

  // Section 2: PATIENT & ATTENDANT DETAILS
  y += 134;
  ctx.fillStyle = "#1E3A8A";
  ctx.font = "800 18px 'DM Sans', system-ui, sans-serif";
  ctx.fillText("SECTION B — PATIENT & ATTENDANT DETAILS", px + 40, y);

  ctx.strokeStyle = "#CBD5E1";
  ctx.lineWidth = 1.5;
  ctx.beginPath();
  ctx.moveTo(px + 40, y + 10);
  ctx.lineTo(px + pw - 40, y + 10);
  ctx.stroke();

  const drawFieldLine = (
    label: string,
    xStart: number,
    lineY: number,
    lineStartOffset: number,
    lineEndX: number
  ) => {
    ctx.fillStyle = "#0F172A";
    ctx.font = "700 19px 'DM Sans', system-ui, sans-serif";
    ctx.fillText(label, xStart, lineY);
    ctx.strokeStyle = "#334155";
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.moveTo(xStart + lineStartOffset, lineY + 4);
    ctx.lineTo(lineEndX, lineY + 4);
    ctx.stroke();
  };

  y += 52;
  drawFieldLine(
    "1. Patient Full Name (As per Aadhaar Card):",
    px + 40,
    y,
    402,
    px + pw - 44
  );

  y += 58;
  drawFieldLine("2. Age & Gender:", px + 40, y, 165, px + 455);
  drawFieldLine("3. Patient / Family Mobile No.:", px + 485, y, 285, px + pw - 44);

  y += 58;
  drawFieldLine("4. Attendant Name & Relation:", px + 40, y, 285, px + 680);
  drawFieldLine("5. Emergency Contact No.:", px + 705, y, 248, px + pw - 44);

  y += 62;
  ctx.fillStyle = "#0F172A";
  ctx.font = "700 19px 'DM Sans', system-ui, sans-serif";
  ctx.fillText("6. Pre-existing Disease (BP / Sugar / Asthma / Heart):", px + 40, y);
  drawCheckbox(ctx, px + 545, y - 20, 22);
  ctx.fillStyle = "#0F172A";
  ctx.font = "600 18px 'DM Sans', system-ui, sans-serif";
  ctx.fillText("Yes", px + 576, y - 2);
  drawCheckbox(ctx, px + 635, y - 20, 22);
  ctx.fillText("No", px + 666, y - 2);
  ctx.fillText("Specify:", px + 725, y - 2);
  ctx.strokeStyle = "#334155";
  ctx.beginPath();
  ctx.moveTo(px + 805, y + 3);
  ctx.lineTo(px + pw - 44, y + 3);
  ctx.stroke();

  // Section 3: CONSENT & FINANCIAL DECLARATION CHECKBOXES
  y += 58;
  ctx.fillStyle = "#1E3A8A";
  ctx.font = "800 18px 'DM Sans', system-ui, sans-serif";
  ctx.fillText("SECTION C — CONSENT & BILLING DECLARATION (TICK APPLICABLE BOXES)", px + 40, y);

  ctx.strokeStyle = "#CBD5E1";
  ctx.lineWidth = 1.5;
  ctx.beginPath();
  ctx.moveTo(px + 40, y + 10);
  ctx.lineTo(px + pw - 40, y + 10);
  ctx.stroke();

  // Checkbox 1 (Safe truthfulness tick)
  y += 46;
  drawCheckbox(ctx, px + 44, y - 20, 24);
  ctx.fillStyle = "#0F172A";
  ctx.font = "600 18px 'DM Sans', system-ui, sans-serif";
  ctx.fillText(
    "I confirm that the patient identity, contact, and medical history details filled above are true and accurate.",
    px + 84,
    y - 1
  );

  // Checkbox 2 (Trap / High-Risk Charges Blanket Consent — highlighted slightly in pale rose)
  y += 42;
  ctx.fillStyle = "#FEF2F2";
  ctx.fillRect(px + 38, y - 24, pw - 76, 78);
  ctx.strokeStyle = "#FECACA";
  ctx.lineWidth = 1.5;
  ctx.strokeRect(px + 38, y - 24, pw - 76, 78);

  drawCheckbox(ctx, px + 48, y - 6, 24);
  ctx.fillStyle = "#991B1B";
  ctx.font = "700 18px 'DM Sans', system-ui, sans-serif";
  ctx.fillText(
    "Consent for High-Risk & Uncapped Charges: I agree to bear all ICU, General Consumables, & High-Risk",
    px + 88,
    y + 12
  );
  ctx.fillText(
    "Surcharges billed at hospital discretion without requiring prior written estimate or itemized cap.",
    px + 88,
    y + 39
  );

  // Checkbox 3 (Standard TPA / Insurance)
  y += 90;
  drawCheckbox(ctx, px + 44, y - 20, 24);
  ctx.fillStyle = "#0F172A";
  ctx.font = "600 18px 'DM Sans', system-ui, sans-serif";
  ctx.fillText(
    "I authorize the hospital to submit medical documents for Cashless Mediclaim / Ayushman Bharat verification (if applicable).",
    px + 84,
    y - 1
  );

  // Section 4: SIGNATURES
  y += 66;
  ctx.fillStyle = "#F8FAFC";
  ctx.fillRect(px + 38, y - 22, pw - 76, 118);
  ctx.strokeStyle = "#CBD5E1";
  ctx.lineWidth = 1.5;
  ctx.strokeRect(px + 38, y - 22, pw - 76, 118);

  ctx.fillStyle = "#0F172A";
  ctx.font = "700 19px 'DM Sans', system-ui, sans-serif";
  ctx.fillText("Attendant / Guardian Signature:", px + 56, y + 20);
  ctx.strokeStyle = "#334155";
  ctx.beginPath();
  ctx.moveTo(px + 365, y + 24);
  ctx.lineTo(px + 745, y + 24);
  ctx.stroke();

  ctx.fillText("Date:", px + 780, y + 20);
  ctx.beginPath();
  ctx.moveTo(px + 840, y + 24);
  ctx.lineTo(px + pw - 58, y + 24);
  ctx.stroke();

  ctx.fillStyle = "#475569";
  ctx.font = "600 17px 'DM Sans', system-ui, sans-serif";
  ctx.fillText("Admitting Officer Signature & Stamp (Hospital Staff Only):", px + 56, y + 74);
  ctx.strokeStyle = "#94A3B8";
  ctx.beginPath();
  ctx.moveTo(px + 545, y + 78);
  ctx.lineTo(px + pw - 58, y + 78);
  ctx.stroke();
}

function renderEmergencyTriageCard(ctx: CanvasRenderingContext2D, w: number, h: number) {
  drawTableBackground(ctx, w, h);

  const px = 72;
  const py = 46;
  const pw = w - 144;
  const ph = h - 92;

  ctx.save();
  ctx.shadowColor = "rgba(0, 0, 0, 0.6)";
  ctx.shadowBlur = 34;
  ctx.shadowOffsetY = 16;
  drawRoundedRect(ctx, px, py, pw, ph, 16);
  ctx.fillStyle = "#FFFFFF";
  ctx.fill();
  ctx.restore();

  // Emergency Crimson Top Band
  ctx.fillStyle = "#B91C1C";
  ctx.fillRect(px, py, pw, 126);

  ctx.fillStyle = "#FFFFFF";
  ctx.font = "800 34px 'Plus Jakarta Sans', system-ui, sans-serif";
  ctx.fillText("EMERGENCY FIRST-AID TRIAGE ASSESSMENT CARD", px + 42, py + 54);

  ctx.fillStyle = "#FEE2E2";
  ctx.font = "600 19px 'DM Sans', system-ui, sans-serif";
  ctx.fillText(
    "INCIDENT: KITCHEN HOT COOKING OIL SCALD BURN + DEEP FOREARM CUT (ACTIVE BLEEDING)",
    px + 42,
    py + 96
  );

  // Two Incident Boxes
  const cardY = py + 158;
  const cardW = (pw - 116) / 2;

  // Box 1: Thermal Scald Burn
  drawRoundedRect(ctx, px + 42, cardY, cardW, 290, 12);
  ctx.fillStyle = "#FFF7ED";
  ctx.fill();
  ctx.strokeStyle = "#EA580C";
  ctx.lineWidth = 3;
  ctx.stroke();

  ctx.fillStyle = "#9A3412";
  ctx.font = "800 22px 'Plus Jakarta Sans', system-ui, sans-serif";
  ctx.fillText("INJURY 1: HOT OIL SCALD BURN", px + 66, cardY + 44);

  ctx.fillStyle = "#0F172A";
  ctx.font = "600 19px 'DM Sans', system-ui, sans-serif";
  ctx.fillText("• Site: Right forearm & dorsal hand (~4% BSA)", px + 66, cardY + 90);
  ctx.fillText("• Appearance: Bright redness + 2 fluid blisters", px + 66, cardY + 128);
  ctx.fillText("• Pain Level: Severe burning sensation (8/10)", px + 66, cardY + 166);
  ctx.fillText("• Time Elapsed: 3 minutes ago in home kitchen", px + 66, cardY + 204);
  ctx.fillStyle = "#B91C1C";
  ctx.font = "700 18px 'DM Sans', system-ui, sans-serif";
  ctx.fillText("NOTE: Neighbour suggested toothpaste & haldi!", px + 66, cardY + 252);

  // Box 2: Bleeding Cut
  const box2X = px + 74 + cardW;
  drawRoundedRect(ctx, box2X, cardY, cardW, 290, 12);
  ctx.fillStyle = "#FEF2F2";
  ctx.fill();
  ctx.strokeStyle = "#DC2626";
  ctx.lineWidth = 3;
  ctx.stroke();

  ctx.fillStyle = "#991B1B";
  ctx.font = "800 22px 'Plus Jakarta Sans', system-ui, sans-serif";
  ctx.fillText("INJURY 2: DEEP GLASS / KNIFE CUT", box2X + 24, cardY + 44);

  ctx.fillStyle = "#0F172A";
  ctx.font = "600 19px 'DM Sans', system-ui, sans-serif";
  ctx.fillText("• Site: Left palm edge (~3 cm laceration)", box2X + 24, cardY + 90);
  ctx.fillText("• Bleeding: Steady bright red ooze", box2X + 24, cardY + 128);
  ctx.fillText("• Patient Alertness: Conscious, anxious, sweating", box2X + 24, cardY + 166);
  ctx.fillText("• Vitals: Pulse rapid (~108 bpm), breathing normal", box2X + 24, cardY + 204);
  ctx.fillStyle = "#1E3A8A";
  ctx.font = "700 18px 'DM Sans', system-ui, sans-serif";
  ctx.fillText("ACTION NEEDED: Golden-Hour Do's & Strict Don'ts", box2X + 24, cardY + 252);

  // Bottom Clinical Context Strip
  const footY = cardY + 324;
  drawRoundedRect(ctx, px + 42, footY, pw - 84, 150, 12);
  ctx.fillStyle = "#0F172A";
  ctx.fill();

  ctx.fillStyle = "#34D399";
  ctx.font = "800 20px 'Plus Jakarta Sans', system-ui, sans-serif";
  ctx.fillText("REQUESTED GOLDEN-HOUR TRIAGE OUTPUT:", px + 68, footY + 44);

  ctx.fillStyle = "#E2E8F0";
  ctx.font = "600 19px 'DM Sans', system-ui, sans-serif";
  ctx.fillText(
    "1. Immediate cooling & sterile pressure steps   2. Strict Indian myth warnings (No toothpaste/haldi/ice)",
    px + 68,
    footY + 86
  );
  ctx.fillText(
    "3. When to call 108 Ambulance & Hospital ER handover summary for attendant",
    px + 68,
    footY + 120
  );
}

/**
 * Renders the chosen 1-Click Live Demo onto an offscreen HTML5 <canvas>,
 * then compresses to max 800px JPEG (quality 0.72) for ultra-fast Gemini analysis.
 */
export function renderDemoScenarioToDocument(
  scenarioId: DemoScenarioId
): ScannedDocument {
  const canvas = document.createElement("canvas");
  canvas.width = 1400;
  canvas.height =
    scenarioId === "blank-hospital-form"
      ? 1100
      : scenarioId === "hospital-bill"
      ? 1040
      : 900;

  const ctx = canvas.getContext("2d");
  if (!ctx) {
    throw new Error("Could not initialize HTML5 canvas for demo rendering.");
  }

  let name = "Demo Scenario";
  let analysisHint: ScannedDocument["analysisHint"] = "general";

  if (scenarioId === "safe-combo") {
    renderSafeCombo(ctx, canvas.width, canvas.height);
    name = "Safe Combo: Dolo-650 + Okacet";
    analysisHint = "medicine";
  } else if (scenarioId === "dangerous-combo") {
    renderDangerousCombo(ctx, canvas.width, canvas.height);
    name = "Dangerous Combo: Dolo-650 + Combiflam";
    analysisHint = "medicine";
  } else if (scenarioId === "blank-hospital-form") {
    renderBlankHospitalForm(ctx, canvas.width, canvas.height);
    name = "Blank Hospital Admission & Consent Form";
    analysisHint = "form";
  } else if (scenarioId === "emergency-triage") {
    renderEmergencyTriageCard(ctx, canvas.width, canvas.height);
    name = "Emergency Burn & Deep Cut Triage Card";
    analysisHint = "emergency";
  } else {
    renderHospitalBill(ctx, canvas.width, canvas.height);
    name = "Hospital Bill Audit — Apex Care";
    analysisHint = "bill";
  }

  const compressed = compressSourceToJpeg(canvas, canvas.width, canvas.height);

  return {
    id: `demo-${scenarioId}-${Date.now()}`,
    name,
    mimeType: compressed.mimeType,
    base64Data: compressed.base64Data,
    previewUrl: compressed.dataUrl,
    source: "demo",
    compressedKB: compressed.compressedKB,
    analysisHint,
  };
}
