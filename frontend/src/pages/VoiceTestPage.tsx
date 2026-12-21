import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { isAxiosError } from "axios";
import {
  AlertCircle,
  AlertTriangle,
  Bot,
  Loader2,
  Mic,
  RotateCcw,
  Send,
  Square,
  Volume2,
} from "lucide-react";
import LandingNavbar from "../components/common/LandingNavbar";
import { Alert, AlertDescription, AlertTitle } from "../components/ui/alert";
import { Badge } from "../components/ui/badge";
import { Button } from "../components/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "../components/ui/card";
import { Input } from "../components/ui/input";
import axiosInstance from "../api/axiosInstance";
import { ASSISTANT_API_ROUTES } from "../utils/constants";

type SupportedLang = "en-IN" | "ml-IN";
type VoiceGender = "male" | "female";
type AssistantStatus = "Idle" | "Listening" | "Thinking" | "Speaking" | "Error";

interface ChatTurn {
  role: "user" | "model";
  text: string;
}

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

const NEURAL_VOICE_LABELS: Record<SupportedLang, Record<VoiceGender, string>> = {
  "ml-IN": {
    male: "Gemini 3.8 TTS • Puck",
    female: "Gemini 3.8 TTS • Kore",
  },
  "en-IN": {
    male: "Gemini 3.8 TTS • Puck",
    female: "Gemini 3.8 TTS • Kore",
  },
};

const STATUS_STYLES: Record<AssistantStatus, string> = {
  Idle: "bg-slate-100 text-slate-700 border-slate-200",
  Listening: "bg-[#00A1B0]/10 text-[#008f9c] border-[#00A1B0]/30",
  Thinking: "bg-amber-50 text-amber-700 border-amber-200",
  Speaking: "bg-emerald-50 text-emerald-700 border-emerald-200",
  Error: "bg-red-50 text-red-700 border-red-200",
};

