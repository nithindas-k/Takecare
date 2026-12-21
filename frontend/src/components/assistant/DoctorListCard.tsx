import React from "react";
import { Star } from "lucide-react";
import { Button } from "../ui/button";
import type { AssistantDoctorCardData } from "../../types/assistant.types";

interface DoctorListCardProps {
  doctors: AssistantDoctorCardData[];
  disabled?: boolean;
  onSelect: (doctor: AssistantDoctorCardData) => void;
}

const DoctorListCard: React.FC<DoctorListCardProps> = ({
  doctors,
  disabled = false,
  onSelect,
}) => {
  if (doctors.length === 0) return null;

  return (
    <div className="space-y-2.5 mt-2">
      {doctors.map((doctor) => (
        <div
          key={doctor.id}
          className="bg-white/30 backdrop-blur-xl rounded-2xl border border-white/40 shadow-[0_4px_20px_-6px_rgba(0,47,51,0.12)] p-2.5 sm:p-3 flex items-center gap-2.5 sm:gap-3"
        >
          <img
            src={doctor.image || "/doctor.png"}
            alt={doctor.name}
            className="w-12 h-12 sm:w-14 sm:h-14 rounded-full object-cover border-2 border-teal-100 shrink-0"
            onError={(e) => {
              (e.currentTarget as HTMLImageElement).src = "/doctor.png";
            }}
          />
          <div className="min-w-0 flex-1">
            <p className="text-[10px] font-semibold uppercase tracking-wider text-[#00A1B0] truncate">
              {doctor.specialty}
            </p>
            <h4 className="text-sm font-semibold text-[#002f33] truncate">
              {doctor.name}
            </h4>
            <div className="flex flex-wrap items-center gap-x-2.5 gap-y-0.5 text-xs text-gray-500 mt-0.5">
              <span>{doctor.experienceYears} yrs exp</span>
              <span className="font-medium text-gray-700">₹{doctor.fee}</span>
              {doctor.ratingCount > 0 && doctor.rating > 0 && (
                <span className="inline-flex items-center gap-0.5 text-amber-500">
                  <Star className="w-3 h-3 fill-amber-400" />
                  <span className="text-gray-600">{doctor.rating.toFixed(1)}</span>
                </span>
              )}
            </div>
          </div>
          <Button
            type="button"
            size="sm"
            variant="outline"
            disabled={disabled}
            onClick={() => onSelect(doctor)}
            className="border-[#00A1B0] text-[#00A1B0] hover:bg-[#00A1B0] hover:text-white shrink-0 h-8 px-3 text-xs"
          >
            Select
          </Button>
        </div>
      ))}
    </div>
  );
};

export default DoctorListCard;
