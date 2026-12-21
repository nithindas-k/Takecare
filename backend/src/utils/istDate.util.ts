export const IST_TIMEZONE = "Asia/Kolkata";

export interface ISTDateParts {
  year: number;
  month: number; // 1-12
  day: number; // 1-31
  hour: number; // 0-23
  minute: number; // 0-59
  second: number; // 0-59
  weekday: string; // e.g. "Monday"
}

const WEEKDAY_NAMES = [
  "sunday",
  "monday",
  "tuesday",
  "wednesday",
  "thursday",
  "friday",
  "saturday",
] as const;

const WEEKDAY_SHORT: Record<string, number> = {
  sun: 0,
  sunday: 0,
  mon: 1,
  monday: 1,
  tue: 2,
  tues: 2,
  tuesday: 2,
  wed: 3,
  wednesday: 3,
  thu: 4,
  thur: 4,
  thurs: 4,
  thursday: 4,
  fri: 5,
  friday: 5,
  sat: 6,
  saturday: 6,
};

export const getISTDateParts = (date: Date = new Date()): ISTDateParts => {
  const formatter = new Intl.DateTimeFormat("en-US", {
    timeZone: IST_TIMEZONE,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    second: "2-digit",
    weekday: "long",
    hour12: false,
  });

  const parts = formatter.formatToParts(date);
  const get = (type: Intl.DateTimeFormatPartTypes): string =>
    parts.find((p) => p.type === type)?.value || "";

  const rawHour = Number.parseInt(get("hour"), 10);

  return {
    year: Number.parseInt(get("year"), 10),
    month: Number.parseInt(get("month"), 10),
    day: Number.parseInt(get("day"), 10),
    hour: rawHour === 24 ? 0 : rawHour,
    minute: Number.parseInt(get("minute"), 10),
    second: Number.parseInt(get("second"), 10),
    weekday: get("weekday"),
  };
};

export const getISTDateString = (date: Date = new Date()): string => {
  const { year, month, day } = getISTDateParts(date);
  return `${String(year).padStart(4, "0")}-${String(month).padStart(
    2,
    "0"
  )}-${String(day).padStart(2, "0")}`;
};

export const getISTNowLabel = (date: Date = new Date()): string => {
  const formatted = new Intl.DateTimeFormat("en-US", {
    timeZone: IST_TIMEZONE,
    weekday: "long",
    year: "numeric",
    month: "short",
    day: "numeric",
    hour: "numeric",
    minute: "2-digit",
    hour12: true,
  }).format(date);
  return `${formatted} IST`;
};

export const addDaysToISTDateString = (
  dateStr: string,
  daysToAdd: number
): string => {
  const [y, m, d] = dateStr.split("-").map(Number);
  const dt = new Date(Date.UTC(y, (m || 1) - 1, (d || 1) + daysToAdd));
  return `${String(dt.getUTCFullYear()).padStart(4, "0")}-${String(
    dt.getUTCMonth() + 1
  ).padStart(2, "0")}-${String(dt.getUTCDate()).padStart(2, "0")}`;
};

export const formatISTFriendlyDate = (
  dateStr: string
): { friendlyDate: string; weekday: string } => {
  const dt = new Date(`${dateStr}T12:00:00+05:30`);
  const friendlyDate = new Intl.DateTimeFormat("en-US", {
    timeZone: IST_TIMEZONE,
    weekday: "short",
    month: "short",
    day: "numeric",
    year: "numeric",
  }).format(dt);
  const weekday = new Intl.DateTimeFormat("en-US", {
    timeZone: IST_TIMEZONE,
    weekday: "long",
  }).format(dt);
  return { friendlyDate, weekday };
};

export const resolveISTDateInput = (
  rawInput: string,
  now: Date = new Date()
): { date: string; friendlyDate: string; weekday: string } | null => {
  const normalized = rawInput.trim().toLowerCase();
  if (!normalized) return null;

  const todayStr = getISTDateString(now);
  let resolved: string | null = null;

  if (normalized === "today" || normalized === "ഇന്ന്") {
    resolved = todayStr;
  } else if (normalized === "tomorrow" || normalized === "നാളെ") {
    resolved = addDaysToISTDateString(todayStr, 1);
  } else if (
    normalized === "day after tomorrow" ||
    normalized === "മറ്റന്നാൾ"
  ) {
    resolved = addDaysToISTDateString(todayStr, 2);
  } else if (normalized in WEEKDAY_SHORT) {
    const targetDayIdx = WEEKDAY_SHORT[normalized];
    const todayWeekday = getISTDateParts(now).weekday.toLowerCase();
    const currentDayIdx = WEEKDAY_NAMES.indexOf(
      todayWeekday as (typeof WEEKDAY_NAMES)[number]
    );
    const diff = (targetDayIdx - currentDayIdx + 7) % 7;
    resolved = addDaysToISTDateString(todayStr, diff);
  } else if (/^\d{4}-\d{2}-\d{2}$/.test(normalized)) {
    const parsed = new Date(`${normalized}T12:00:00+05:30`);
    if (!Number.isNaN(parsed.getTime())) {
      resolved = normalized;
    }
  }

  if (!resolved) return null;
  const { friendlyDate, weekday } = formatISTFriendlyDate(resolved);
  return { date: resolved, friendlyDate, weekday };
};

export const isSlotInPastIST = (
  dateStr: string,
  startTime: string,
  now: Date = new Date()
): boolean => {
  const todayStr = getISTDateString(now);
  if (dateStr < todayStr) return true;
  if (dateStr > todayStr) return false;

  const [slotHourStr, slotMinStr] = startTime.trim().split(":");
  const slotHour = Number.parseInt(slotHourStr || "0", 10);
  const slotMin = Number.parseInt(slotMinStr || "0", 10);
  const { hour: nowHour, minute: nowMin } = getISTDateParts(now);

  return slotHour < nowHour || (slotHour === nowHour && slotMin <= nowMin);
};

export const formatTimeForSpeech = (
  timeStr: string,
  lang: "ml-IN" | "en-IN"
): string => {
  const [hoursStr, minutesStr] = timeStr.trim().split(":");
  const h24 = Number.parseInt(hoursStr || "0", 10);
  const m = (minutesStr || "00").padStart(2, "0");
  const h12 = h24 % 12 || 12;

  if (lang === "ml-IN") {
    let period = "രാവിലെ";
    if (h24 >= 12 && h24 < 16) period = "ഉച്ചയ്ക്ക്";
    else if (h24 >= 16 && h24 < 19) period = "വൈകിട്ട്";
    else if (h24 >= 19 || h24 < 4) period = "രാത്രി";
    return `${period} ${h12}:${m}`;
  }

  const ampm = h24 >= 12 ? "PM" : "AM";
  return `${h12}:${m} ${ampm}`;
};

export const getDayLabelForSpeech = (
  dateStr: string,
  lang: "ml-IN" | "en-IN",
  now: Date = new Date()
): string => {
  const todayStr = getISTDateString(now);
  const tomorrowStr = addDaysToISTDateString(todayStr, 1);
  if (dateStr === todayStr) return lang === "ml-IN" ? "ഇന്ന്" : "today";
  if (dateStr === tomorrowStr) return lang === "ml-IN" ? "നാളെ" : "tomorrow";
  return formatISTFriendlyDate(dateStr).friendlyDate;
};
