import crypto from "crypto";
import { FunctionDeclaration, Type } from "@google/genai";
import { ISpecialtyRepository } from "../repositories/interfaces/ISpecialtyRepository";
import { IDoctorRepository } from "../repositories/interfaces/IDoctor.repository";
import { IUserRepository } from "../repositories/interfaces/IUser.repository";
import { IScheduleService } from "./interfaces/IScheduleService";
import { VerificationStatus } from "../dtos/doctor.dtos/doctor.dto";
import { DOCTOR_PUBLIC_DEFAULTS } from "../constants/constants";
import {
  AssistantDoctorCardData,
  AssistantSlotItem,
  AssistantSlotsCardData,
  AssistantSummaryCardData,
  AssistantUI,
  AssistantUserContext,
  BookingDraft,
  BookingStep,
  ConfirmationRecord,
  ConsultationType,
  PreparedBookingPayload,
  SlotPeriod,
  SupportedLang,
} from "../types/assistant.type";
import {
  isAllowedNavigateRoute,
  validateConfirmBookingArgs,
  validateGetAvailableSlotsArgs,
  validateUpdateBookingDraftArgs,
  validateSearchDoctorsArgs,
} from "../validators/assistant.validator";
import {
  addDaysToISTDateString,
  formatISTFriendlyDate,
  formatTimeForSpeech,
  getDayLabelForSpeech,
  getISTDateString,
  isSlotInPastIST,
  resolveISTDateInput,
} from "../utils/istDate.util";
import { IUserDocument } from "../types/user.type";

const CONFIRMATION_TTL_MS = 5 * 60 * 1000;
const DRAFT_TTL_MS = 30 * 60 * 1000;
const NEAREST_DATE_LOOKAHEAD_DAYS = 7;

export const GUEST_AUTH_ERROR = {
  error: "AUTH_REQUIRED",
  message: "Please sign in to continue with booking.",
} as const;

export const ASSISTANT_TOOL_DECLARATIONS: FunctionDeclaration[] = [
  {
    name: "getSpecialties",
    description:
      "Get the list of active doctor specialties that actually exist in the TakeCare database. Always call this before suggesting a specialty.",
    parameters: {
      type: Type.OBJECT,
      properties: {},
    },
  },
  {
    name: "searchDoctors",
    description:
      "Search approved and active doctors by exact specialty name from getSpecialties. Returns doctors and a spokenSummary listing every doctor.",
    parameters: {
      type: Type.OBJECT,
      properties: {
        specialty: {
          type: Type.STRING,
          description: "Exact specialty name from getSpecialties.",
        },
        maxFee: {
          type: Type.NUMBER,
          description: "Optional maximum consultation fee in INR.",
        },
        sortBy: {
          type: Type.STRING,
          description: 'Optional sort order: "rating", "fee", or "experience".',
        },
      },
      required: ["specialty"],
    },
  },
  {
    name: "getAvailableSlots",
    description:
      'Get real free appointment time slots for a doctor on a date. Accepts "today", "tomorrow", a weekday name (e.g. "Monday"), or YYYY-MM-DD. The server resolves dates in Asia/Kolkata.',
    parameters: {
      type: Type.OBJECT,
      properties: {
        doctorId: {
          type: Type.STRING,
          description: "Doctor ID returned by searchDoctors.",
        },
        date: {
          type: Type.STRING,
          description: '"today", "tomorrow", weekday name, or YYYY-MM-DD.',
        },
      },
      required: ["doctorId", "date"],
    },
  },
  {
    name: "getMyProfile",
    description:
      "Get the logged-in patient's name, phone, and email to prefill and confirm once. Requires sign-in.",
    parameters: {
      type: Type.OBJECT,
      properties: {},
    },
  },
  {
    name: "updateBookingDraft",
    description:
      "Save one or more answers given by the user into the server-side booking draft (symptoms, specialty, doctorId, date, slotId/time, consultationType, reasonForVisit, profileConfirmed). Never guess or default consultationType. Returns updated bookingDraft, missingFields, and nextStep.",
    parameters: {
      type: Type.OBJECT,
      properties: {
        symptoms: { type: Type.STRING, description: "Symptoms described by the user." },
        specialty: { type: Type.STRING, description: "Chosen specialty from getSpecialties." },
        doctorId: { type: Type.STRING, description: "Doctor ID from searchDoctors." },
        date: { type: Type.STRING, description: '"today", "tomorrow", weekday name, or YYYY-MM-DD.' },
        slotId: { type: Type.STRING, description: "Slot ID from getAvailableSlots." },
        time: { type: Type.STRING, description: 'Time from getAvailableSlots (e.g. "09:00 - 09:30" or "09:00").' },
        consultationType: { type: Type.STRING, description: 'ONLY if user explicitly chose "video" or "chat".' },
        reasonForVisit: { type: Type.STRING, description: "Short reason for visit confirmed by the user." },
        profileConfirmed: { type: Type.BOOLEAN, description: "True ONLY after user confirms their profile name, phone, and email." },
      },
    },
  },
  {
    name: "proposeBooking",
    description:
      "Validate the booking draft, re-check the slot is free, compute the fee for the chosen consultationType from the doctor record, and create a 5-minute confirmationId + summary card. Rejects with missingFields if anything required is missing.",
    parameters: {
      type: Type.OBJECT,
      properties: {
        doctorId: { type: Type.STRING },
        date: { type: Type.STRING },
        slotId: { type: Type.STRING },
        time: { type: Type.STRING },
        consultationType: { type: Type.STRING },
        symptoms: { type: Type.STRING },
        reasonForVisit: { type: Type.STRING },
        profileConfirmed: { type: Type.BOOLEAN },
      },
    },
  },
  {
    name: "confirmBooking",
    description:
      "Confirm the proposed booking ONLY after the user explicitly confirms after hearing doctor, date, time, consultation type, and fee. Returns navigate payload to /payment. Never marks payment as paid.",
    parameters: {
      type: Type.OBJECT,
      properties: {
        confirmationId: {
          type: Type.STRING,
          description: "The confirmationId returned by proposeBooking.",
        },
      },
    },
  },
];

