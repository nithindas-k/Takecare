import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useLocation, useNavigate } from "react-router-dom";
import { isAxiosError } from "axios";
import assistantService from "../services/assistantService";
import type {
  AssistantHistoryItem,
  AssistantMessage,
  AssistantStatus,
  PreparedBookingPayload,
  SupportedLang,
  VoiceGender,
} from "../types/assistant.types";

interface SpeechRecognitionResultItem {
  transcript: string;
}

interface SpeechRecognitionResultLike {
  [index: number]: SpeechRecognitionResultItem;
  isFinal: boolean;
}

interface SpeechRecognitionEventLike {
  results: ArrayLike<SpeechRecognitionResultLike>;
}

interface SpeechRecognitionErrorEventLike {
  error: string;
  message?: string;
}

interface SpeechRecognitionLike {
  lang: string;
  continuous: boolean;
  interimResults: boolean;
  maxAlternatives: number;
  start: () => void;
  stop: () => void;
  abort: () => void;
  onstart: (() => void) | null;
  onresult: ((event: SpeechRecognitionEventLike) => void) | null;
  onerror: ((event: SpeechRecognitionErrorEventLike) => void) | null;
  onend: (() => void) | null;
}

type SpeechRecognitionConstructor = new () => SpeechRecognitionLike;

declare global {
  interface Window {
    SpeechRecognition?: SpeechRecognitionConstructor;
    webkitSpeechRecognition?: SpeechRecognitionConstructor;
  }
}

const MALAYALAM_UNICODE_REGEX = /[\u0D00-\u0D7F]/;
const ALLOWED_ROUTES = [
  "/doctors",
  "/patient-details",
  "/consultation-type",
  "/payment",
];

const isAllowedRoute = (route: string): boolean => {
  if (ALLOWED_ROUTES.includes(route)) return true;
  return /^\/booking\/[a-fA-F0-9]{24}$/.test(route);
};

const createMessageId = () =>
  `msg_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`;

const createSessionId = () =>
  `ses_${Date.now()}_${Math.random().toString(36).slice(2, 10)}`;

