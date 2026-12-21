import React from "react";
import { AlertTriangle, Phone } from "lucide-react";
import type { AssistantEmergencyData } from "../../types/assistant.types";

interface EmergencyCardProps {
  data: AssistantEmergencyData;
}

const EmergencyCard: React.FC<EmergencyCardProps> = ({ data }) => {
  return (
    <div
      role="alert"
      className="bg-red-500/15 backdrop-blur-xl rounded-2xl border border-red-300/60 p-4 mt-2 space-y-3"
    >
      <div className="flex items-start gap-2.5">
        <AlertTriangle className="w-5 h-5 text-red-600 shrink-0 mt-0.5" />
        <div>
          <h4 className="text-sm font-bold text-red-800">
            Emergency — Call for Help Now
          </h4>
          <p className="text-xs text-red-700 mt-1 leading-relaxed">
            {data.message}
          </p>
        </div>
      </div>

      <div className="flex flex-wrap gap-2">
        {data.numbers.map((item) => (
          <a
            key={item.number}
            href={`tel:${item.number}`}
            className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-red-600 hover:bg-red-700 text-white text-xs font-semibold transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-red-400"
          >
            <Phone className="w-3.5 h-3.5" />
            Call {item.number} ({item.label})
          </a>
        ))}
      </div>
    </div>
  );
};

export default EmergencyCard;