export interface ToolExecutionResult {
  response: Record<string, unknown>;
  ui?: AssistantUI;
  nextStep?: BookingStep;
  missingFields?: string[];
  statusHint?: string;
}

const getPeriod = (startTime: string): SlotPeriod => {
  const hour = Number.parseInt(startTime.split(":")[0] || "0", 10);
  if (hour < 12) return "Morning";
  if (hour < 17) return "Afternoon";
  return "Evening";
};

export const computeDraftState = (
  draft: BookingDraft
): { missingFields: string[]; nextStep: BookingStep } => {
  const missingFields: string[] = [];

  if (!draft.symptoms) missingFields.push("symptoms");
  if (!draft.specialty) missingFields.push("specialty");
  if (!draft.doctorId) missingFields.push("doctor");
  if (!draft.date) missingFields.push("date");
  if (!draft.slot) missingFields.push("slot");
  if (!draft.consultationType) missingFields.push("consultationType");
  if (!draft.reasonForVisit) missingFields.push("reasonForVisit");
  if (!draft.profileConfirmed) missingFields.push("profileConfirmation");

  if (missingFields.length > 0) {
    return {
      missingFields,
      nextStep: missingFields[0] as BookingStep,
    };
  }

  if (!draft.confirmationId) {
    return { missingFields: [], nextStep: "confirm" };
  }

  return { missingFields: [], nextStep: "payment" };
};

const getDoctorFeeForType = (
  videoFee: number,
  chatFee: number,
  consultationType: ConsultationType
): number => {
  // Matches existing ConsultationType.tsx / AppointmentService fee calculation.
  return consultationType === "video" ? videoFee : chatFee;
};

const buildDoctorsSpokenSummary = (
  doctors: AssistantDoctorCardData[],
  specialty: string,
  lang: SupportedLang
): string => {
  if (doctors.length === 0) {
    return lang === "ml-IN"
      ? `${specialty} വിഭാഗത്തിൽ ഇപ്പോൾ ഡോക്ടർമാർ ലഭ്യമല്ല. മറ്റൊരു വിഭാഗം നോക്കട്ടെ?`
      : `There are no available ${specialty} doctors right now. Would you like to check another specialty?`;
  }

  if (lang === "ml-IN") {
    const items = doctors.map((d) => {
      const ratingText =
        d.ratingCount > 0 && d.rating > 0
          ? `, റേറ്റിംഗ് ${d.rating.toFixed(1)}`
          : "";
      return `ഡോക്ടർ ${d.name}, ${d.experienceYears} വർഷത്തെ പരിചയം, ഫീസ് ${d.fee} രൂപ${ratingText}`;
    });
    return `നമുക്ക് ${doctors.length} ${specialty} ഡോക്ടർമാരുണ്ട്. ${items.join(". ")}. ആരെയാണ് കാണാൻ ഇഷ്ടം?`;
  }

  const items = doctors.map((d) => {
    const ratingText =
      d.ratingCount > 0 && d.rating > 0
        ? `, rating ${d.rating.toFixed(1)}`
        : "";
    return `${d.name}, ${d.experienceYears} years experience, fee ${d.fee} rupees${ratingText}`;
  });
  return `We have ${doctors.length} ${specialty} doctors available. ${items.join(". ")}. Who would you like to see?`;
};

const buildSlotsSpokenSummary = (
  data: AssistantSlotsCardData,
  lang: SupportedLang,
  now: Date = new Date()
): string => {
  const dayLabel = getDayLabelForSpeech(data.date, lang, now);
  const doctorLabel = data.doctorName || (lang === "ml-IN" ? "ഡോക്ടർക്ക്" : "the doctor");

  if (data.slots.length === 0) {
    if (data.nearestAvailableFriendlyDate) {
      return lang === "ml-IN"
        ? `${dayLabel} ${doctorLabel} ഒഴിവുള്ള സമയങ്ങളില്ല. അടുത്ത ഒഴിവുള്ള ദിവസം ${data.nearestAvailableFriendlyDate} ആണ്. അന്ന് നോക്കട്ടെ?`
        : `No slots are free ${dayLabel} for ${doctorLabel}. The nearest day with slots is ${data.nearestAvailableFriendlyDate}. Should I check that day?`;
    }
    return lang === "ml-IN"
      ? `${dayLabel} ${doctorLabel} ഒഴിവുള്ള സമയങ്ങളില്ല. മറ്റൊരു ദിവസം നോക്കട്ടെ?`
      : `No slots are free ${dayLabel} for ${doctorLabel}. Would you like to try another date?`;
  }

  const timeList = data.slots
    .map((s) => formatTimeForSpeech(s.startTime, lang))
    .join(", ");

  if (lang === "ml-IN") {
    return `${dayLabel} ${doctorLabel} ${data.slots.length} സമയങ്ങൾ ഒഴിവുണ്ട്: ${timeList}. ഏതാണ് വേണ്ടത്?`;
  }
  return `${data.doctorName || "The doctor"} has ${data.slots.length} free ${
    data.slots.length === 1 ? "slot" : "slots"
  } ${dayLabel}: ${timeList}. Which time works for you?`;
};

