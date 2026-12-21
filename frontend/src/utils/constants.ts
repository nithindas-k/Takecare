import axios from "axios";

export const API_BASE_URL: string = import.meta.env.VITE_API_BASE_URL || "http://localhost:5000";
export const AUTH_BASE_URL: string = import.meta.env.VITE_API_BASE_URL || "http://localhost:5000";

export const axiosInstance = axios.create({
  baseURL: API_BASE_URL + "/api",
  withCredentials: true,
});

export const USER_API_ROUTES = {
  LOGIN: "/auth/login",
  REGISTER: "/auth/register",
  VERIFY_OTP: "/auth/verify-otp",
  VERIFY_OTP_PASSWORD: "/auth/forgot-password-verify-otp",
  RESEND_OTP: "/auth/resend-otp",
  FORGOT_PASSWORD: "/auth/forgot-password",
  RESET_PASSWORD: "/auth/reset-password",
  PROFILE: "/users/profile",
  UPDATE_IMAGE: "/users/profile/image",
  CHANGE_PASSWORD: "/auth/change-password",
  TOGGLE_FAVORITE: (doctorId: string) => `/users/favorites/${doctorId}`,
  GET_FAVORITES: "/users/favorites",
} as const;

export const DOCTOR_API_ROUTES = {
  LOGIN: "/auth/login",
  REGISTER: "/auth/register",
  VERIFY_OTP: "/auth/verify-otp",
  VERIFY_OTP_PASSWORD: "/auth/forgot-password-verify-otp",
  RESEND_OTP: "/auth/resend-otp",
  FORGOT_PASSWORD: "/auth/forgot-password",
  RESET_PASSWORD: "/auth/reset-password",
  VERIFICATION: "/doctors/verification",
  SUBMIT_VERIFICATION: "/doctors/submit-verification",
  // Doctor profile should use the doctors router, not users
  PROFILE: "/doctors/profile",
  SCHEDULE: "/doctors/schedule",
  SCHEDULE_BY_ID: (doctorId: string): string => `/doctors/schedule/${doctorId}`,
  BLOCK_DATE: (doctorId?: string): string => doctorId ? `/doctors/schedule/${doctorId}/block-date` : "/doctors/schedule/block-date",
  UNBLOCK_DATE: (doctorId?: string): string => doctorId ? `/doctors/schedule/${doctorId}/block-date` : "/doctors/schedule/block-date",
  AVAILABLE_SLOTS: (doctorId: string): string => `/doctors/schedule/${doctorId}/available-slots`,
  RECURRING_SLOTS: "/doctors/schedule/recurring-slots",
  DELETE_RECURRING_SLOT: (day: string, slotId: string): string => `/doctors/schedule/recurring-slots/${day}/${slotId}`,
  DELETE_RECURRING_SLOT_BY_TIME: (startTime: string, endTime: string): string => `/doctors/schedule/recurring-slots/by-time/${startTime}/${endTime}`,
  RELATED_DOCTORS: (doctorId: string): string => `/doctors/${doctorId}/related`,
  LIST: "/doctors",
  GET_BY_ID: (doctorId: string): string => `/doctors/${doctorId}`,
  DASHBOARD_STATS: "/doctors/stats",
  LANDING_STATS: "/doctors/landing-stats",
  CHANGE_PASSWORD: "/auth/change-password",
} as const;


export const AUTH_ROUTES = {
  USER_GOOGLE_LOGIN: "/auth/google",
  USER_GOOGLE_CALLBACK: "/auth/google/callback",
  DOCTOR_GOOGLE_LOGIN: "/auth/google/doctor",
  DOCTOR_GOOGLE_CALLBACK: "/auth/google/doctor/callback",
  LOGOUT: "/auth/logout",
} as const;


export const ADMIN_API_ROUTES = {
  LOGIN: "/admin/login",
  GET_ALL_USERS: "/admin/users",
  GET_USER_BY_ID: (userId: string): string => `/admin/users/${userId}`,
  UPDATE_USER: (userId: string): string => `/admin/users/${userId}`,
  DELETE_USER: (userId: string): string => `/admin/users/${userId}`,
  BLOCK_USER: (userId: string): string => `/admin/users/${userId}/block`,
  UNBLOCK_USER: (userId: string): string => `/admin/users/${userId}/unblock`,
  GET_ALL_DOCTORS: "/admin/doctors",
  GET_DOCTOR_BY_ID: (doctorId: string): string => `/admin/doctors/${doctorId}`,
  UPDATE_DOCTOR: (doctorId: string): string => `/admin/doctors/${doctorId}`,
  DELETE_DOCTOR: (doctorId: string): string => `/admin/doctors/${doctorId}`,
  APPROVE_DOCTOR: (doctorId: string): string =>
    `/admin/doctors/${doctorId}/approve`,
  REJECT_DOCTOR: (doctorId: string): string =>
    `/admin/doctors/${doctorId}/reject`,
  GET_DOCTOR_REQUESTS: "/admin/doctor-requests",
  GET_ALL_PATIENTS: "/admin/patients",
  GET_PATIENT_BY_ID: (patientId: string): string => `/admin/patients/${patientId}`,
  BLOCK_PATIENT: (patientId: string): string => `/admin/patients/${patientId}/block`,
  UNBLOCK_PATIENT: (patientId: string): string => `/admin/patients/${patientId}/unblock`,
  BAN_DOCTOR: (doctorId: string): string => `/admin/doctors/${doctorId}/ban`,
  UNBAN_DOCTOR: (doctorId: string): string => `/admin/doctors/${doctorId}/unban`,
  DASHBOARD_STATS: "/admin/stats",
  REPORT: "/admin/report",
} as const;


