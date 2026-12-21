import express from "express";
import request from "supertest";
import type { GoogleGenAI } from "@google/genai";
import {
  AssistantToolsService,
  BookingDraftStore,
  ConfirmationStore,
  GUEST_AUTH_ERROR,
} from "../services/assistantTools.service";
import { createAssistantHandlers } from "../controllers/assistant.controller";
import {
  detectEmergency,
  isAllowedNavigateRoute,
} from "../validators/assistant.validator";
import {
  getISTDateString,
  isSlotInPastIST,
  resolveISTDateInput,
} from "../utils/istDate.util";
import { ISpecialtyRepository } from "../repositories/interfaces/ISpecialtyRepository";
import { IDoctorRepository } from "../repositories/interfaces/IDoctor.repository";
import { IUserRepository } from "../repositories/interfaces/IUser.repository";
import { IScheduleService } from "../services/interfaces/IScheduleService";
import { VerificationStatus } from "../dtos/doctor.dtos/doctor.dto";

const DOCTOR_ID = "507f1f77bcf86cd799439011";
const DOCTOR_2_ID = "507f1f77bcf86cd799439022";
const DOCTOR_USER_ID = "507f1f77bcf86cd799439012";
const PATIENT_ID = "507f1f77bcf86cd799439013";
const OTHER_PATIENT_ID = "507f1f77bcf86cd799439014";

// Fixed IST reference: Mon, Dec 21, 2026 at 10:00 AM IST
const FIXED_NOW = new Date("2026-12-21T04:30:00.000Z");

const buildMocks = (nowDate: Date = FIXED_NOW) => {
  const specialtyRepo = {
    getActiveSpecialties: jest.fn().mockResolvedValue([
      { name: "Neurology", description: "Brain & nerve care", isActive: true },
      { name: "Pediatrics", description: "Child care", isActive: true },
    ]),
  } as unknown as jest.Mocked<ISpecialtyRepository>;

  const doctorRepo = {
    findById: jest.fn().mockResolvedValue({
      _id: { toString: () => DOCTOR_ID },
      userId: { toString: () => DOCTOR_USER_ID },
      specialty: "Neurology",
      experienceYears: 6,
      VideoFees: 300,
      ChatFees: 200,
      ratingAvg: 4.0,
      ratingCount: 10,
      isActive: true,
      verificationStatus: VerificationStatus.Approved,
    }),
    getAllDoctors: jest.fn().mockResolvedValue({
      doctors: [
        {
          _id: { toString: () => DOCTOR_ID },
          userId: { name: "Dr. Riyas", profileImage: "/doc1.png" },
          specialty: "Neurology",
          experienceYears: 6,
          VideoFees: 300,
          ChatFees: 200,
          ratingAvg: 4.0,
          ratingCount: 10,
          isActive: true,
        },
        {
          _id: { toString: () => DOCTOR_2_ID },
          userId: { name: "Dr. Almas", profileImage: "/doc2.png" },
          specialty: "Neurology",
          experienceYears: 5,
          VideoFees: 250,
          ChatFees: 150,
          ratingAvg: 0,
          ratingCount: 0,
          isActive: true,
        },
      ],
      total: 2,
    }),
  } as unknown as jest.Mocked<IDoctorRepository>;

  const userRepo = {
    findById: jest.fn().mockImplementation(async (id: string) => {
      if (id === DOCTOR_USER_ID) {
        return {
          _id: { toString: () => DOCTOR_USER_ID },
          name: "Dr. Riyas",
          email: "riyas@takecare.test",
          phone: "9999999999",
          profileImage: "/doc1.png",
        };
      }
      if (id === PATIENT_ID) {
        return {
          _id: { toString: () => PATIENT_ID },
          name: "Nithin",
          email: "nithin@takecare.test",
          phone: "8888888888",
        };
      }
      return null;
    }),
  } as unknown as jest.Mocked<IUserRepository>;

  const scheduleService = {
    getAvailableSlots: jest.fn().mockImplementation(async (_docId, date) => {
      if (date === "2026-12-21") {
        return [
          {
            date: new Date("2026-12-21T00:00:00.000Z"),
            startTime: "09:00", // in past at 10:00 AM IST
            endTime: "09:30",
            isAvailable: true,
            bookedCount: 0,
            maxPatients: 1,
            slotId: "slot_past",
          },
          {
            date: new Date("2026-12-21T00:00:00.000Z"),
            startTime: "17:32", // future at 10:00 AM IST
            endTime: "18:02",
            isAvailable: true,
            bookedCount: 0,
            maxPatients: 1,
            slotId: "slot_future",
          },
        ];
      }
      if (date === "2026-12-22") {
        return [
          {
            date: new Date("2026-12-22T00:00:00.000Z"),
            startTime: "09:00",
            endTime: "09:30",
            isAvailable: true,
            bookedCount: 0,
            maxPatients: 1,
            slotId: "slot_tmrw_1",
          },
          {
            date: new Date("2026-12-22T00:00:00.000Z"),
            startTime: "17:32",
            endTime: "18:02",
            isAvailable: true,
            bookedCount: 0,
            maxPatients: 1,
            slotId: "slot_tmrw_2",
          },
          {
            date: new Date("2026-12-22T00:00:00.000Z"),
            startTime: "18:30",
            endTime: "19:00",
            isAvailable: false,
            bookedCount: 1,
            maxPatients: 1,
            slotId: "slot_taken",
          },
        ];
      }
      return [];
    }),
  } as unknown as jest.Mocked<IScheduleService>;

  const confirmationStore = new ConfirmationStore();
  const draftStore = new BookingDraftStore();
  const service = new AssistantToolsService(
    specialtyRepo,
    doctorRepo,
    userRepo,
    scheduleService,
    confirmationStore,
    draftStore,
    () => nowDate
  );

  return {
    specialtyRepo,
    doctorRepo,
    userRepo,
    scheduleService,
    confirmationStore,
    draftStore,
    service,
  };
};

