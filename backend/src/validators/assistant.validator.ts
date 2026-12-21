import {
  AssistantHistoryItem,
  ConsultationType,
  SupportedLang,
  VoiceGender,
} from "../types/assistant.type";

export const MAX_TEXT_LENGTH = 500;
export const MAX_HISTORY_ITEMS = 10;
export const ALLOWED_LANGS: readonly SupportedLang[] = ["ml-IN", "en-IN"];
export const ALLOWED_GENDERS: readonly VoiceGender[] = ["male", "female"];
export const ALLOWED_CONSULTATION_TYPES: readonly ConsultationType[] = [
  "video",
  "chat",
];

const OBJECT_ID_REGEX = /^[a-fA-F0-9]{24}$/;

const EMERGENCY_PATTERNS: readonly RegExp[] = [
  // English
  /\bchest\s+pain\b/i,
  /\bheart\s+attack\b/i,
  /\bcan'?t\s+breathe?\b/i,
  /\bcannot\s+breathe?\b/i,
  /\btrouble\s+breathing\b/i,
  /\bshortness\s+of\s+breath\b/i,
  /\bsevere\s+bleeding\b/i,
  /\bheavy\s+bleeding\b/i,
  /\bunconscious\b/i,
  /\bfainted\b/i,
  /\bstroke\b/i,
  /\bseizure\b/i,
  /\bsudden\s+severe\s+headache\b/i,
  /\bworst\s+headache\b/i,
  /\bvision\s+(loss|change)\b/i,
  /\bsuicid(e|al)\b/i,
  /\bkill\s+myself\b/i,
  /\bself[- ]?harm\b/i,
  /\boverdose\b/i,
  // Malayalam
  /നെഞ്ചു\s*വേദന/,
  /ഹൃദയാഘാതം/,
  /ശ്വാസം\s*മുട്ടൽ/,
  /ശ്വസിക്കാൻ\s*പറ്റുന്നില്ല/,
  /ശ്വാസം\s*എടുക്കാൻ\s*പറ്റുന്നില്ല/,
  /അമിത\s*രക്തസ്രാവം/,
  /രക്തം\s*നിൽക്കുന്നില്ല/,
  /ബോധം\s*കെട്ടു/,
  /ബോധമില്ല/,
  /പക്ഷാഘാതം/,
  /സ്ട്രോക്ക്/,
  /പെട്ടെന്നുള്ള\s*കഠിനമായ\s*തലവേദന/,
  /കാഴ്ച\s*മങ്ങ/,
  /ആത്മഹത്യ/,
  /മരിക്കണം/,
  /സ്വയം\s*ഉപദ്രവ/,
];

export const detectEmergency = (text: string): boolean => {
  const normalized = text.trim();
  return EMERGENCY_PATTERNS.some((pattern) => pattern.test(normalized));
};

export const isValidObjectId = (value: unknown): value is string => {
  return typeof value === "string" && OBJECT_ID_REGEX.test(value.trim());
};

export const isValidSessionId = (value: unknown): string => {
  if (typeof value !== "string") return "default";
  const cleaned = value.trim().slice(0, 80);
  return cleaned || "default";
};

export const isAllowedNavigateRoute = (route: string): boolean => {
  const allowedStatic = [
    "/doctors",
    "/patient-details",
    "/consultation-type",
    "/payment",
  ];
  if (allowedStatic.includes(route)) return true;
  return /^\/booking\/[a-fA-F0-9]{24}$/.test(route);
};

export const parseHistory = (rawHistory: unknown): AssistantHistoryItem[] => {
  if (!Array.isArray(rawHistory)) return [];
  return rawHistory
    .filter(
      (item): item is AssistantHistoryItem =>
        Boolean(item) &&
        typeof item === "object" &&
        ((item as AssistantHistoryItem).role === "user" ||
          (item as AssistantHistoryItem).role === "model") &&
        typeof (item as AssistantHistoryItem).text === "string" &&
        (item as AssistantHistoryItem).text.trim().length > 0
    )
    .slice(-MAX_HISTORY_ITEMS)
    .map((item) => ({
      role: item.role,
      text: item.text.trim().slice(0, MAX_TEXT_LENGTH),
    }));
};

export interface SearchDoctorsArgs {
  specialty: string;
  maxFee?: number;
  sortBy?: "rating" | "fee" | "experience";
}