export const HTTP_STATUS = {
  OK: 200,
  CREATED: 201,
  NO_CONTENT: 204,
  BAD_REQUEST: 400,
  UNAUTHORIZED: 401,
  FORBIDDEN: 403,
  NOT_FOUND: 404,
  CONFLICT: 409,
  INTERNAL_SERVER_ERROR: 500,
  BAD_GATEWAY: 502,
  SERVICE_UNAVAILABLE: 503,
} as const;

export const USER_ROLES = {
  PATIENT: "patient",
  DOCTOR: "doctor",
  ADMIN: "admin",
} as const;

export const APPOINTMENT_API_ROUTES = {
  CREATE: "/appointments",
  MY_APPOINTMENTS: "/appointments/my-appointments",
  GET_BY_ID: (id: string): string => `/appointments/${id}`,
  CANCEL: (id: string): string => `/appointments/${id}/cancel`,
  DOCTOR_REQUESTS: "/appointments/doctor/requests",
  DOCTOR_LIST: "/appointments/doctor/list",
  APPROVE: (id: string): string => `/appointments/${id}/approve`,
  REJECT: (id: string): string => `/appointments/${id}/reject`,
  COMPLETE: (id: string): string => `/appointments/${id}/complete`,
  RESCHEDULE: (id: string): string => `/appointments/${id}/reschedule`,
  ACCEPT_RESCHEDULE: (id: string): string => `/appointments/${id}/reschedule/accept`,
  REJECT_RESCHEDULE: (id: string): string => `/appointments/${id}/reschedule/reject`,
  ADMIN_ALL: "/appointments/admin/all",
  START_CONSULTATION: (id: string): string => `/appointments/${id}/start-consultation`,
  UPDATE_SESSION_STATUS: (id: string): string => `/appointments/${id}/session-status`,
  ENABLE_CHAT: (id: string): string => `/appointments/${id}/enable-chat`,
  DISABLE_CHAT: (id: string): string => `/appointments/${id}/disable-chat`,
  UPDATE_NOTES: (id: string): string => `/appointments/${id}/notes`,
} as const;

export const PAYMENT_API_ROUTES = {
  RAZORPAY_ORDER: "/payments/razorpay/order",
  RAZORPAY_VERIFY: "/payments/razorpay/verify",
  UNLOCK_SLOT: "/payments/unlock-slot",
} as const;

export const WALLET_API_ROUTES = {
  MY_WALLET: "/wallet/my-wallet",
  ADMIN_EARNINGS: "/wallet/admin/earnings-overview",
  ADMIN_TRANSACTIONS: "/wallet/admin/transactions",
} as const;

export const CHAT_API_ROUTES = {
  GET_CONVERSATIONS: "/chat/conversations",
  GET_CONVERSATION: (id: string): string => `/chat/conversation/${id}`,
  GET_MESSAGES: (id: string): string => `/chat/${id}`,
  SEND_MESSAGE: (id: string): string => `/chat/${id}`,
  UPLOAD_ATTACHMENT: (id: string): string => `/chat/${id}/upload`,
  EDIT_MESSAGE: (messageId: string): string => `/chat/message/${messageId}`,
  DELETE_MESSAGE: (messageId: string): string => `/chat/message/${messageId}`,
  GET_CONVERSATION_BY_DOCTOR: (doctorId: string): string => `/chat/doctor/${doctorId}`,
} as const;

export const PRESCRIPTION_API_ROUTES = {
  CREATE: "/prescriptions",
  GET_BY_APPOINTMENT: (appointmentId: string): string => `/prescriptions/${appointmentId}`,
} as const;

export const REVIEW_API_ROUTES = {
  LIST: "/reviews",
  ADD: "/reviews",
  UPDATE: (reviewId: string): string => `/reviews/${reviewId}`,
  DELETE: (reviewId: string): string => `/reviews/${reviewId}`,
  GET_DOCTOR_REVIEWS: (doctorId: string): string => `/reviews/doctor/${doctorId}`,
  GET_DOCTOR_STATS: (doctorId: string): string => `/reviews/doctor/${doctorId}/stats`,
  GET_PATIENT_DOCTOR_REVIEW: (doctorId: string): string => `/reviews/patient-doctor/${doctorId}`,
  RESPOND: (reviewId: string): string => `/reviews/respond/${reviewId}`,
  GET_BY_APPOINTMENT: (appointmentId: string): string => `/reviews/appointment/${appointmentId}`,
  ADMIN_DELETE: (reviewId: string): string => `/reviews/admin/${reviewId}`,
} as const;

