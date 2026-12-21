export type SupportedLang = "ml-IN" | "en-IN";
export type VoiceGender = "male" | "female";
export type ConsultationType = "video" | "chat";
export type SlotPeriod = "Morning" | "Afternoon" | "Evening";

export type BookingStep =
  | "symptoms"
  | "specialty"
  | "doctor"
  | "date"
  | "slot"
  | "consultationType"
  | "reasonForVisit"
  | "profileConfirmation"
  | "confirm"
  | "payment";

export interface AssistantHistoryItem {
  role: "user" | "model";
  text: string;
}

export interface AssistantDoctorCardData {
  id: string;
  name: string;
  specialty: string;
  experienceYears: number;
  fee: number;
  videoFee: number;
  chatFee: number;
  rating: number;
  ratingCount: number;
  location: string;
  image: string | null;
  isAvailable: boolean;
}

export interface AssistantSlotItem {
  slotId: string;
  startTime: string;
  endTime: string;
  timeRange: string;
  period: SlotPeriod;
  isAvailable: boolean;
}

export interface AssistantSlotsCardData {
  doctorId: string;
  doctorName?: string;
  date: string; // YYYY-MM-DD (IST)
  friendlyDate: string; // e.g. "Tue, Dec 22, 2026"
  weekday: string; // e.g. "Tuesday"
  slots: AssistantSlotItem[];
  nearestAvailableDate?: string;
  nearestAvailableFriendlyDate?: string;
}

export interface AssistantSummaryCardData {
  confirmationId: string;
  expiresAt: string;
  doctorId: string;
  doctorName: string;
  doctorSpecialty: string;
  doctorImage: string | null;
  date: string; // YYYY-MM-DD (IST)
  friendlyDate: string; // e.g. "Tue, Dec 22, 2026"
  weekday: string; // e.g. "Tuesday"
  time: string;
  slotId: string;
  consultationType: ConsultationType;
  fee: number;
  symptoms: string;
  reasonForVisit: string;
}

export interface PreparedBookingPayload {
  doctorId: string;
  appointmentDate: string;
  appointmentTime: string;
  slotId: string;
  appointmentType: ConsultationType;
  doctor: {
    _id: string;
    id: string;
    name: string;
    image: string;
    speciality: string;
    specialty: string;
    videoFees: number;
    chatFees: number;
    fees: number;
    experienceYears: number;
    ratingAvg: number;
  };
  patientDetails: {
    firstName: string;
    phone: string;
    email: string;
    symptoms: string;
    reason: string;
  };
}

export interface AssistantNavigateData {
  route: string;
  preparedBooking?: PreparedBookingPayload;
}

export interface AssistantEmergencyData {
  numbers: Array<{ label: string; number: string }>;
  message: string;
}

export type AssistantUI =
  | { type: "doctors"; data: AssistantDoctorCardData[] }
  | { type: "slots"; data: AssistantSlotsCardData }
  | { type: "summary"; data: AssistantSummaryCardData }
  | { type: "navigate"; data: AssistantNavigateData }
  | { type: "emergency"; data: AssistantEmergencyData };

export interface AssistantResponse {
  reply: string;
  speechText?: string;
  ui?: AssistantUI;
  nextStep?: BookingStep;
  missingFields?: string[];
  statusHint?: string;
}

export interface AssistantUserContext {
  userId?: string;
  role?: string;
  sessionId?: string;
  lang?: SupportedLang;
}

export interface BookingDraftSlot {
  id: string;
  startTime: string;
  endTime: string;
  timeRange: string;
}

export interface BookingDraft {
  symptoms?: string;
  specialty?: string;
  doctorId?: string;
  doctorName?: string;
  doctorSpecialty?: string;
  doctorImage?: string | null;
  videoFee?: number;
  chatFee?: number;
  experienceYears?: number;
  ratingAvg?: number;
  date?: string; // YYYY-MM-DD (IST)
  friendlyDate?: string;
  weekday?: string;
  slot?: BookingDraftSlot;
  consultationType?: ConsultationType;
  fee?: number;
  reasonForVisit?: string;
  profile?: { name: string; phone: string; email: string };
  profileShown?: boolean;
  profileConfirmed?: boolean;
  confirmationId?: string;
  updatedAt: number;
}

export interface ConfirmationRecord {
  confirmationId: string;
  userId: string;
  doctorId: string;
  doctorName: string;
  doctorSpecialty: string;
  doctorImage: string | null;
  videoFee: number;
  chatFee: number;
  experienceYears: number;
  ratingAvg: number;
  date: string;
  friendlyDate: string;
  weekday: string;
  slotId: string;
  time: string;
  consultationType: ConsultationType;
  fee: number;
  symptoms: string;
  reasonForVisit: string;
  expiresAt: number;
}