export const useAssistantSession = (isOpen: boolean) => {
  const navigate = useNavigate();
  const location = useLocation();

  const [lang, setLang] = useState<SupportedLang>("ml-IN");
  const [voiceGender, setVoiceGender] = useState<VoiceGender>("male");
  const [status, setStatus] = useState<AssistantStatus>("Idle");
  const [messages, setMessages] = useState<AssistantMessage[]>([]);
  const [lastError, setLastError] = useState("");
  const [lastReply, setLastReply] = useState("");
  const [statusHint, setStatusHint] = useState("");
  const sessionIdRef = useRef<string>(createSessionId());

  const recognitionRef = useRef<SpeechRecognitionLike | null>(null);
  const audioRef = useRef<HTMLAudioElement | null>(null);
  const audioUrlRef = useRef<string | null>(null);
  const stoppedManuallyRef = useRef(false);
  const keepSpeechOnNavigateRef = useRef(false);
  const autoListenTimerRef = useRef<number | null>(null);
  const handsFreeActiveRef = useRef(false);
  const startListeningRef = useRef<() => void>(() => {});

  const isGuest = !localStorage.getItem("authToken");

  const SpeechRecognitionAPI = useMemo<SpeechRecognitionConstructor | null>(() => {
    if (typeof window === "undefined") return null;
    return window.SpeechRecognition || window.webkitSpeechRecognition || null;
  }, []);

  const stopAudio = useCallback(() => {
    if (audioRef.current) {
      audioRef.current.pause();
      audioRef.current.currentTime = 0;
      audioRef.current = null;
    }
    if (audioUrlRef.current) {
      URL.revokeObjectURL(audioUrlRef.current);
      audioUrlRef.current = null;
    }
    if (typeof window !== "undefined" && "speechSynthesis" in window) {
      window.speechSynthesis.cancel();
    }
  }, []);

  const clearAutoListenTimer = useCallback(() => {
    if (autoListenTimerRef.current !== null) {
      window.clearTimeout(autoListenTimerRef.current);
      autoListenTimerRef.current = null;
    }
  }, []);

  const scheduleAutoListen = useCallback(() => {
    clearAutoListenTimer();
    if (!handsFreeActiveRef.current || stoppedManuallyRef.current || !isOpen) {
      setStatus("Idle");
      return;
    }
    setStatus("Idle");
    autoListenTimerRef.current = window.setTimeout(() => {
      autoListenTimerRef.current = null;
      if (handsFreeActiveRef.current && !stoppedManuallyRef.current && isOpen) {
        startListeningRef.current();
      }
    }, 350);
  }, [clearAutoListenTimer, isOpen]);

  const stopAll = useCallback(() => {
    stoppedManuallyRef.current = true;
    handsFreeActiveRef.current = false;
    clearAutoListenTimer();
    if (recognitionRef.current) {
      try {
        recognitionRef.current.abort();
      } catch {
        // Ignore already stopped recognition.
      }
      recognitionRef.current = null;
    }
    stopAudio();
    setStatus("Idle");
  }, [clearAutoListenTimer, stopAudio]);

  // Clean up mic and speech when closing panel or navigating away.
  useEffect(() => {
    if (!isOpen) {
      stopAll();
    }
  }, [isOpen, stopAll]);

  useEffect(() => {
    if (keepSpeechOnNavigateRef.current) {
      keepSpeechOnNavigateRef.current = false;
      return;
    }
    stopAll();
  }, [location.pathname, stopAll]);

  useEffect(() => {
    return () => {
      stopAll();
    };
  }, [stopAll]);

  const speakWithBrowserFallback = useCallback(
    (text: string, targetLang: SupportedLang) => {
      if (typeof window === "undefined" || !("speechSynthesis" in window)) {
        setLastError("Speech playback is not supported in this browser.");
        setStatus("Idle");
        return;
      }

      const voices = window.speechSynthesis.getVoices();
      const prefix = targetLang.toLowerCase().split("-")[0];
      const matchingVoices = voices.filter((v) =>
        v.lang.toLowerCase().startsWith(prefix)
      );
      const preferredVoice =
        matchingVoices.find(
          (v) => v.lang.toLowerCase() === targetLang.toLowerCase()
        ) || matchingVoices[0];

      if (targetLang === "ml-IN" && !preferredVoice) {
        setLastError(
          "Gemini TTS free quota reached (429) and no Malayalam voice is installed in this browser."
        );
        setStatus("Idle");
        return;
      }

      const trySpeak = (voiceIndex: number) => {
        const chosen = matchingVoices[voiceIndex];
        const utterance = new SpeechSynthesisUtterance(text);
        utterance.lang = chosen ? chosen.lang : targetLang;
        if (chosen) utterance.voice = chosen;

        utterance.onstart = () => setStatus("Speaking");
        utterance.onend = () => scheduleAutoListen();
        utterance.onerror = (event) => {
          if (event.error === "canceled" || event.error === "interrupted") {
            setStatus("Idle");
            return;
          }
          // Try the next matching browser voice before surfacing the error.
          if (
            event.error === "synthesis-failed" &&
            voiceIndex + 1 < matchingVoices.length
          ) {
            trySpeak(voiceIndex + 1);
            return;
          }
          setLastError(
            `Gemini TTS quota reached (429) and browser voice failed (${event.error}).`
          );
          setStatus("Idle");
        };

        setStatus("Speaking");
        window.setTimeout(() => {
          window.speechSynthesis.resume();
          window.speechSynthesis.speak(utterance);
        }, 60);
      };

      trySpeak(0);
    },
    [scheduleAutoListen]
  );

  const speakReply = useCallback(
    async (text: string) => {
      const targetLang: SupportedLang = MALAYALAM_UNICODE_REGEX.test(text)
        ? "ml-IN"
        : "en-IN";

      stopAudio();
      try {
        const blob = await assistantService.synthesizeSpeech({
          text,
          lang: targetLang,
          gender: voiceGender,
        });

        const url = URL.createObjectURL(blob);
        const audio = new Audio(url);
        audioRef.current = audio;
        audioUrlRef.current = url;

        audio.onplay = () => setStatus("Speaking");
        audio.onended = () => {
          stopAudio();
          scheduleAutoListen();
        };
        audio.onerror = () => {
          stopAudio();
          speakWithBrowserFallback(text, targetLang);
        };

        setStatus("Speaking");
        await audio.play();
      } catch {
        // Fall back to browser speechSynthesis if Gemini TTS fails or hits quota.
        stopAudio();
        speakWithBrowserFallback(text, targetLang);
      }
    },
    [scheduleAutoListen, speakWithBrowserFallback, stopAudio, voiceGender]
  );

  // Listen for Razorpay payment success event to speak a short confirmation.
  useEffect(() => {
    const handlePaid = () => {
      const msg =
        lang === "ml-IN"
          ? "പേയ്മെന്റ് വിജയകരമായി! നിങ്ങളുടെ appointment ബുക്ക് ചെയ്തു."
          : "Payment successful! Your appointment is booked.";
      void speakReply(msg);
    };

    window.addEventListener("takecare:booking-paid", handlePaid);
    return () => {
      window.removeEventListener("takecare:booking-paid", handlePaid);
    };
  }, [lang, speakReply]);

  const confirmPreparedBooking = useCallback(
    (preparedBooking: PreparedBookingPayload, route = "/payment") => {
      if (!isAllowedRoute(route)) return;
      handsFreeActiveRef.current = false;
      clearAutoListenTimer();
      sessionStorage.setItem("bookingData", JSON.stringify(preparedBooking));
      sessionStorage.setItem("buddyPaymentHint", "1");
      sessionStorage.removeItem("tempAppointmentId");
      navigate(route, { state: { fromBuddy: true } });
    },
    [clearAutoListenTimer, navigate]
  );

  const sendMessage = useCallback(
    async (
      text: string,
      options?: {
        collapseMessageId?: string;
        selectedLabel?: string;
        replaceLastUserTurn?: boolean;
        fromVoice?: boolean;
      }
    ) => {
      const trimmed = text.trim();
      if (!trimmed) return;

      stopAll();
      // Keep hands-free loop alive when this message came from voice.
      stoppedManuallyRef.current = false;
      if (options?.fromVoice) {
        handsFreeActiveRef.current = true;
      }
      setLastError("");
      setStatus("Thinking");
      setStatusHint(
        lang === "ml-IN" ? "വിവരങ്ങൾ നോക്കുന്നു..." : "Checking details..."
      );

      let baseMessages = messages;
      if (options?.replaceLastUserTurn) {
        const lastUserIdx = [...baseMessages]
          .map((m) => m.role)
          .lastIndexOf("user");
        if (lastUserIdx !== -1) {
          baseMessages = baseMessages.slice(0, lastUserIdx);
        }
      }

      const historyPayload: AssistantHistoryItem[] = baseMessages
        .slice(-10)
        .map((m) => ({
          role: m.role === "assistant" ? "model" : "user",
          text: m.text,
        }));

      const userMsg: AssistantMessage = {
        id: createMessageId(),
        role: "user",
        text: trimmed,
      };

      const nextBase = baseMessages.map((m) =>
        options?.collapseMessageId &&
          m.id === options.collapseMessageId &&
          options.selectedLabel
          ? { ...m, selectedLabel: options.selectedLabel }
          : m
      );
      setMessages([...nextBase, userMsg]);

      try {
        const result = await assistantService.sendMessage({
          text: trimmed,
          lang,
          history: historyPayload,
          sessionId: sessionIdRef.current,
        });

        setStatusHint("");
        const reply = result.reply?.trim() || "";
        const assistantMsg: AssistantMessage = {
          id: createMessageId(),
          role: "assistant",
          text: reply,
          ui: result.ui,
        };
        setMessages((prev) => [...prev, assistantMsg]);
        setLastReply(reply);

        if (
          result.ui?.type === "navigate" &&
          result.ui.data.preparedBooking &&
          isAllowedRoute(result.ui.data.route)
        ) {
          keepSpeechOnNavigateRef.current = true;
          confirmPreparedBooking(
            result.ui.data.preparedBooking,
            result.ui.data.route
          );
        }

        if (reply) {
          await speakReply(reply);
        } else {
          setStatus("Idle");
        }
      } catch (error: unknown) {
        setStatusHint("");
        let message = "Failed to reach Buddy. Please try again.";
        if (isAxiosError(error)) {
          const data = error.response?.data as { message?: string } | undefined;
          message = data?.message || error.message || message;
        } else if (error instanceof Error) {
          message = error.message;
        }
        setLastError(message);
        setStatus("Error");
      }
    },
    [confirmPreparedBooking, lang, messages, speakReply, stopAll]
  );

  const editAndResendLastUserMessage = useCallback(
    async (newText: string) => {
      await sendMessage(newText, { replaceLastUserTurn: true });
    },
    [sendMessage]
  );

  const startListening = useCallback(() => {
    if (!SpeechRecognitionAPI) {
      setLastError(
        "Speech recognition is not supported in this browser. Try Chrome or Edge, or type below."
      );
      setStatus("Error");
      return;
    }

    stopAll();
    stoppedManuallyRef.current = false;
    handsFreeActiveRef.current = true;
    setLastError("");

    const recognition = new SpeechRecognitionAPI();
    recognition.lang = lang;
    recognition.continuous = false;
    recognition.interimResults = false;
    recognition.maxAlternatives = 1;
    recognitionRef.current = recognition;

    let gotResult = false;
    recognition.onstart = () => setStatus("Listening");
    recognition.onresult = (event) => {
      const transcript = event.results?.[0]?.[0]?.transcript?.trim() || "";
      if (transcript) {
        gotResult = true;
        void sendMessage(transcript, { fromVoice: true });
      }
    };
    recognition.onerror = (event) => {
      if (event.error === "aborted") {
        setStatus((prev) => (prev === "Listening" ? "Idle" : prev));
        return;
      }
      handsFreeActiveRef.current = false;
      clearAutoListenTimer();
      if (event.error === "no-speech") {
        setStatus("Idle");
        return;
      }
      setLastError(`Speech recognition error: ${event.error}`);
      setStatus("Error");
    };
    recognition.onend = () => {
      recognitionRef.current = null;
      if (!gotResult && !stoppedManuallyRef.current) {
        setStatus((prev) => (prev === "Listening" ? "Idle" : prev));
      }
    };

    try {
      recognition.start();
    } catch (error: unknown) {
      setLastError(
        error instanceof Error
          ? error.message
          : "Could not start speech recognition."
      );
      setStatus("Error");
    }
  }, [SpeechRecognitionAPI, clearAutoListenTimer, lang, sendMessage, stopAll]);

  useEffect(() => {
    startListeningRef.current = startListening;
  }, [startListening]);

  const replayLast = useCallback(() => {
    if (!lastReply) return;
    void speakReply(lastReply);
  }, [lastReply, speakReply]);

  const clearChat = useCallback(() => {
    stopAll();
    sessionIdRef.current = createSessionId();
    setMessages([]);
    setLastReply("");
    setLastError("");
    setStatusHint("");
  }, [stopAll]);

  return {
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
    speechSupported: Boolean(SpeechRecognitionAPI),
    sendMessage,
    editAndResendLastUserMessage,
    startListening,
    stopAll,
    replayLast,
    clearChat,
  };
};