export const SPECIALTY_API_ROUTES = {
  LIST: "/specialties",
  ACTIVE: "/specialties/active",
  GET_BY_ID: (id: string): string => `/specialties/${id}`,
  CREATE: "/specialties",
  UPDATE: (id: string): string => `/specialties/${id}`,
  DELETE: (id: string): string => `/specialties/${id}`,
  TOGGLE: (id: string): string => `/specialties/${id}/toggle`,
} as const;

export const NOTIFICATION_API_ROUTES = {
  LIST: "/notifications",
  MARK_READ: (id: string): string => `/notifications/${id}/read`,
  MARK_ALL_READ: "/notifications/read-all",
  CLEAR_ALL: "/notifications/clear-all",
  DELETE: (id: string): string => `/notifications/${id}`,
} as const;

export const CONTACT_API_ROUTES = {
  SUBMIT: "/contact/submit",
  STATS: "/contact/stats",
  SUBMISSIONS: "/contact/submissions",
  REPLY: (id: string): string => `/contact/reply/${id}`,
} as const;

export const CALL_API_ROUTES = {
  START: (appointmentId: string): string => `/call/${appointmentId}/start`,
  END: (sessionId: string): string => `/call/session/${sessionId}/end`,
  STATUS: (appointmentId: string): string => `/call/${appointmentId}/status`,
  REJOIN: (appointmentId: string): string => `/call/${appointmentId}/rejoin`,
  ACTIVE: (appointmentId: string): string => `/call/${appointmentId}/active`,
} as const;

export const AI_API_ROUTES = {
  MATCH_DOCTOR: "/ai/match-doctor",
  MATCH_HISTORY: "/ai/match-history",
  MATCH_RESET: "/ai/match-reset",
} as const;

export const ASSISTANT_API_ROUTES = {
  CHAT: "/api/assistant",
  TTS: "/api/assistant/tts",
} as const;


export type UserRole = (typeof USER_ROLES)[keyof typeof USER_ROLES];
export type HttpStatus = (typeof HTTP_STATUS)[keyof typeof HTTP_STATUS];

export const SESSION_STATUS = {
  ACTIVE: 'ACTIVE',
  WAITING_FOR_DOCTOR: 'WAITING_FOR_DOCTOR',
  CONTINUED_BY_DOCTOR: 'CONTINUED_BY_DOCTOR',
  ENDED: 'ENDED',
  TEST_NEEDED: 'TEST_NEEDED',
} as const;

export type SessionStatus = typeof SESSION_STATUS[keyof typeof SESSION_STATUS];

export const isValidSessionStatus = (status: string): status is SessionStatus => {
  return Object.values(SESSION_STATUS).includes(status as SessionStatus);
};

export const isSessionActive = (status: SessionStatus): boolean => {
  return status === SESSION_STATUS.ACTIVE ||
    status === SESSION_STATUS.CONTINUED_BY_DOCTOR ||
    status === SESSION_STATUS.TEST_NEEDED;
};

export const canExtendSession = (status: SessionStatus): boolean => {
  return status === SESSION_STATUS.WAITING_FOR_DOCTOR;
};

export const isSessionLocked = (status: SessionStatus): boolean => {
  return status === SESSION_STATUS.ENDED;
};

export const APPOINTMENT_TYPE = {
  VIDEO: "video",
  CHAT: "chat",
} as const;

export type AppointmentType = typeof APPOINTMENT_TYPE[keyof typeof APPOINTMENT_TYPE];

export const APPOINTMENT_STATUS = {
  PENDING: "pending",
  CONFIRMED: "confirmed",
  REJECTED: "rejected",
  CANCELLED: "cancelled",
  COMPLETED: "completed",
  UPCOMING: "upcoming",
  RESCHEDULE_REQUESTED: "reschedule_requested",
} as const;

export type AppointmentStatus = typeof APPOINTMENT_STATUS[keyof typeof APPOINTMENT_STATUS];

export const CANCELED_BY = {
  PATIENT: "patient",
  DOCTOR: "doctor",
  ADMIN: "admin",
} as const;

export type CanceledBy = typeof CANCELED_BY[keyof typeof CANCELED_BY];

export const PAYMENT_METHOD = {
  CARD: "card",
  UPI: "upi",
  WALLET: "wallet",
  NETBANKING: "netbanking",
} as const;

export type PaymentMethod = typeof PAYMENT_METHOD[keyof typeof PAYMENT_METHOD];

export const DOC_NOTE_CATEGORY = {
  OBSERVATION: "observation",
  DIAGNOSIS: "diagnosis",
  MEDICINE: "medicine",
  LAB_TEST: "lab_test",
} as const;

export type DocNoteCategory = typeof DOC_NOTE_CATEGORY[keyof typeof DOC_NOTE_CATEGORY];

export const PAYMENT_STATUS = {
  PENDING: "pending",
  PAID: "paid",
  REFUNDED: "refunded",
  FAILED: "failed",
} as const;

export type PaymentStatus = typeof PAYMENT_STATUS[keyof typeof PAYMENT_STATUS];
