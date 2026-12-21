import React, { useEffect, useMemo, useRef, useState } from "react";
import { useLocation } from "react-router-dom";
import { AnimatePresence, motion } from "framer-motion";
import {
  AlertCircle,
  Check,
  Keyboard,
  Mic,
  Pencil,
  RotateCcw,
  Send,
  Square,
  Volume2,
  X,
} from "lucide-react";
import { Button } from "../ui/button";
import { Input } from "../ui/input";
import { useAssistantSession } from "../../hooks/useAssistantSession";
import { VoiceOrb, type OrbState } from "./VoiceOrb";
import DoctorListCard from "./DoctorListCard";
import SlotsCard from "./SlotsCard";
import BookingSummaryCard from "./BookingSummaryCard";
import EmergencyCard from "./EmergencyCard";
import SignInCard from "./SignInCard";

const HIDDEN_PATH_PREFIXES = ["/admin", "/doctor/call", "/patient/call"];

const ISLAND_SPRING = {
  type: "spring" as const,
  stiffness: 360,
  damping: 30,
  mass: 0.85,
};

const BuddyWidget: React.FC = () => {
  const location = useLocation();
  const [isOpen, setIsOpen] = useState(false);
  const [showTextInput, setShowTextInput] = useState(false);
  const [inputText, setInputText] = useState("");
  const [editingMsgId, setEditingMsgId] = useState<string | null>(null);
  const [editDraft, setEditDraft] = useState("");
  const scrollEndRef = useRef<HTMLDivElement | null>(null);

  const {
    lang,
    setLang,
    voiceGender,
    setVoiceGender,
    status,
    statusHint,
    messages,
    lastError,
    lastReply,
    isGuest,
    speechSupported,
    sendMessage,
    editAndResendLastUserMessage,
    startListening,
    stopAll,
    replayLast,
    clearChat,
  } = useAssistantSession(isOpen);

  // Close with Escape key
  useEffect(() => {
    if (!isOpen) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") setIsOpen(false);
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [isOpen]);

  // Latest active card (doctors / slots / summary / emergency) pops up above the orb
  const activeCardMessage = useMemo(() => {
    for (let i = messages.length - 1; i >= 0; i--) {
      const m = messages[i];
      if (
        m.role === "assistant" &&
        m.ui &&
        m.ui.type !== "navigate" &&
        !m.selectedLabel
      ) {
        return m;
      }
    }
    return null;
  }, [messages]);

  const lastUserMessage = useMemo(() => {
    for (let i = messages.length - 1; i >= 0; i--) {
      if (messages[i].role === "user") return messages[i];
    }
    return null;
  }, [messages]);

  const latestAssistantMessage = useMemo(() => {
    for (let i = messages.length - 1; i >= 0; i--) {
      if (messages[i].role === "assistant") return messages[i];
    }
    return null;
  }, [messages]);

  useEffect(() => {
    scrollEndRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [activeCardMessage, status]);

  const shouldHide = HIDDEN_PATH_PREFIXES.some((prefix) =>
    location.pathname.startsWith(prefix)
  );
  if (shouldHide) return null;

  const isBusy = status === "Thinking";

  const orbState: OrbState =
    status === "Listening"
      ? "listening"
      : status === "Thinking"
        ? "thinking"
        : status === "Speaking"
          ? "speaking"
          : "idle";

  const hasExpandedPopup =
    Boolean(activeCardMessage) || isGuest || Boolean(lastError) || showTextInput;

  const handleOrbTap = () => {
    if (status === "Listening" || status === "Speaking") {
      stopAll();
      return;
    }
    if (!isBusy) {
      startListening();
    }
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = inputText.trim();
    if (!trimmed || isBusy) return;
    setInputText("");
    void sendMessage(trimmed);
  };

  const caption =
    status === "Listening"
      ? lang === "ml-IN"
        ? "കേൾക്കുന്നു…"
        : "Listening…"
      : status === "Thinking"
        ? statusHint ||
          (lang === "ml-IN" ? "ആലോചിക്കുന്നു…" : "Thinking…")
        : status === "Speaking"
          ? lang === "ml-IN"
            ? "സംസാരിക്കുന്നു…"
            : "Speaking…"
          : latestAssistantMessage?.text ||
            (lang === "ml-IN"
              ? "സംസാരിക്കാൻ Buddy-ൽ ടാപ്പ് ചെയ്യൂ"
              : "Tap Buddy to talk");

  return (
    <>
      {/* Bottom-right liquid-glass trigger button with live mini VoiceOrb */}
      <AnimatePresence>
        {!isOpen && (
          <motion.div
            key="buddy-trigger"
            initial={{ opacity: 0, scale: 0.7, y: 20 }}
            animate={{ opacity: 1, scale: 1, y: 0 }}
            exit={{ opacity: 0, scale: 0.65, y: 24 }}
            transition={ISLAND_SPRING}
            className="fixed bottom-[max(1rem,env(safe-area-inset-bottom))] right-4 sm:right-5 z-[90]"
          >
            <motion.button
              type="button"
              onClick={() => setIsOpen(true)}
              whileHover={{ scale: 1.06, y: -2 }}
              whileTap={{ scale: 0.92 }}
              transition={ISLAND_SPRING}
              aria-label="Open TakeCare Buddy"
              className="group h-14 pl-2.5 pr-5 rounded-full bg-white/30 backdrop-blur-2xl backdrop-saturate-150 shadow-[0_14px_40px_-10px_rgba(0,47,51,0.28),inset_0_1px_1px_rgba(255,255,255,0.8)] flex items-center gap-2.5 font-semibold text-sm text-[#002f33] focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-[#00A1B0]/35"
            >
              <motion.span
                layoutId="buddy-voice-orb"
                transition={ISLAND_SPRING}
                className="flex items-center justify-center rounded-full"
              >
                <VoiceOrb state="idle" size={38} />
              </motion.span>
              <span className="tracking-tight pr-0.5">Ask Buddy</span>
            </motion.button>
          </motion.div>
        )}
      </AnimatePresence>

      {/* Soft dimmed backdrop when Buddy is open (non-blocking so clicks don't accidentally close Buddy) */}
      <AnimatePresence>
        {isOpen && (
          <motion.div
            key="buddy-backdrop"
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.25 }}
            aria-hidden="true"
            className="fixed inset-0 z-[92] bg-black/10 pointer-events-none"
          />
        )}
      </AnimatePresence>

      {/* Center-bottom iOS Dynamic Island Voice Orb + morphing card popup */}
      <AnimatePresence>
        {isOpen && (
          <div className="fixed inset-x-0 bottom-[max(1rem,env(safe-area-inset-bottom))] z-[95] flex justify-center px-2.5 sm:px-3 pointer-events-none">
            <motion.section
              role="dialog"
              aria-label="TakeCare Buddy Voice Assistant"
              initial={{ opacity: 0, y: 36, scale: 0.88 }}
              animate={{ opacity: 1, y: 0, scale: 1 }}
              exit={{ opacity: 0, y: 28, scale: 0.9 }}
              transition={ISLAND_SPRING}
              className="w-full max-w-[440px] flex flex-col items-center pointer-events-none"
            >
              {/* Ultra-transparent Liquid Glass Dynamic Island Shell */}
              <motion.div
                layout
                transition={ISLAND_SPRING}
                className="relative pointer-events-auto w-full rounded-[32px] bg-white/10 backdrop-blur-md backdrop-saturate-150 border border-white/45 shadow-[0_24px_64px_-12px_rgba(0,47,51,0.2),inset_0_1.5px_2px_rgba(255,255,255,0.85),inset_0_-1px_2px_rgba(0,161,176,0.12)] overflow-hidden"
              >
                {/* Expanded pop-up area rising smoothly out of the Voice Orb */}
                <AnimatePresence initial={false}>
                  {hasExpandedPopup && (
                    <motion.div
                      key="island-popup"
                      initial={{ opacity: 0, height: 0 }}
                      animate={{ opacity: 1, height: "auto" }}
                      exit={{ opacity: 0, height: 0 }}
                      transition={ISLAND_SPRING}
                      className="overflow-hidden border-b border-white/25 bg-transparent"
                    >
                    <div className="p-3 sm:p-4 max-h-[min(55vh,420px)] overflow-y-auto custom-scrollbar space-y-2.5 sm:space-y-3">
                      {isGuest && <SignInCard />}

                      {lastError && (
                        <div
                          role="alert"
                          className="flex items-start gap-2 rounded-xl bg-red-50 border border-red-200 px-3 py-2 text-xs text-red-700"
                        >
                          <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
                          <span>{lastError}</span>
                        </div>
                      )}

                      {/* Active card pop-up (doctors / slots / summary / emergency) */}
                      {activeCardMessage?.ui && (
                        <motion.div
                          key={activeCardMessage.id}
                          initial={{ opacity: 0, y: 12, scale: 0.96 }}
                          animate={{ opacity: 1, y: 0, scale: 1 }}
                          transition={ISLAND_SPRING}
                        >
                          {activeCardMessage.ui.type === "doctors" && (
                            <DoctorListCard
                              doctors={activeCardMessage.ui.data}
                              disabled={isBusy}
                              onSelect={(doctor) =>
                                void sendMessage(
                                  `I select ${doctor.name} (doctorId: ${doctor.id}). Please show available slots.`,
                                  {
                                    collapseMessageId: activeCardMessage.id,
                                    selectedLabel: `Selected: ${doctor.name}, ${doctor.specialty}`,
                                  }
                                )
                              }
                            />
                          )}

                          {activeCardMessage.ui.type === "slots" && (
                            <SlotsCard
                              data={activeCardMessage.ui.data}
                              disabled={isBusy}
                              onSelectDate={(date, doctorId) =>
                                void sendMessage(
                                  `Check available slots for doctorId ${doctorId} on ${date}.`
                                )
                              }
                              onSelectSlot={(slot, slotData) =>
                                void sendMessage(
                                  `I select slot ${slot.timeRange} (slotId: ${slot.slotId}) on ${slotData.date} for doctorId ${slotData.doctorId}.`,
                                  {
                                    collapseMessageId: activeCardMessage.id,
                                    selectedLabel: `Selected: ${slot.startTime}, ${
                                      slotData.friendlyDate || slotData.date
                                    }`,
                                  }
                                )
                              }
                            />
                          )}

                          {activeCardMessage.ui.type === "summary" && (
                            <BookingSummaryCard
                              summary={activeCardMessage.ui.data}
                              disabled={isBusy}
                              onConfirm={(summary) =>
                                void sendMessage(
                                  `Yes, I confirm this booking (confirmationId: ${summary.confirmationId}).`,
                                  {
                                    collapseMessageId: activeCardMessage.id,
                                    selectedLabel: `Confirmed: ${summary.doctorName}, ${
                                      summary.friendlyDate || summary.date
                                    }`,
                                  }
                                )
                              }
                              onChange={() =>
                                void sendMessage(
                                  "I want to change the booking details."
                                )
                              }
                            />
                          )}

                          {activeCardMessage.ui.type === "emergency" && (
                            <EmergencyCard data={activeCardMessage.ui.data} />
                          )}
                        </motion.div>
                      )}

                      {/* Optional text input bar for typing or correcting speech */}
                      {showTextInput && (
                        <form
                          onSubmit={handleSubmit}
                          className="relative flex items-center rounded-full bg-white/65 backdrop-blur-xl border border-white/80 shadow-[inset_0_1px_2px_rgba(15,23,42,0.06),0_6px_20px_-8px_rgba(0,47,51,0.16)] p-1 pl-4 transition-all focus-within:bg-white/85 focus-within:border-[#00A1B0]/50 focus-within:shadow-[0_0_0_3px_rgba(0,161,176,0.12),0_6px_20px_-8px_rgba(0,47,51,0.18)]"
                        >
                          <Input
                            value={inputText}
                            onChange={(e) => setInputText(e.target.value)}
                            maxLength={500}
                            disabled={isBusy}
                            autoFocus
                            placeholder={
                              lang === "ml-IN"
                                ? "സംസാരിക്കൂ അല്ലെങ്കിൽ ടൈപ്പ് ചെയ്യൂ..."
                                : "Type your symptoms or reply..."
                            }
                            className="flex-1 h-9 px-0 text-[13px] bg-transparent border-0 shadow-none text-slate-900 placeholder:text-slate-400 focus-visible:ring-0 focus-visible:ring-offset-0"
                          />
                          <Button
                            type="submit"
                            size="icon"
                            disabled={isBusy || !inputText.trim()}
                            aria-label="Send message"
                            className={`w-9 h-9 rounded-full shrink-0 transition-all duration-200 active:scale-95 ${
                              inputText.trim() && !isBusy
                                ? "bg-gradient-to-br from-[#00A1B0] to-[#008f9c] hover:from-[#0096a4] hover:to-[#007f8b] text-white shadow-[0_6px_16px_-4px_rgba(0,161,176,0.55)]"
                                : "bg-black/[0.06] text-slate-400 shadow-none hover:bg-black/[0.06]"
                            }`}
                          >
                            <Send className="w-3.5 h-3.5" />
                          </Button>
                        </form>
                      )}

                      <div ref={scrollEndRef} />
                    </div>
                  </motion.div>
                )}
              </AnimatePresence>

              {/* Main Compact Dynamic Island Orb Bar */}
              <div className="px-3 py-2.5 sm:px-3.5 sm:py-3 flex flex-col gap-2 sm:gap-2.5">
                {/* Top mini row: toggles + utility icons */}
                <div className="flex flex-wrap items-center justify-between gap-1.5 sm:gap-2">
                  <div className="flex items-center gap-1.5">
                    <div className="inline-flex rounded-full bg-white/25 backdrop-blur-md p-0.5 shadow-sm">
                      <button
                        type="button"
                        onClick={() => setLang("en-IN")}
                        className={`px-2 py-0.5 rounded-full text-[10px] font-semibold transition-colors ${
                          lang === "en-IN"
                            ? "bg-[#00A1B0] text-white"
                            : "text-gray-700 hover:text-gray-900"
                        }`}
                      >
                        EN
                      </button>
                      <button
                        type="button"
                        onClick={() => setLang("ml-IN")}
                        className={`px-2 py-0.5 rounded-full text-[10px] font-semibold transition-colors ${
                          lang === "ml-IN"
                            ? "bg-[#00A1B0] text-white"
                            : "text-gray-700 hover:text-gray-900"
                        }`}
                      >
                        മലയാളം
                      </button>
                    </div>

                    <div className="inline-flex rounded-full bg-white/25 backdrop-blur-md p-0.5 shadow-sm">
                      <button
                        type="button"
                        onClick={() => setVoiceGender("male")}
                        className={`px-2 py-0.5 rounded-full text-[10px] font-semibold transition-colors ${
                          voiceGender === "male"
                            ? "bg-[#002f33] text-white"
                            : "text-gray-700 hover:text-gray-900"
                        }`}
                      >
                        M
                      </button>
                      <button
                        type="button"
                        onClick={() => setVoiceGender("female")}
                        className={`px-2 py-0.5 rounded-full text-[10px] font-semibold transition-colors ${
                          voiceGender === "female"
                            ? "bg-[#002f33] text-white"
                            : "text-gray-700 hover:text-gray-900"
                        }`}
                      >
                        F
                      </button>
                    </div>
                  </div>

                  <div className="flex items-center gap-1">
                    <button
                      type="button"
                      onClick={() => setShowTextInput((prev) => !prev)}
                      aria-label={
                        showTextInput ? "Hide keyboard input" : "Type message"
                      }
                      className={`p-1.5 rounded-full transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#00A1B0] ${
                        showTextInput
                          ? "bg-[#e0f7fa] text-[#00A1B0]"
                          : "text-gray-500 hover:bg-gray-100"
                      }`}
                    >
                      <Keyboard className="w-3.5 h-3.5" />
                    </button>
                    <button
                      type="button"
                      onClick={stopAll}
                      aria-label="Stop listening or speaking"
                      className="p-1.5 rounded-full text-gray-500 hover:bg-gray-100 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#00A1B0]"
                    >
                      <Square className="w-3.5 h-3.5 fill-current" />
                    </button>
                    <button
                      type="button"
                      onClick={replayLast}
                      disabled={!lastReply || isBusy}
                      aria-label="Replay last reply"
                      className="p-1.5 rounded-full text-gray-500 hover:bg-gray-100 disabled:opacity-40 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#00A1B0]"
                    >
                      <Volume2 className="w-3.5 h-3.5" />
                    </button>
                    <button
                      type="button"
                      onClick={clearChat}
                      aria-label="New chat"
                      className="p-1.5 rounded-full text-gray-500 hover:bg-gray-100 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#00A1B0]"
                    >
                      <RotateCcw className="w-3.5 h-3.5" />
                    </button>
                    <button
                      type="button"
                      onClick={() => setIsOpen(false)}
                      aria-label="Close Buddy"
                      className="p-1.5 rounded-full text-gray-500 hover:bg-gray-100 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#00A1B0]"
                    >
                      <X className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>

                {/* Voice Orb + Live Caption Row */}
                <div className="flex items-center gap-2.5 sm:gap-3.5">
                  <motion.button
                    type="button"
                    layoutId="buddy-voice-orb"
                    onClick={handleOrbTap}
                    disabled={isBusy || !speechSupported}
                    aria-label={
                      status === "Listening"
                        ? "Stop listening"
                        : status === "Speaking"
                          ? "Stop speaking"
                          : "Tap to speak to Buddy"
                    }
                    whileTap={{ scale: 0.92 }}
                    transition={ISLAND_SPRING}
                    className="rounded-full shrink-0 focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-[#00A1B0]/35 disabled:opacity-50"
                  >
                    <VoiceOrb state={orbState} size={62} />
                  </motion.button>

                  <div className="min-w-0 flex-1 space-y-1">
                    {/* Live Buddy caption / reply */}
                    <p
                      aria-live="polite"
                      className={`text-xs sm:text-[13px] leading-snug max-h-28 overflow-y-auto custom-scrollbar pr-1 ${
                        status === "Thinking"
                          ? "takecare-shimmer-text font-semibold"
                          : "text-[#002f33] font-medium"
                      }`}
                    >
                      {caption}
                    </p>

                    {/* Editable last user speech snippet */}
                    {lastUserMessage && (
                      <div className="flex items-center gap-1.5">
                        {editingMsgId === lastUserMessage.id ? (
                          <form
                            onSubmit={(e) => {
                              e.preventDefault();
                              const trimmed = editDraft.trim();
                              if (!trimmed) return;
                              setEditingMsgId(null);
                              setEditDraft("");
                              void editAndResendLastUserMessage(trimmed);
                            }}
                            className="flex items-center gap-1 w-full"
                          >
                            <Input
                              value={editDraft}
                              onChange={(e) => setEditDraft(e.target.value)}
                              maxLength={500}
                              autoFocus
                              className="h-7 text-[11px] bg-white border-[#00A1B0]"
                            />
                            <Button
                              type="submit"
                              size="icon"
                              aria-label="Resend corrected message"
                              className="h-7 w-7 bg-[#00A1B0] hover:bg-[#008f9c] text-white shrink-0"
                            >
                              <Check className="w-3.5 h-3.5" />
                            </Button>
                          </form>
                        ) : (
                          <>
                            <span className="text-[11px] text-gray-500 truncate">
                              You: {lastUserMessage.text}
                            </span>
                            {!isBusy && (
                              <button
                                type="button"
                                onClick={() => {
                                  setEditingMsgId(lastUserMessage.id);
                                  setEditDraft(lastUserMessage.text);
                                }}
                                aria-label="Edit last spoken text"
                                className="text-gray-400 hover:text-[#00A1B0] shrink-0"
                              >
                                <Pencil className="w-3 h-3" />
                              </button>
                            )}
                          </>
                        )}
                      </div>
                    )}
                  </div>

                  {/* Quick Mic indicator button */}
                  <button
                    type="button"
                    onClick={handleOrbTap}
                    disabled={isBusy || !speechSupported}
                    aria-label="Toggle microphone"
                    className={`w-9 h-9 rounded-full flex items-center justify-center shrink-0 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#00A1B0] disabled:opacity-40 ${
                      status === "Listening"
                        ? "bg-red-500 text-white"
                        : "bg-[#e0f7fa] text-[#00A1B0] hover:bg-[#00A1B0] hover:text-white"
                    }`}
                  >
                    <Mic className="w-4 h-4" />
                  </button>
                </div>
              </div>
            </motion.div>
          </motion.section>
          </div>
        )}
      </AnimatePresence>
    </>
  );
};

export default BuddyWidget;
