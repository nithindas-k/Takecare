import React from "react";
import { CheckCircle2, Video, MessageSquare } from "lucide-react";
import { Button } from "../ui/button";
import type { AssistantSummaryCardData } from "../../types/assistant.types";

interface BookingSummaryCardProps {
  summary: AssistantSummaryCardData;
  disabled?: boolean;
  onConfirm: (summary: AssistantSummaryCardData) => void;
  onChange: () => void;
}

const BookingSummaryCard: React.FC<BookingSummaryCardProps> = ({
  summary,
  disabled = false,
  onConfirm,
  onChange,
}) => {
  return (
    <div className="bg-white/30 backdrop-blur-xl rounded-2xl border border-white/40 shadow-[0_4px_20px_-6px_rgba(0,47,51,0.12)] p-4 mt-2 space-y-3">
      <div className="flex items-center justify-between border-b border-gray-100 pb-2.5">
        <div className="flex items-center gap-3 min-w-0">
          <img
            src={summary.doctorImage || "/doctor.png"}
            alt={summary.doctorName}
            className="w-11 h-11 rounded-full object-cover border border-gray-100 shrink-0"
            onError={(e) => {
              (e.currentTarget as HTMLImageElement).src = "/doctor.png";
            }}
          />
          <div className="min-w-0">
            <p className="text-[10px] font-semibold uppercase tracking-wider text-[#00A1B0] truncate">
              {summary.doctorSpecialty}
            </p>
            <h4 className="text-sm font-bold text-[#002f33] truncate">
              {summary.doctorName}
            </h4>
          </div>
        </div>
        <CheckCircle2 className="w-5 h-5 text-[#00A1B0] shrink-0" />
      </div>

      <div className="space-y-1.5 text-xs">
        <div className="flex justify-between">
          <span className="text-gray-500">Date</span>
          <span className="font-medium text-gray-800">
            {summary.friendlyDate || summary.date}
          </span>
        </div>
        <div className="flex justify-between">
          <span className="text-gray-500">Time</span>
          <span className="font-medium text-gray-800">{summary.time}</span>
        </div>
        <div className="flex justify-between items-center">
          <span className="text-gray-500">Consultation</span>
          <span className="inline-flex items-center gap-1 font-medium text-gray-800 capitalize">
            {summary.consultationType === "video" ? (
              <Video className="w-3.5 h-3.5 text-[#00A1B0]" />
            ) : (
              <MessageSquare className="w-3.5 h-3.5 text-[#00A1B0]" />
            )}
            {summary.consultationType}
          </span>
        </div>
        {summary.reasonForVisit && (
          <div className="flex justify-between gap-3">
            <span className="text-gray-500 shrink-0">Reason</span>
            <span className="font-medium text-gray-800 text-right truncate">
              {summary.reasonForVisit}
            </span>
          </div>
        )}
        <div className="flex justify-between border-t border-gray-100 pt-2">
          <span className="font-semibold text-[#002f33]">Total Fee</span>
          <span className="font-bold text-[#00A1B0] text-sm">
            ₹{summary.fee}
          </span>
        </div>
      </div>

      <div className="flex gap-2 pt-1">
        <Button
          type="button"
          size="sm"
          disabled={disabled}
          onClick={() => onConfirm(summary)}
          className="flex-1 bg-[#00A1B0] hover:bg-[#008f9c] text-white"
        >
          Confirm
        </Button>
        <Button
          type="button"
          size="sm"
          variant="outline"
          disabled={disabled}
          onClick={onChange}
          className="flex-1 border-gray-300 text-gray-700 hover:bg-gray-50"
        >
          Change
        </Button>
      </div>
    </div>
  );
};

export default BookingSummaryCard;
