import React from "react";
import { Link, useLocation } from "react-router-dom";
import { LogIn } from "lucide-react";
import { Button } from "../ui/button";

const SignInCard: React.FC = () => {
  const location = useLocation();

  return (
    <div className="bg-white/30 backdrop-blur-xl rounded-2xl border border-white/40 p-3 flex items-center justify-between gap-3">
      <div>
        <p className="text-xs font-semibold text-[#002f33]">
          Sign in to book with Buddy
        </p>
        <p className="text-[11px] text-gray-600">
          Log in to save your details and go straight to payment.
        </p>
      </div>
      <Button
        asChild
        size="sm"
        className="bg-[#00A1B0] hover:bg-[#008f9c] text-white shrink-0 h-8 text-xs"
      >
        <Link to="/patient/login" state={{ from: location.pathname }}>
          <LogIn className="w-3.5 h-3.5 mr-1" />
          Sign In
        </Link>
      </Button>
    </div>
  );
};

export default SignInCard;
