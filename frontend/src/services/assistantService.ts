import axiosInstance from "../api/axiosInstance";
import { ASSISTANT_API_ROUTES } from "../utils/constants";
import type {
  AssistantHistoryItem,
  AssistantResponse,
  SupportedLang,
  VoiceGender,
} from "../types/assistant.types";

export interface SendAssistantMessageParams {
  text: string;
  lang: SupportedLang;
  history: AssistantHistoryItem[];
  sessionId: string;
}

export interface SynthesizeSpeechParams {
  text: string;
  lang: SupportedLang;
  gender: VoiceGender;
}

export const assistantService = {
  async sendMessage(
    params: SendAssistantMessageParams
  ): Promise<AssistantResponse> {
    const response = await axiosInstance.post<AssistantResponse>(
      ASSISTANT_API_ROUTES.CHAT,
      params
    );
    return response.data;
  },

  async synthesizeSpeech(params: SynthesizeSpeechParams): Promise<Blob> {
    const response = await axiosInstance.post<Blob>(
      ASSISTANT_API_ROUTES.TTS,
      params,
      { responseType: "blob" }
    );
    return response.data;
  },
};

export default assistantService;