const VoiceTestPage: React.FC = () => {
  const [lang, setLang] = useState<SupportedLang>("ml-IN");
  const [voiceGender, setVoiceGender] = useState<VoiceGender>("male");
  const [status, setStatus] = useState<AssistantStatus>("Idle");
  const [recognizedText, setRecognizedText] = useState("");
  const [assistantReply, setAssistantReply] = useState("");
  const [history, setHistory] = useState<ChatTurn[]>([]);
  const [manualInput, setManualInput] = useState("");
  const [lastError, setLastError] = useState("");

  const recognitionRef = useRef<SpeechRecognitionLike | null>(null);
  const audioRef = useRef<HTMLAudioElement | null>(null);
  const audioUrlRef = useRef<string | null>(null);
  const stoppedManuallyRef = useRef(false);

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
  }, []);

  useEffect(() => {
    return () => {
      recognitionRef.current?.abort();
      stopAudio();
    };
  }, [stopAudio]);

  const stopAll = useCallback(() => {
    stoppedManuallyRef.current = true;
    if (recognitionRef.current) {
      try {
        recognitionRef.current.abort();
      } catch {
        // Ignore if recognition already stopped.
      }
      recognitionRef.current = null;
    }
    stopAudio();
    setStatus("Idle");
  }, [stopAudio]);

  const speakReply = useCallback(
    async (text: string) => {
      const targetLang: SupportedLang = MALAYALAM_UNICODE_REGEX.test(text)
        ? "ml-IN"
        : "en-IN";

      stopAudio();
      try {
        const response = await axiosInstance.post<Blob>(
          ASSISTANT_API_ROUTES.TTS,
          { text, lang: targetLang, gender: voiceGender },
          { responseType: "blob" }
        );

        const audioUrl = URL.createObjectURL(response.data);
        const audio = new Audio(audioUrl);
        audioRef.current = audio;
        audioUrlRef.current = audioUrl;

        audio.onplay = () => setStatus("Speaking");
        audio.onended = () => {
          stopAudio();
          setStatus("Idle");
        };
        audio.onerror = () => {
          stopAudio();
          setLastError("Could not play voice audio.");
          setStatus("Error");
        };

        setStatus("Speaking");
        await audio.play();
      } catch (error: unknown) {
        stopAudio();
        let message = "Voice playback failed.";
        if (isAxiosError(error)) {
          const data = error.response?.data;
          if (data instanceof Blob) {
            try {
              const parsed = JSON.parse(await data.text()) as {
                message?: string;
              };
              if (parsed.message) message = parsed.message;
            } catch {
              message = error.message || message;
            }
          } else if (
            data &&
            typeof data === "object" &&
            "message" in data &&
            typeof (data as { message?: unknown }).message === "string"
          ) {
            message = (data as { message: string }).message;
          } else {
            message = error.message || message;
          }
        } else if (error instanceof Error) {
          message = error.message;
        }
        setLastError(message);
        setStatus("Error");
      }
    },
    [stopAudio, voiceGender]
  );

  const sendToAssistant = useCallback(
    async (text: string) => {
      const trimmed = text.trim();
      if (!trimmed) return;

      setRecognizedText(trimmed);
      setAssistantReply("");
      setLastError("");
      setStatus("Thinking");

      try {
        const response = await axiosInstance.post<{ reply: string }>(
          ASSISTANT_API_ROUTES.CHAT,
          { text: trimmed, lang, history }
        );
        const reply = response.data?.reply?.trim() || "";
        if (!reply) {
          throw new Error("Empty reply received from server.");
        }
        setAssistantReply(reply);
        setHistory((prev) =>
          [
            ...prev,
            { role: "user" as const, text: trimmed },
            { role: "model" as const, text: reply },
          ].slice(-12)
        );
        await speakReply(reply);
      } catch (error: unknown) {
        let message = "Failed to reach the assistant.";
        if (isAxiosError(error)) {
          message =
            (error.response?.data as { message?: string } | undefined)
              ?.message ||
            error.message ||
            message;
        } else if (error instanceof Error) {
          message = error.message;
        }
        setLastError(message);
        setStatus("Error");
      }
    },
    [history, lang, speakReply]
  );

  const startListening = () => {
    if (!SpeechRecognitionAPI) {
      setLastError(
        "Speech recognition is not supported in this browser. Please try Chrome or Edge, or use the text input below."
      );
      setStatus("Error");
      return;
    }

    stopAll();
    stoppedManuallyRef.current = false;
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
        void sendToAssistant(transcript);
      }
    };

    recognition.onerror = (event) => {
      if (stoppedManuallyRef.current && event.error === "aborted") {
        setStatus("Idle");
        return;
      }
      setLastError(
        `Speech recognition error: ${event.error}${
          event.message ? ` (${event.message})` : ""
        }`
      );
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
  };

  const handleManualSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = manualInput.trim();
    if (!trimmed) return;
    stopAll();
    setManualInput("");
    void sendToAssistant(trimmed);
  };

  const handleClearChat = () => {
    stopAll();
    setHistory([]);
    setRecognizedText("");
    setAssistantReply("");
    setLastError("");
  };

  const isBusy = status === "Thinking";
  const activeNeuralVoice = NEURAL_VOICE_LABELS[lang][voiceGender];

  return (
    <div className="min-h-screen bg-gradient-to-b from-slate-50 via-white to-[#00A1B0]/5 text-[#0f172a]">
      <LandingNavbar />

      <main className="max-w-3xl mx-auto px-4 md:px-6 pt-28 pb-16 space-y-6">
        <div className="text-center space-y-2">
          <Badge
            variant="outline"
            className="border-[#00A1B0]/30 bg-[#00A1B0]/10 text-[#008f9c]"
          >
            Standalone Voice Test
          </Badge>
          <h1 className="text-3xl md:text-4xl font-bold tracking-tight text-[#0f172a]">
            Take<span className="text-[#00A1B0]">Care</span> Voice Buddy
          </h1>
          <p className="text-sm md:text-base text-slate-600 max-w-xl mx-auto">
            Friendly English & Malayalam voice chat with Indian neural Male and
            Female voices.
          </p>
        </div>

        {!SpeechRecognitionAPI && (
          <Alert variant="destructive" className="bg-red-50/70">
            <AlertCircle className="h-4 w-4" />
            <AlertTitle>Microphone listening unavailable</AlertTitle>
            <AlertDescription>
              This browser does not support the Web Speech API
              (SpeechRecognition / webkitSpeechRecognition). Try Google Chrome
              or Microsoft Edge, or use the text input box below.
            </AlertDescription>
          </Alert>
        )}

        {lastError && (
          <Alert variant="destructive" className="bg-red-50/70">
            <AlertTriangle className="h-4 w-4" />
            <AlertTitle>Error</AlertTitle>
            <AlertDescription>{lastError}</AlertDescription>
          </Alert>
        )}

        <Card className="border-slate-200 shadow-sm bg-white">
          <CardHeader className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4 pb-4">
            <div>
              <CardTitle className="text-lg">Voice Controls</CardTitle>
              <CardDescription>
                Pick language & Male/Female voice, tap the mic, or type below.
              </CardDescription>
            </div>
            <div className="flex items-center gap-2">
              <span className="text-xs font-medium text-slate-500">Status</span>
              <Badge
                variant="outline"
                className={`px-3 py-1 text-xs font-semibold ${STATUS_STYLES[status]}`}
              >
                {status === "Listening" && (
                  <Mic className="w-3 h-3 mr-1 animate-pulse" />
                )}
                {status === "Thinking" && (
                  <Loader2 className="w-3 h-3 mr-1 animate-spin" />
                )}
                {status === "Speaking" && (
                  <Volume2 className="w-3 h-3 mr-1 animate-pulse" />
                )}
                {status === "Error" && (
                  <AlertCircle className="w-3 h-3 mr-1" />
                )}
                {status}
              </Badge>
            </div>
          </CardHeader>

          <CardContent className="space-y-6">
            {/* Language + Male/Female Toggles */}
            <div className="flex flex-col sm:flex-row items-center justify-center gap-3">
              <div className="inline-flex rounded-xl bg-slate-100 p-1 border border-slate-200">
                <button
                  type="button"
                  onClick={() => setLang("en-IN")}
                  className={`px-4 py-2 rounded-lg text-sm font-medium transition-all ${
                    lang === "en-IN"
                      ? "bg-[#00A1B0] text-white shadow-sm"
                      : "text-slate-600 hover:text-slate-900"
                  }`}
                >
                  English (en-IN)
                </button>
                <button
                  type="button"
                  onClick={() => setLang("ml-IN")}
                  className={`px-4 py-2 rounded-lg text-sm font-medium transition-all ${
                    lang === "ml-IN"
                      ? "bg-[#00A1B0] text-white shadow-sm"
                      : "text-slate-600 hover:text-slate-900"
                  }`}
                >
                  Malayalam (ml-IN)
                </button>
              </div>

              <div className="inline-flex rounded-xl bg-slate-100 p-1 border border-slate-200">
                <button
                  type="button"
                  onClick={() => setVoiceGender("male")}
                  className={`px-4 py-2 rounded-lg text-sm font-medium transition-all ${
                    voiceGender === "male"
                      ? "bg-[#0f172a] text-white shadow-sm"
                      : "text-slate-600 hover:text-slate-900"
                  }`}
                >
                  Male
                </button>
                <button
                  type="button"
                  onClick={() => setVoiceGender("female")}
                  className={`px-4 py-2 rounded-lg text-sm font-medium transition-all ${
                    voiceGender === "female"
                      ? "bg-[#0f172a] text-white shadow-sm"
                      : "text-slate-600 hover:text-slate-900"
                  }`}
                >
                  Female
                </button>
              </div>
            </div>

            {/* Big Mic Button + Controls */}
            <div className="flex flex-col items-center justify-center gap-4 py-2">
              <button
                type="button"
                onClick={startListening}
                disabled={isBusy || !SpeechRecognitionAPI}
                aria-label="Start listening"
                className={`w-28 h-28 rounded-full flex items-center justify-center transition-all shadow-lg focus:outline-none focus:ring-4 focus:ring-[#00A1B0]/30 disabled:opacity-50 disabled:cursor-not-allowed ${
                  status === "Listening"
                    ? "bg-red-500 hover:bg-red-600 text-white animate-pulse scale-105"
                    : "bg-[#00A1B0] hover:bg-[#008f9c] text-white hover:scale-105"
                }`}
              >
                {status === "Thinking" ? (
                  <Loader2 className="w-11 h-11 animate-spin" />
                ) : (
                  <Mic className="w-11 h-11" />
                )}
              </button>

              <p className="text-xs text-slate-500">
                {status === "Listening"
                  ? `Listening in ${lang}... speak now.`
                  : status === "Thinking"
                    ? "Thinking..."
                    : status === "Speaking"
                      ? `Speaking (${activeNeuralVoice})...`
                      : `Voice: ${activeNeuralVoice}`}
              </p>

              <div className="flex flex-wrap items-center justify-center gap-2">
                <Button
                  type="button"
                  variant="outline"
                  onClick={stopAll}
                  className="border-slate-300 text-slate-700 hover:bg-slate-100"
                >
                  <Square className="w-4 h-4 mr-1.5 fill-current" />
                  Stop
                </Button>
                <Button
                  type="button"
                  variant="outline"
                  disabled={!assistantReply || isBusy}
                  onClick={() => void speakReply(assistantReply)}
                  className="border-slate-300 text-slate-700 hover:bg-slate-100"
                >
                  <Volume2 className="w-4 h-4 mr-1.5" />
                  Replay
                </Button>
                <Button
                  type="button"
                  variant="outline"
                  onClick={handleClearChat}
                  className="border-slate-300 text-slate-700 hover:bg-slate-100"
                >
                  <RotateCcw className="w-4 h-4 mr-1.5" />
                  New Chat
                </Button>
              </div>
            </div>

            {/* Manual Text Input */}
            <form onSubmit={handleManualSubmit} className="flex gap-2">
              <Input
                value={manualInput}
                onChange={(e) => setManualInput(e.target.value)}
                maxLength={500}
                placeholder={
                  lang === "ml-IN"
                    ? "ഹലോ, എന്തൊക്കെയുണ്ട് വിശേഷം?"
                    : "Type a message to chat without the microphone..."
                }
                disabled={isBusy}
                className="bg-white border-slate-200 focus-visible:ring-[#00A1B0]"
              />
              <Button
                type="submit"
                disabled={isBusy || !manualInput.trim()}
                className="bg-[#00A1B0] hover:bg-[#008f9c] text-white shrink-0"
              >
                <Send className="w-4 h-4 mr-1.5" />
                Send
              </Button>
            </form>

            {/* Conversation Output */}
            <div className="space-y-3 pt-2">
              <div className="rounded-xl border border-slate-200 bg-slate-50 p-4">
                <p className="text-xs font-semibold uppercase tracking-wider text-slate-500 mb-1">
                  You said
                </p>
                <p className="text-sm text-[#0f172a] min-h-[1.25rem]">
                  {recognizedText ? recognizedText : "—"}
                </p>
              </div>

              <div className="rounded-xl border border-[#00A1B0]/25 bg-[#00A1B0]/5 p-4">
                <div className="flex items-center gap-1.5 mb-1">
                  <Bot className="w-4 h-4 text-[#00A1B0]" />
                  <p className="text-xs font-semibold uppercase tracking-wider text-[#008f9c]">
                    Buddy
                  </p>
                </div>
                <p className="text-sm text-[#0f172a] leading-relaxed min-h-[1.25rem]">
                  {assistantReply ? assistantReply : "—"}
                </p>
              </div>
            </div>
          </CardContent>
        </Card>
      </main>
    </div>
  );
};

export default VoiceTestPage;