describe("IST date resolution around midnight", () => {
  it("resolves 00:30 IST (still previous day in UTC) to the IST date", () => {
    // 2026-12-20T19:00:00Z === 2026-12-21 00:30 IST
    const ist0030 = new Date("2026-12-20T19:00:00.000Z");
    expect(getISTDateString(ist0030)).toBe("2026-12-21");
    const today = resolveISTDateInput("today", ist0030);
    const tomorrow = resolveISTDateInput("tomorrow", ist0030);
    expect(today?.date).toBe("2026-12-21");
    expect(today?.weekday).toBe("Monday");
    expect(tomorrow?.date).toBe("2026-12-22");
    expect(tomorrow?.friendlyDate).toBe("Tue, Dec 22, 2026");
  });

  it("resolves 23:30 IST to the IST date and next day for tomorrow", () => {
    // 2026-12-21T18:00:00Z === 2026-12-21 23:30 IST
    const ist2330 = new Date("2026-12-21T18:00:00.000Z");
    expect(getISTDateString(ist2330)).toBe("2026-12-21");
    expect(resolveISTDateInput("tomorrow", ist2330)?.date).toBe("2026-12-22");
    expect(resolveISTDateInput("നാളെ", ist2330)?.date).toBe("2026-12-22");
    expect(resolveISTDateInput("wednesday", ist2330)?.date).toBe("2026-12-23");
  });

  it("filters out slots already in the past for today in IST", () => {
    expect(isSlotInPastIST("2026-12-21", "09:00", FIXED_NOW)).toBe(true);
    expect(isSlotInPastIST("2026-12-21", "17:32", FIXED_NOW)).toBe(false);
    expect(isSlotInPastIST("2026-12-22", "09:00", FIXED_NOW)).toBe(false);
  });
});