export const validateSearchDoctorsArgs = (
  raw: Record<string, unknown>
): { ok: true; data: SearchDoctorsArgs } | { ok: false; error: string } => {
  const specialty =
    typeof raw.specialty === "string" ? raw.specialty.trim() : "";
  if (!specialty || specialty.length > 100) {
    return { ok: false, error: "specialty must be a non-empty string." };
  }

  let maxFee: number | undefined;
  if (raw.maxFee !== undefined && raw.maxFee !== null) {
    const parsedFee = Number(raw.maxFee);
    if (!Number.isFinite(parsedFee) || parsedFee <= 0 || parsedFee > 100000) {
      return { ok: false, error: "maxFee must be a positive number." };
    }
    maxFee = parsedFee;
  }

  let sortBy: "rating" | "fee" | "experience" | undefined;
  if (raw.sortBy !== undefined && raw.sortBy !== null) {
    if (
      raw.sortBy !== "rating" &&
      raw.sortBy !== "fee" &&
      raw.sortBy !== "experience"
    ) {
      return {
        ok: false,
        error: "sortBy must be one of rating, fee, or experience.",
      };
    }
    sortBy = raw.sortBy;
  }

  return { ok: true, data: { specialty, maxFee, sortBy } };
};

export interface GetAvailableSlotsArgs {
  doctorId: string;
  date: string;
}

export const validateGetAvailableSlotsArgs = (
  raw: Record<string, unknown>
): { ok: true; data: GetAvailableSlotsArgs } | { ok: false; error: string } => {
  if (!isValidObjectId(raw.doctorId)) {
    return { ok: false, error: "doctorId must be a valid doctor ID." };
  }
  const date = typeof raw.date === "string" ? raw.date.trim() : "";
  if (!date || date.length > 40) {
    return {
      ok: false,
      error:
        'date must be "today", "tomorrow", a weekday name, or YYYY-MM-DD.',
    };
  }
  return {
    ok: true,
    data: { doctorId: raw.doctorId.trim(), date },
  };
};

export interface UpdateBookingDraftArgs {
  symptoms?: string;
  specialty?: string;
  doctorId?: string;
  date?: string;
  slotId?: string;
  time?: string;
  consultationType?: ConsultationType;
  reasonForVisit?: string;
  profileConfirmed?: boolean;
}

export const validateUpdateBookingDraftArgs = (
  raw: Record<string, unknown>
): { ok: true; data: UpdateBookingDraftArgs } | { ok: false; error: string } => {
  const data: UpdateBookingDraftArgs = {};

  if (typeof raw.symptoms === "string" && raw.symptoms.trim()) {
    data.symptoms = raw.symptoms.trim().slice(0, 300);
  }
  if (typeof raw.specialty === "string" && raw.specialty.trim()) {
    data.specialty = raw.specialty.trim().slice(0, 100);
  }
  if (raw.doctorId !== undefined && raw.doctorId !== null) {
    if (!isValidObjectId(raw.doctorId)) {
      return { ok: false, error: "doctorId must be a valid doctor ID." };
    }
    data.doctorId = raw.doctorId.trim();
  }
  if (typeof raw.date === "string" && raw.date.trim()) {
    data.date = raw.date.trim().slice(0, 40);
  }
  if (typeof raw.slotId === "string" && raw.slotId.trim()) {
    data.slotId = raw.slotId.trim().slice(0, 100);
  }
  if (typeof raw.time === "string" && raw.time.trim()) {
    data.time = raw.time.trim().slice(0, 50);
  }
  if (raw.consultationType !== undefined && raw.consultationType !== null) {
    if (
      typeof raw.consultationType !== "string" ||
      !ALLOWED_CONSULTATION_TYPES.includes(
        raw.consultationType as ConsultationType
      )
    ) {
      return {
        ok: false,
        error: 'consultationType must be "video" or "chat".',
      };
    }
    data.consultationType = raw.consultationType as ConsultationType;
  }
  if (typeof raw.reasonForVisit === "string" && raw.reasonForVisit.trim()) {
    data.reasonForVisit = raw.reasonForVisit.trim().slice(0, 300);
  }
  if (typeof raw.profileConfirmed === "boolean") {
    data.profileConfirmed = raw.profileConfirmed;
  }

  return { ok: true, data };
};

export interface ConfirmBookingArgs {
  confirmationId?: string;
}

export const validateConfirmBookingArgs = (
  raw: Record<string, unknown>
): { ok: true; data: ConfirmBookingArgs } | { ok: false; error: string } => {
  const confirmationId =
    typeof raw.confirmationId === "string" && raw.confirmationId.trim()
      ? raw.confirmationId.trim().slice(0, 100)
      : undefined;
  return { ok: true, data: { confirmationId } };
};