export class BookingDraftStore {
  private readonly drafts = new Map<string, BookingDraft>();

  private key(userId: string | undefined, sessionId: string): string {
    return `${userId || "guest"}:${sessionId}`;
  }

  get(userId: string | undefined, sessionId: string, now = Date.now()): BookingDraft {
    this.prune(now);
    const k = this.key(userId, sessionId);
    const existing = this.drafts.get(k);
    if (!existing) {
      const fresh: BookingDraft = { updatedAt: now };
      this.drafts.set(k, fresh);
      return fresh;
    }
    existing.updatedAt = now;
    return existing;
  }

  save(userId: string | undefined, sessionId: string, draft: BookingDraft): BookingDraft {
    draft.updatedAt = Date.now();
    this.drafts.set(this.key(userId, sessionId), draft);
    return draft;
  }

  clear(userId: string | undefined, sessionId: string): void {
    this.drafts.delete(this.key(userId, sessionId));
  }

  private prune(now = Date.now()): void {
    for (const [k, d] of this.drafts.entries()) {
      if (now - d.updatedAt > DRAFT_TTL_MS) {
        this.drafts.delete(k);
      }
    }
  }
}

export class ConfirmationStore {
  private readonly store = new Map<string, ConfirmationRecord>();

  create(
    record: Omit<ConfirmationRecord, "confirmationId" | "expiresAt">,
    now = Date.now()
  ): ConfirmationRecord {
    this.pruneExpired(now);
    const confirmationId = `cfm_${crypto.randomBytes(12).toString("hex")}`;
    const fullRecord: ConfirmationRecord = {
      ...record,
      confirmationId,
      expiresAt: now + CONFIRMATION_TTL_MS,
    };
    this.store.set(confirmationId, fullRecord);
    return fullRecord;
  }

  getValidForUser(
    confirmationId: string,
    userId: string,
    now = Date.now()
  ): { ok: true; record: ConfirmationRecord } | { ok: false; error: string } {
    this.pruneExpired(now);
    const record = this.store.get(confirmationId);
    if (!record) {
      return { ok: false, error: "Confirmation not found or expired." };
    }
    if (record.expiresAt <= now) {
      this.store.delete(confirmationId);
      return {
        ok: false,
        error: "Confirmation has expired. Please confirm the slot again.",
      };
    }
    if (record.userId !== userId) {
      return { ok: false, error: "This confirmation belongs to another user." };
    }
    return { ok: true, record };
  }

  delete(confirmationId: string): void {
    this.store.delete(confirmationId);
  }

  private pruneExpired(now = Date.now()): void {
    for (const [id, record] of this.store.entries()) {
      if (record.expiresAt <= now) {
        this.store.delete(id);
      }
    }
  }
}

export class AssistantToolsService {
  constructor(
    private readonly specialtyRepo: ISpecialtyRepository,
    private readonly doctorRepo: IDoctorRepository,
    private readonly userRepo: IUserRepository,
    private readonly scheduleService: IScheduleService,
    private readonly confirmationStore: ConfirmationStore = new ConfirmationStore(),
    private readonly draftStore: BookingDraftStore = new BookingDraftStore(),
    private readonly nowProvider: () => Date = () => new Date()
  ) {}

  private getSessionKey(userContext: AssistantUserContext): {
    userId?: string;
    sessionId: string;
    lang: SupportedLang;
  } {
    return {
      userId: userContext.userId,
      sessionId: userContext.sessionId || "default",
      lang: userContext.lang || "en-IN",
    };
  }

  private wrapWithDraft(
    draft: BookingDraft,
    payload: Record<string, unknown>,
    spokenSummary?: string
  ): {
    response: Record<string, unknown>;
    missingFields: string[];
    nextStep: BookingStep;
  } {
    const { missingFields, nextStep } = computeDraftState(draft);
    return {
      response: {
        ...payload,
        bookingDraft: { ...draft },
        missingFields,
        nextStep,
        ...(spokenSummary ? { spokenSummary } : {}),
      },
      missingFields,
      nextStep,
    };
  }

  async executeTool(
    name: string,
    rawArgs: Record<string, unknown>,
    userContext: AssistantUserContext
  ): Promise<ToolExecutionResult> {
    switch (name) {
      case "getSpecialties":
        return this.getSpecialties(userContext);
      case "searchDoctors":
        return this.searchDoctors(rawArgs, userContext);
      case "getAvailableSlots":
        return this.getAvailableSlots(rawArgs, userContext);
      case "getMyProfile":
        return this.getMyProfile(userContext);
      case "updateBookingDraft":
        return this.updateBookingDraft(rawArgs, userContext);
      case "proposeBooking":
        return this.proposeBooking(rawArgs, userContext);
      case "confirmBooking":
        return this.confirmBooking(rawArgs, userContext);
      default:
        return {
          response: { error: "UNKNOWN_TOOL", message: `Unknown tool: ${name}` },
        };
    }
  }