describe("Booking draft state machine & spokenSummary", () => {
  it("getSpecialties returns only active DB specialties", async () => {
    const { service } = buildMocks();
    const res = await service.getSpecialties({ lang: "en-IN" });
    expect(res.response.specialties).toEqual([
      { name: "Neurology", description: "Brain & nerve care" },
      { name: "Pediatrics", description: "Child care" },
    ]);
    expect(res.response.nextStep).toBe("symptoms");
  });

  it("searchDoctors spokenSummary lists every doctor and omits rating when 0 reviews", async () => {
    const { service } = buildMocks();
    const res = await service.searchDoctors(
      { specialty: "Neurology" },
      { userId: PATIENT_ID, sessionId: "s1", lang: "ml-IN" }
    );
    const summary = String(res.response.spokenSummary);
    expect(summary).toContain("Dr. Riyas");
    expect(summary).toContain("Dr. Almas");
    expect(summary).toContain("റേറ്റിംഗ് 4.0");
    // Almas has 0 reviews so rating should not be read twice
    expect(summary.match(/റേറ്റിംഗ്/g)?.length).toBe(1);
  });

  it("getAvailableSlots excludes past slots today and lists all free slots in spokenSummary", async () => {
    const { service } = buildMocks();
    const todayRes = await service.getAvailableSlots(
      { doctorId: DOCTOR_ID, date: "today" },
      { userId: PATIENT_ID, sessionId: "s2", lang: "en-IN" }
    );
    const todaySlots = todayRes.response.slots as Array<{ startTime: string }>;
    expect(todaySlots.map((s) => s.startTime)).toEqual(["17:32"]);
    expect(String(todayRes.response.spokenSummary)).toContain("5:32 PM");
    expect(String(todayRes.response.spokenSummary)).not.toContain("9:00 AM");

    const tmrwRes = await service.getAvailableSlots(
      { doctorId: DOCTOR_ID, date: "tomorrow" },
      { userId: PATIENT_ID, sessionId: "s2", lang: "ml-IN" }
    );
    const summaryMl = String(tmrwRes.response.spokenSummary);
    expect(summaryMl).toContain("നാളെ");
    expect(summaryMl).toContain("രാവിലെ 9:00");
    expect(summaryMl).toContain("വൈകിട്ട് 5:32");
  });

  it("rejects guest users for account-required tools", async () => {
    const { service } = buildMocks();
    expect((await service.getMyProfile({})).response).toEqual(GUEST_AUTH_ERROR);
    expect((await service.proposeBooking({}, {})).response).toEqual(
      GUEST_AUTH_ERROR
    );
    expect((await service.confirmBooking({}, {})).response).toEqual(
      GUEST_AUTH_ERROR
    );
  });

  it("proposeBooking strictly rejects when required fields are missing", async () => {
    const { service } = buildMocks();
    const res = await service.proposeBooking(
      { doctorId: DOCTOR_ID, date: "tomorrow" },
      { userId: PATIENT_ID, sessionId: "s3", lang: "en-IN" }
    );
    expect(res.response.error).toBe("MISSING_FIELDS");
    expect(res.response.missingFields).toEqual(
      expect.arrayContaining([
        "symptoms",
        "slot",
        "consultationType",
        "reasonForVisit",
        "profileConfirmation",
      ])
    );
    expect(res.ui).toBeUndefined();
  });

  it("rejects profileConfirmed=true before getMyProfile has been called", async () => {
    const { service } = buildMocks();
    const ctx = { userId: PATIENT_ID, sessionId: "skip_profile", lang: "ml-IN" as const };
    const res = await service.updateBookingDraft({ profileConfirmed: true }, ctx);
    expect(res.response.error).toBe("PROFILE_NOT_SHOWN");
  });

  it("completes full happy-path booking in English and Malayalam with exact fee", async () => {
    for (const lang of ["en-IN", "ml-IN"] as const) {
      const { service } = buildMocks();
      const ctx = { userId: PATIENT_ID, sessionId: `happy_${lang}`, lang };

      await service.updateBookingDraft(
        { symptoms: "headache for 2 days" },
        ctx
      );
      await service.searchDoctors({ specialty: "Neurology" }, ctx);
      await service.getAvailableSlots(
        { doctorId: DOCTOR_ID, date: "tomorrow" },
        ctx
      );
      await service.getMyProfile(ctx);
      await service.updateBookingDraft(
        {
          slotId: "slot_tmrw_1",
          consultationType: "chat",
          reasonForVisit: "Headache consultation",
          profileConfirmed: true,
        },
        ctx
      );

      const proposed = await service.proposeBooking({}, ctx);
      expect(proposed.ui?.type).toBe("summary");
      if (proposed.ui?.type === "summary") {
        expect(proposed.ui.data.fee).toBe(200); // ChatFees from doctor record
        expect(proposed.ui.data.friendlyDate).toBe("Tue, Dec 22, 2026");
        expect(proposed.ui.data.weekday).toBe("Tuesday");
      }

      const confirmationId = (
        proposed.response.summary as { confirmationId: string }
      ).confirmationId;

      // Another user cannot confirm it
      const wrongUser = await service.confirmBooking(
        { confirmationId },
        { userId: OTHER_PATIENT_ID, sessionId: `happy_${lang}`, lang }
      );
      expect(wrongUser.response.error).toBe("INVALID_CONFIRMATION");

      const confirmed = await service.confirmBooking({ confirmationId }, ctx);
      expect(confirmed.ui?.type).toBe("navigate");
      if (confirmed.ui?.type === "navigate") {
        expect(confirmed.ui.data.route).toBe("/payment");
        expect(confirmed.ui.data.preparedBooking?.doctor.fees).toBe(200);
        expect(confirmed.ui.data.preparedBooking?.patientDetails.email).toBe(
          "nithin@takecare.test"
        );
      }

      // Single-use confirmationId cannot be reused
      const reused = await service.confirmBooking({ confirmationId }, ctx);
      expect(reused.response.error).toBe("INVALID_CONFIRMATION");
    }
  });

  it("validates navigate route whitelist strictly", () => {
    expect(isAllowedNavigateRoute("/doctors")).toBe(true);
    expect(isAllowedNavigateRoute(`/booking/${DOCTOR_ID}`)).toBe(true);
    expect(isAllowedNavigateRoute("/patient-details")).toBe(true);
    expect(isAllowedNavigateRoute("/consultation-type")).toBe(true);
    expect(isAllowedNavigateRoute("/payment")).toBe(true);
    expect(isAllowedNavigateRoute("/admin/dashboard")).toBe(false);
    expect(isAllowedNavigateRoute("https://evil.example")).toBe(false);
  });
});

