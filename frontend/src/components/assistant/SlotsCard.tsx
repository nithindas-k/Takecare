import React from "react";
import type {
  AssistantSlotItem,
  AssistantSlotsCardData,
  SlotPeriod,
} from "../../types/assistant.types";

interface SlotsCardProps {
  data: AssistantSlotsCardData;
  disabled?: boolean;
  onSelectSlot: (slot: AssistantSlotItem, data: AssistantSlotsCardData) => void;
  onSelectDate?: (date: string, doctorId: string) => void;
}

const PERIOD_ORDER: SlotPeriod[] = ["Morning", "Afternoon", "Evening"];

const toISTDateString = (date: Date): string => {
  const parts = new Intl.DateTimeFormat("en-CA", {
    timeZone: "Asia/Kolkata",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).formatToParts(date);
  const y = parts.find((p) => p.type === "year")?.value ?? "";
  const m = parts.find((p) => p.type === "month")?.value ?? "";
  const d = parts.find((p) => p.type === "day")?.value ?? "";
  return `${y}-${m}-${d}`;
};

const formatTime12h = (timeStr: string): string => {
  const [hoursStr, minutesStr] = timeStr.trim().split(":");
  let hours = Number.parseInt(hoursStr || "0", 10);
  const minutes = minutesStr || "00";
  const period = hours >= 12 ? "PM" : "AM";
  hours = hours % 12 || 12;
  return `${hours}:${minutes} ${period}`;
};

const getNextDatesIST = (
  count: number
): Array<{ iso: string; label: string }> => {
  const items: Array<{ iso: string; label: string }> = [];
  const base = new Date();
  for (let i = 0; i < count; i++) {
    const d = new Date(base.getTime() + i * 24 * 60 * 60 * 1000);
    const iso = toISTDateString(d);
    const label =
      i === 0
        ? "Today"
        : i === 1
          ? "Tomorrow"
          : new Intl.DateTimeFormat("en-IN", {
            timeZone: "Asia/Kolkata",
            weekday: "short",
            day: "numeric",
          }).format(d);
    items.push({ iso, label });
  }
  return items;
};

const SlotsCard: React.FC<SlotsCardProps> = ({
  data,
  disabled = false,
  onSelectSlot,
  onSelectDate,
}) => {
  const dates = getNextDatesIST(5);
  const grouped = PERIOD_ORDER.map((period) => ({
    period,
    slots: data.slots.filter((s) => s.period === period && s.isAvailable),
  })).filter((g) => g.slots.length > 0);

  return (
    <div className="bg-white/30 backdrop-blur-xl rounded-2xl border border-white/40 shadow-[0_4px_20px_-6px_rgba(0,47,51,0.12)] p-3.5 mt-2 space-y-3">
      <div>
        {data.doctorName && (
          <p className="text-xs font-semibold text-[#002f33]">
            Available slots for {data.doctorName}
          </p>
        )}
        <p className="text-[11px] text-gray-500 mt-0.5">
          {data.friendlyDate || data.date}
        </p>
      </div>

      {onSelectDate && (
        <div className="flex gap-1.5 overflow-x-auto pb-1 no-scrollbar">
          {dates.map((item) => {
            const active = item.iso === data.date;
            return (
              <button
                key={item.iso}
                type="button"
                disabled={disabled}
                onClick={() => onSelectDate(item.iso, data.doctorId)}
                className={`px-2.5 py-1.5 rounded-lg text-xs font-medium whitespace-nowrap border transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#00A1B0] ${active
                  ? "bg-[#00A1B0] text-white border-[#00A1B0]"
                  : "bg-white/40 text-gray-700 border-white/50 hover:border-[#00A1B0]"
                  }`}
              >
                {item.label}
              </button>
            );
          })}
        </div>
      )}

      {grouped.length === 0 ? (
        <div className="space-y-2 py-1">
          <p className="text-xs text-gray-500">
            No free slots on {data.friendlyDate || data.date}.
          </p>
          {data.nearestAvailableDate && onSelectDate && (
            <button
              type="button"
              disabled={disabled}
              onClick={() =>
                onSelectDate(data.nearestAvailableDate!, data.doctorId)
              }
              className="px-3 py-1.5 rounded-lg text-xs font-medium border border-[#00A1B0] text-[#00A1B0] hover:bg-[#e0f7fa]/60 transition-colors"
            >
              Check {data.nearestAvailableFriendlyDate || data.nearestAvailableDate}
            </button>
          )}
        </div>
      ) : (
        <div className="space-y-3">
          {grouped.map((group) => (
            <div key={group.period}>
              <p className="text-[11px] font-semibold uppercase tracking-wider text-gray-500 mb-1.5">
                {group.period}
              </p>
              <div className="flex flex-wrap gap-2">
                {group.slots.map((slot) => (
                  <button
                    key={slot.slotId}
                    type="button"
                    disabled={disabled}
                    onClick={() => onSelectSlot(slot, data)}
                    className="px-3 py-1.5 rounded-md text-xs font-medium border border-white/50 bg-white/40 text-gray-800 hover:border-[#00A1B0] hover:bg-[#e0f7fa]/60 hover:text-[#002f33] transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#00A1B0] disabled:opacity-50"
                  >
                    {formatTime12h(slot.startTime)} - {formatTime12h(slot.endTime)}
                  </button>
                ))}
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
};

export default SlotsCard;