  async getSpecialties(
    userContext: AssistantUserContext = {}
  ): Promise<ToolExecutionResult> {
    const { userId, sessionId, lang } = this.getSessionKey(userContext);
    const draft = this.draftStore.get(userId, sessionId);
    const active = await this.specialtyRepo.getActiveSpecialties();
    const specialties = active.map((s) => ({
      name: s.name,
      description: s.description || "",
    }));

    const names = specialties.map((s) => s.name).join(", ");
    const spokenSummary =
      lang === "ml-IN"
        ? `ഇപ്പോൾ ലഭ്യമായ വിഭാഗങ്ങൾ: ${names}. ഏതാണ് നോക്കേണ്ടത്?`
        : `Available specialties are: ${names}. Which one would you like?`;

    const wrapped = this.wrapWithDraft(draft, { specialties }, spokenSummary);
    return {
      ...wrapped,
      statusHint:
        lang === "ml-IN" ? "വിഭാഗങ്ങൾ നോക്കുന്നു..." : "Checking specialties...",
    };
  }

  async searchDoctors(
    rawArgs: Record<string, unknown>,
    userContext: AssistantUserContext = {}
  ): Promise<ToolExecutionResult> {
    const { userId, sessionId, lang } = this.getSessionKey(userContext);
    const draft = this.draftStore.get(userId, sessionId);

    const validated = validateSearchDoctorsArgs(rawArgs);
    if (!validated.ok) {
      const wrapped = this.wrapWithDraft(draft, {
        error: "INVALID_ARGS",
        message: validated.error,
      });
      return wrapped;
    }

    const { specialty, maxFee, sortBy } = validated.data;

    // Update specialty and cascade-clear dependent fields if changed.
    if (draft.specialty && draft.specialty.toLowerCase() !== specialty.toLowerCase()) {
      draft.doctorId = undefined;
      draft.doctorName = undefined;
      draft.doctorSpecialty = undefined;
      draft.doctorImage = undefined;
      draft.videoFee = undefined;
      draft.chatFee = undefined;
      draft.date = undefined;
      draft.friendlyDate = undefined;
      draft.weekday = undefined;
      draft.slot = undefined;
      draft.consultationType = undefined;
      draft.fee = undefined;
      draft.confirmationId = undefined;
    }
    draft.specialty = specialty;
    this.draftStore.save(userId, sessionId, draft);

    const { doctors } = await this.doctorRepo.getAllDoctors(0, 20, {
      specialty,
      verificationStatus: VerificationStatus.Approved,
      isActive: true,
    });

    let mapped: AssistantDoctorCardData[] = doctors.map((doc) => {
      const user = doc.userId as unknown as Partial<IUserDocument> | undefined;
      const videoFee = Number(doc.VideoFees || 0);
      const chatFee = Number(doc.ChatFees || 0);
      const minFee =
        videoFee > 0 && chatFee > 0
          ? Math.min(videoFee, chatFee)
          : videoFee || chatFee;

      return {
        id: doc._id.toString(),
        name: user?.name || DOCTOR_PUBLIC_DEFAULTS.NAME,
        specialty: doc.specialty || specialty,
        experienceYears: Number(doc.experienceYears || 0),
        fee: minFee,
        videoFee,
        chatFee,
        rating: Number(doc.ratingAvg || 0),
        ratingCount: Number(doc.ratingCount || 0),
        location: DOCTOR_PUBLIC_DEFAULTS.LOCATION,
        image: user?.profileImage || null,
        isAvailable: Boolean(doc.isActive),
      };
    });

    if (maxFee !== undefined) {
      mapped = mapped.filter((d) => d.fee > 0 && d.fee <= maxFee);
    }

    if (sortBy === "fee") {
      mapped.sort((a, b) => a.fee - b.fee);
    } else if (sortBy === "experience") {
      mapped.sort((a, b) => b.experienceYears - a.experienceYears);
    } else {
      mapped.sort((a, b) => b.rating - a.rating);
    }

    const topDoctors = mapped.slice(0, 6);
    const spokenSummary = buildDoctorsSpokenSummary(topDoctors, specialty, lang);
    const wrapped = this.wrapWithDraft(draft, { doctors: topDoctors }, spokenSummary);

    return {
      ...wrapped,
      ui: topDoctors.length > 0 ? { type: "doctors", data: topDoctors } : undefined,
      statusHint:
        lang === "ml-IN" ? "ഡോക്ടർമാരെ തിരയുന്നു..." : "Finding doctors...",
    };
  }

  private async fetchFreeSlotsForDate(
    doctorId: string,
    dateStr: string,
    now: Date
  ): Promise<AssistantSlotItem[]> {
    const rawSlots = await this.scheduleService.getAvailableSlots(doctorId, dateStr);
    return rawSlots
      .filter((slot) => slot.isAvailable)
      .filter((slot) => !isSlotInPastIST(dateStr, slot.startTime, now))
      .map((slot) => ({
        slotId: slot.slotId || `${slot.startTime}-${slot.endTime}`,
        startTime: slot.startTime,
        endTime: slot.endTime,
        timeRange: `${slot.startTime} - ${slot.endTime}`,
        period: getPeriod(slot.startTime),
        isAvailable: true,
      }));
  }