describe("Emergency keyword short-circuit (HTTP)", () => {
  it("short-circuits English and Malayalam emergencies before Gemini", async () => {
    const { service } = buildMocks();
    const generateContent = jest.fn();
    const fakeClient = {
      models: { generateContent },
    } as unknown as GoogleGenAI;

    const app = express();
    app.use(express.json());
    const handlers = createAssistantHandlers({
      toolsService: service,
      getClient: () => fakeClient,
    });
    app.post("/api/assistant", handlers.handleAssistantMessage);

    const enRes = await request(app)
      .post("/api/assistant")
      .send({ text: "I have chest pain", lang: "en-IN" });
    expect(enRes.status).toBe(200);
    expect(enRes.body.ui?.type).toBe("emergency");
    expect(enRes.body.reply).toContain("112");
    expect(generateContent).not.toHaveBeenCalled();

    const mlRes = await request(app)
      .post("/api/assistant")
      .send({ text: "നെഞ്ചുവേദന ഉണ്ട്", lang: "ml-IN" });
    expect(mlRes.status).toBe(200);
    expect(mlRes.body.ui?.type).toBe("emergency");
    expect(mlRes.body.reply).toContain("108");
    expect(generateContent).not.toHaveBeenCalled();

    expect(detectEmergency("sudden severe headache and vision change")).toBe(
      true
    );
  });
});