  async getAvailableSlots(
    rawArgs: Record<string, unknown>,
    userContext: AssistantUserContext = {}
  ): Promise<ToolExecutionResult> {
    const { userId, sessionId, lang } = this.getSessionKey(userContext);
    const draft = this.draftStore.get(userId, sessionId);
    const now = this.nowProvider();

    const validated = validateGetAvailableSlotsArgs(rawArgs);
    if (!validated.ok) {
      return this.wrapWithDraft(draft, {
        error: "INVALID_ARGS",
        message: validated.error,
      });
    }

    const { doctorId, date: rawDate } = validated.data;
    const resolved = resolveISTDateInput(rawDate, now);
    if (!resolved) {
      return this.wrapWithDraft(draft, {
        error: "INVALID_DATE",
        message:
          'Could not understand the date. Use "today", "tomorrow", a weekday name, or YYYY-MM-DD.',
      });
    }

    const doctor = await this.doctorRepo.findById(doctorId);
    if (!doctor || !doctor.isActive) {
      return this.wrapWithDraft(draft, {
        error: "DOCTOR_NOT_FOUND",
        message: "Doctor not found or unavailable.",
      });
    }

    const doctorUser = (await this.userRepo.findById(
      doctor.userId.toString()
    )) as IUserDocument | null;
    const doctorName = doctorUser?.name || DOCTOR_PUBLIC_DEFAULTS.NAME;

    // Update doctor & date in draft, cascading clears for dependent fields.
    if (draft.doctorId && draft.doctorId !== doctorId) {
      draft.slot = undefined;
      draft.consultationType = undefined;
      draft.fee = undefined;
      draft.confirmationId = undefined;
    } else if (draft.date && draft.date !== resolved.date) {
      draft.slot = undefined;
      draft.consultationType = undefined;
      draft.fee = undefined;
      draft.confirmationId = undefined;
    }

    draft.doctorId = doctorId;
    draft.doctorName = doctorName;
    draft.doctorSpecialty = doctor.specialty || draft.specialty || DOCTOR_PUBLIC_DEFAULTS.SPECIALTY;
    draft.specialty = draft.specialty || doctor.specialty || undefined;
    draft.doctorImage = doctorUser?.profileImage || null;
    draft.videoFee = Number(doctor.VideoFees || 0);
    draft.chatFee = Number(doctor.ChatFees || 0);
    draft.experienceYears = Number(doctor.experienceYears || 0);
    draft.ratingAvg = Number(doctor.ratingAvg || 0);
    draft.date = resolved.date;
    draft.friendlyDate = resolved.friendlyDate;
    draft.weekday = resolved.weekday;
    this.draftStore.save(userId, sessionId, draft);

    const freeSlots = await this.fetchFreeSlotsForDate(doctorId, resolved.date, now);

    let nearestAvailableDate: string | undefined;
    let nearestAvailableFriendlyDate: string | undefined;

    if (freeSlots.length === 0) {
      for (let i = 1; i <= NEAREST_DATE_LOOKAHEAD_DAYS; i++) {
        const candidateDate = addDaysToISTDateString(resolved.date, i);
        const candidateSlots = await this.fetchFreeSlotsForDate(
          doctorId,
          candidateDate,
          now
        );
        if (candidateSlots.length > 0) {
          nearestAvailableDate = candidateDate;
          nearestAvailableFriendlyDate =
            formatISTFriendlyDate(candidateDate).friendlyDate;
          break;
        }
      }
    }

    const cardData: AssistantSlotsCardData = {
      doctorId,
      doctorName,
      date: resolved.date,
      friendlyDate: resolved.friendlyDate,
      weekday: resolved.weekday,
      slots: freeSlots,
      ...(nearestAvailableDate
        ? { nearestAvailableDate, nearestAvailableFriendlyDate }
        : {}),
    };

    const spokenSummary = buildSlotsSpokenSummary(cardData, lang, now);
    const wrapped = this.wrapWithDraft(draft, { ...cardData }, spokenSummary);

    return {
      ...wrapped,
      ui: { type: "slots", data: cardData },
      statusHint:
        lang === "ml-IN" ? "സമയങ്ങൾ നോക്കുന്നു..." : "Checking available times...",
    };
  }

  async getMyProfile(
    userContext: AssistantUserContext
  ): Promise<ToolExecutionResult> {
    if (!userContext.userId) {
      return { response: GUEST_AUTH_ERROR };
    }

    const { userId, sessionId, lang } = this.getSessionKey(userContext);
    const draft = this.draftStore.get(userId, sessionId);
    const user = await this.userRepo.findById(userContext.userId);
    if (!user) {
      return this.wrapWithDraft(draft, {
        error: "USER_NOT_FOUND",
        message: "User profile not found.",
      });
    }

    const profile = {
      name: user.name,
      phone: user.phone || "",
      email: user.email,
    };
    draft.profile = profile;
    draft.profileShown = true;
    this.draftStore.save(userId, sessionId, draft);

    const spokenSummary =
      lang === "ml-IN"
        ? `നിങ്ങളുടെ പേര് ${profile.name}, ഫോൺ ${profile.phone || "നൽകിയിട്ടില്ല"}, ഇമെയിൽ ${profile.email} ആണല്ലോ. ഈ വിവരങ്ങൾ തന്നെ എടുത്തോട്ടെ?`
        : `I have your name as ${profile.name}, phone ${profile.phone || "not provided"}, and email ${profile.email}. Should I use these details?`;

    return this.wrapWithDraft(draft, { profile }, spokenSummary);
  }

  async updateBookingDraft(
    rawArgs: Record<string, unknown>,
    userContext: AssistantUserContext
  ): Promise<ToolExecutionResult> {
    const { userId, sessionId } = this.getSessionKey(userContext);
    const draft = this.draftStore.get(userId, sessionId);
    const now = this.nowProvider();

    const validated = validateUpdateBookingDraftArgs(rawArgs);
    if (!validated.ok) {
      return this.wrapWithDraft(draft, {
        error: "INVALID_ARGS",
        message: validated.error,
      });
    }

    const data = validated.data;

    if (data.symptoms) draft.symptoms = data.symptoms;

    if (data.specialty) {
      if (
        draft.specialty &&
        draft.specialty.toLowerCase() !== data.specialty.toLowerCase()
      ) {
        draft.doctorId = undefined;
        draft.doctorName = undefined;
        draft.date = undefined;
        draft.friendlyDate = undefined;
        draft.weekday = undefined;
        draft.slot = undefined;
        draft.consultationType = undefined;
        draft.fee = undefined;
        draft.confirmationId = undefined;
      }
      draft.specialty = data.specialty;
    }

    if (data.doctorId) {
      const doctor = await this.doctorRepo.findById(data.doctorId);
      if (!doctor || !doctor.isActive) {
        return this.wrapWithDraft(draft, {
          error: "DOCTOR_NOT_FOUND",
          message: "Doctor not found or unavailable.",
        });
      }
      const doctorUser = await this.userRepo.findById(doctor.userId.toString());
      if (draft.doctorId && draft.doctorId !== data.doctorId) {
        draft.date = undefined;
        draft.friendlyDate = undefined;
        draft.weekday = undefined;
        draft.slot = undefined;
        draft.consultationType = undefined;
        draft.fee = undefined;
        draft.confirmationId = undefined;
      }
      draft.doctorId = data.doctorId;
      draft.doctorName = doctorUser?.name || DOCTOR_PUBLIC_DEFAULTS.NAME;
      draft.doctorSpecialty =
        doctor.specialty || draft.specialty || DOCTOR_PUBLIC_DEFAULTS.SPECIALTY;
      draft.specialty = draft.specialty || doctor.specialty || undefined;
      draft.doctorImage = doctorUser?.profileImage || null;
      draft.videoFee = Number(doctor.VideoFees || 0);
      draft.chatFee = Number(doctor.ChatFees || 0);
      draft.experienceYears = Number(doctor.experienceYears || 0);
      draft.ratingAvg = Number(doctor.ratingAvg || 0);
    }

    if (data.date) {
      const resolved = resolveISTDateInput(data.date, now);
      if (!resolved) {
        return this.wrapWithDraft(draft, {
          error: "INVALID_DATE",
          message:
            'Could not understand the date. Use "today", "tomorrow", a weekday name, or YYYY-MM-DD.',
        });
      }
      if (draft.date && draft.date !== resolved.date) {
        draft.slot = undefined;
        draft.consultationType = undefined;
        draft.fee = undefined;
        draft.confirmationId = undefined;
      }
      draft.date = resolved.date;
      draft.friendlyDate = resolved.friendlyDate;
      draft.weekday = resolved.weekday;
    }

    if ((data.slotId || data.time) && draft.doctorId && draft.date) {
      const freeSlots = await this.fetchFreeSlotsForDate(
        draft.doctorId,
        draft.date,
        now
      );
      const match = freeSlots.find((s) => {
        if (data.slotId && s.slotId === data.slotId) return true;
        if (
          data.time &&
          (s.timeRange === data.time || s.startTime === data.time)
        ) {
          return true;
        }
        return false;
      });
      if (!match) {
        return this.wrapWithDraft(draft, {
          error: "SLOT_TAKEN",
          message: "That slot is not available. Please choose a listed free slot.",
        });
      }
      draft.slot = {
        id: match.slotId,
        startTime: match.startTime,
        endTime: match.endTime,
        timeRange: match.timeRange,
      };
      draft.confirmationId = undefined;
    }

    if (data.consultationType) {
      draft.consultationType = data.consultationType;
      draft.confirmationId = undefined;
      if (draft.videoFee !== undefined || draft.chatFee !== undefined) {
        draft.fee = getDoctorFeeForType(
          draft.videoFee || 0,
          draft.chatFee || 0,
          data.consultationType
        );
      }
    }

    if (data.reasonForVisit) {
      draft.reasonForVisit = data.reasonForVisit;
      draft.confirmationId = undefined;
    }

    if (data.profileConfirmed !== undefined) {
      if (data.profileConfirmed && !draft.profileShown) {
        return this.wrapWithDraft(draft, {
          error: "PROFILE_NOT_SHOWN",
          message:
            "You MUST call getMyProfile() first, read back the user's name, phone, and email, and ask the user to confirm them BEFORE setting profileConfirmed to true.",
        });
      }
      draft.profileConfirmed = data.profileConfirmed;
      if (!data.profileConfirmed) draft.confirmationId = undefined;
    }

    this.draftStore.save(userId, sessionId, draft);
    return this.wrapWithDraft(draft, { updated: true });
  }

  async proposeBooking(
    rawArgs: Record<string, unknown>,
    userContext: AssistantUserContext
  ): Promise<ToolExecutionResult> {
    if (!userContext.userId) {
      return { response: GUEST_AUTH_ERROR };
    }

    const userId = userContext.userId;
    const { sessionId, lang } = this.getSessionKey(userContext);
    const now = this.nowProvider();

    // Merge any values passed in this call into the draft first (except profileConfirmed, which must be confirmed in a prior turn after getMyProfile).
    if (Object.keys(rawArgs).length > 0) {
      const sanitizedArgs = { ...rawArgs };
      delete sanitizedArgs.profileConfirmed;
      if (Object.keys(sanitizedArgs).length > 0) {
        const merged = await this.updateBookingDraft(sanitizedArgs, userContext);
        if (merged.response.error) {
          return merged;
        }
      }
    }

    const draft = this.draftStore.get(userId, sessionId);
    const { missingFields } = computeDraftState(draft);

    // Strictly reject if any required step before confirm is missing.
    // Also require profileShown === true so Buddy can never skip reading back name/phone/email.
    const requiredMissing = missingFields.filter(
      (f) => f !== "confirm" && f !== "payment"
    );
    if (!draft.profileShown && !requiredMissing.includes("profileConfirmation")) {
      requiredMissing.push("profileConfirmation");
    }
    if (requiredMissing.length > 0) {
      return {
        response: {
          error: "MISSING_FIELDS",
          message: `Cannot propose booking yet. Missing: ${requiredMissing.join(", ")}`,
          bookingDraft: { ...draft },
          missingFields: requiredMissing,
          nextStep: requiredMissing[0] as BookingStep,
        },
        missingFields: requiredMissing,
        nextStep: requiredMissing[0] as BookingStep,
      };
    }

    const doctor = await this.doctorRepo.findById(draft.doctorId!);
    if (
      !doctor ||
      !doctor.isActive ||
      doctor.verificationStatus !== VerificationStatus.Approved
    ) {
      return this.wrapWithDraft(draft, {
        error: "DOCTOR_UNAVAILABLE",
        message: "Doctor is not available.",
      });
    }

    const videoFee = Number(doctor.VideoFees || 0);
    const chatFee = Number(doctor.ChatFees || 0);
    const fee = getDoctorFeeForType(videoFee, chatFee, draft.consultationType!);

    if (fee <= 0) {
      return this.wrapWithDraft(draft, {
        error: "FEE_NOT_SET",
        message: `Doctor does not have a fee configured for ${draft.consultationType} consultation.`,
      });
    }

    // Re-check slot availability using ScheduleService + IST past filter.
    const freeSlots = await this.fetchFreeSlotsForDate(
      draft.doctorId!,
      draft.date!,
      now
    );
    const matchedSlot = freeSlots.find(
      (s) =>
        s.slotId === draft.slot!.id || s.timeRange === draft.slot!.timeRange
    );

    if (!matchedSlot) {
      draft.slot = undefined;
      draft.confirmationId = undefined;
      this.draftStore.save(userId, sessionId, draft);
      return this.wrapWithDraft(draft, {
        error: "SLOT_TAKEN",
        message:
          "That slot is no longer available. Please pick another time slot.",
      });
    }

    const doctorUser = await this.userRepo.findById(doctor.userId.toString());
    const doctorName = doctorUser?.name || DOCTOR_PUBLIC_DEFAULTS.NAME;
    const { friendlyDate, weekday } = formatISTFriendlyDate(draft.date!);

    const record = this.confirmationStore.create(
      {
        userId,
        doctorId: doctor._id.toString(),
        doctorName,
        doctorSpecialty: doctor.specialty || DOCTOR_PUBLIC_DEFAULTS.SPECIALTY,
        doctorImage: doctorUser?.profileImage || null,
        videoFee,
        chatFee,
        experienceYears: Number(doctor.experienceYears || 0),
        ratingAvg: Number(doctor.ratingAvg || 0),
        date: draft.date!,
        friendlyDate,
        weekday,
        slotId: matchedSlot.slotId,
        time: matchedSlot.timeRange,
        consultationType: draft.consultationType!,
        fee,
        symptoms: draft.symptoms!,
        reasonForVisit: draft.reasonForVisit!,
      },
      now.getTime()
    );

    draft.fee = fee;
    draft.confirmationId = record.confirmationId;
    draft.friendlyDate = friendlyDate;
    draft.weekday = weekday;
    this.draftStore.save(userId, sessionId, draft);

    const summary: AssistantSummaryCardData = {
      confirmationId: record.confirmationId,
      expiresAt: new Date(record.expiresAt).toISOString(),
      doctorId: record.doctorId,
      doctorName: record.doctorName,
      doctorSpecialty: record.doctorSpecialty,
      doctorImage: record.doctorImage,
      date: record.date,
      friendlyDate: record.friendlyDate,
      weekday: record.weekday,
      time: record.time,
      slotId: record.slotId,
      consultationType: record.consultationType,
      fee: record.fee,
      symptoms: record.symptoms,
      reasonForVisit: record.reasonForVisit,
    };

    const spokenTime = formatTimeForSpeech(matchedSlot.startTime, lang);
    const spokenSummary =
      lang === "ml-IN"
        ? `അപ്പൊ ഉറപ്പിക്കാം: ഡോക്ടർ ${doctorName}, ${friendlyDate}, ${spokenTime}, ${draft.consultationType} കൺസൾട്ടേഷൻ, ഫീസ് ${fee} രൂപ. ഇത് തന്നെയല്ലേ, സ്ഥിരീകരിക്കട്ടെ?`
        : `So let's double-check: ${doctorName}, ${friendlyDate} at ${spokenTime}, ${draft.consultationType} consultation, fee ${fee} rupees. All good to confirm?`;

    const wrapped = this.wrapWithDraft(draft, { summary }, spokenSummary);
    return {
      ...wrapped,
      ui: { type: "summary", data: summary },
      statusHint:
        lang === "ml-IN"
          ? "ബുക്കിംഗ് വിവരങ്ങൾ തയ്യാറാക്കുന്നു..."
          : "Preparing booking summary...",
    };
  }

  async confirmBooking(
    rawArgs: Record<string, unknown>,
    userContext: AssistantUserContext
  ): Promise<ToolExecutionResult> {
    if (!userContext.userId) {
      return { response: GUEST_AUTH_ERROR };
    }

    const userId = userContext.userId;
    const { sessionId, lang } = this.getSessionKey(userContext);
    const draft = this.draftStore.get(userId, sessionId);
    const now = this.nowProvider();

    const validated = validateConfirmBookingArgs(rawArgs);
    if (!validated.ok) {
      return this.wrapWithDraft(draft, {
        error: "INVALID_ARGS",
        message: validated.error,
      });
    }

    const confirmationId = validated.data.confirmationId || draft.confirmationId;
    if (!confirmationId) {
      const { missingFields, nextStep } = computeDraftState(draft);
      return {
        response: {
          error: "MISSING_FIELDS",
          message: "Please review the booking summary before confirming.",
          bookingDraft: { ...draft },
          missingFields,
          nextStep,
        },
        missingFields,
        nextStep,
      };
    }

    const lookup = this.confirmationStore.getValidForUser(
      confirmationId,
      userId,
      now.getTime()
    );
    if (!lookup.ok) {
      draft.confirmationId = undefined;
      this.draftStore.save(userId, sessionId, draft);
      return this.wrapWithDraft(draft, {
        error: "INVALID_CONFIRMATION",
        message: lookup.error,
      });
    }

    const record = lookup.record;

    // Final slot availability check in IST before navigating to /payment.
    const freeSlots = await this.fetchFreeSlotsForDate(
      record.doctorId,
      record.date,
      now
    );
    const stillFree = freeSlots.some(
      (s) => s.slotId === record.slotId || s.timeRange === record.time
    );

    if (!stillFree) {
      this.confirmationStore.delete(record.confirmationId);
      draft.slot = undefined;
      draft.confirmationId = undefined;
      this.draftStore.save(userId, sessionId, draft);
      return this.wrapWithDraft(draft, {
        error: "SLOT_TAKEN",
        message:
          "Sorry, that slot was just taken. Please pick a different slot.",
      });
    }

    const patient = await this.userRepo.findById(userId);
    this.confirmationStore.delete(record.confirmationId);
    this.draftStore.clear(userId, sessionId);

    const route = "/payment";
    if (!isAllowedNavigateRoute(route)) {
      return {
        response: { error: "INVALID_ROUTE", message: "Route not allowed." },
      };
    }

    const preparedBooking: PreparedBookingPayload = {
      doctorId: record.doctorId,
      appointmentDate: new Date(`${record.date}T12:00:00+05:30`).toISOString(),
      appointmentTime: record.time,
      slotId: record.slotId,
      appointmentType: record.consultationType,
      doctor: {
        _id: record.doctorId,
        id: record.doctorId,
        name: record.doctorName,
        image: record.doctorImage || "/doctor.png",
        speciality: record.doctorSpecialty,
        specialty: record.doctorSpecialty,
        videoFees: record.videoFee,
        chatFees: record.chatFee,
        fees: record.fee,
        experienceYears: record.experienceYears,
        ratingAvg: record.ratingAvg,
      },
      patientDetails: {
        firstName: patient?.name || "",
        phone: patient?.phone || "",
        email: patient?.email || "",
        symptoms: record.symptoms,
        reason: record.reasonForVisit,
      },
    };

    const spokenSummary =
      lang === "ml-IN"
        ? "സൂപ്പർ! പേയ്മെന്റ് പേജ് തുറന്നിട്ടുണ്ട്. വിവരങ്ങളൊക്കെ ഒന്ന് നോക്കിയിട്ട് താഴെ Pay ബട്ടൺ അമർത്തിയാൽ മതി കേട്ടോ."
        : "Awesome! I have opened the payment page. Just check the details and tap Pay whenever you're ready.";

    return {
      response: {
        status: "READY_FOR_PAYMENT",
        route,
        spokenSummary,
        nextStep: "payment",
        missingFields: [],
        bookingDraft: {},
      },
      nextStep: "payment",
      missingFields: [],
      ui: {
        type: "navigate",
        data: {
          route,
          preparedBooking,
        },
      },
    };
  }
}

export { getISTDateString };
