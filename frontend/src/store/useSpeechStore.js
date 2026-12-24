import { create } from 'zustand';
import {
  getSpeechLangTag,
  getVoiceCapabilities,
  stripMarkdownForSpeech,
} from '../utils/voiceUtils';

export const useSpeechStore = create((set, get) => ({
  speakingMessageId: null,
  ttsStatus: 'idle', // 'idle' | 'speaking' | 'paused'
  ttsError: '',

  clearTtsError: () => set({ ttsError: '' }),

  stopSpeaking: () => {
    if (typeof window !== 'undefined' && window.speechSynthesis) {
      window.speechSynthesis.cancel();
    }
    set({
      speakingMessageId: null,
      ttsStatus: 'idle',
    });
  },

  pauseSpeaking: () => {
    const { speechSynthesisSupported } = getVoiceCapabilities();
    if (!speechSynthesisSupported) return;
    if (window.speechSynthesis.speaking && !window.speechSynthesis.paused) {
      window.speechSynthesis.pause();
      set({ ttsStatus: 'paused' });
    }
  },

  resumeSpeaking: () => {
    const { speechSynthesisSupported } = getVoiceCapabilities();
    if (!speechSynthesisSupported) return;
    if (window.speechSynthesis.paused) {
      window.speechSynthesis.resume();
      set({ ttsStatus: 'speaking' });
    }
  },

  speakMessage: ({ messageId, text, language = 'English' }) => {
    const { speechSynthesisSupported } = getVoiceCapabilities();
    if (!speechSynthesisSupported) {
      set({
        ttsError:
          'Text-to-speech (SpeechSynthesis) is not supported in this browser.',
      });
      return;
    }

    const spokenText = stripMarkdownForSpeech(text);
    if (!spokenText) {
      set({ ttsError: 'There is no readable text in this response.' });
      return;
    }

    // Cancel any active speech before starting a new message
    window.speechSynthesis.cancel();

    const langTag = getSpeechLangTag(language);
    const utterance = new window.SpeechSynthesisUtterance(spokenText);
    utterance.lang = langTag;

    const voices = window.speechSynthesis.getVoices?.() || [];
    const langPrefix = langTag.split('-')[0].toLowerCase();
    const matchingVoice =
      voices.find((v) => v.lang?.toLowerCase() === langTag.toLowerCase()) ||
      voices.find((v) => v.lang?.toLowerCase().startsWith(langPrefix));
    if (matchingVoice) {
      utterance.voice = matchingVoice;
    }

    utterance.onstart = () => {
      set({
        speakingMessageId: messageId,
        ttsStatus: 'speaking',
        ttsError: '',
      });
    };

    utterance.onpause = () => {
      if (get().speakingMessageId === messageId) {
        set({ ttsStatus: 'paused' });
      }
    };

    utterance.onresume = () => {
      if (get().speakingMessageId === messageId) {
        set({ ttsStatus: 'speaking' });
      }
    };

    utterance.onend = () => {
      if (get().speakingMessageId === messageId) {
        set({
          speakingMessageId: null,
          ttsStatus: 'idle',
        });
      }
    };

    utterance.onerror = (event) => {
      if (event?.error === 'interrupted' || event?.error === 'canceled') {
        if (get().speakingMessageId === messageId) {
          set({ speakingMessageId: null, ttsStatus: 'idle' });
        }
        return;
      }
      set({
        speakingMessageId: null,
        ttsStatus: 'idle',
        ttsError: 'Unable to play audio for this response in the current browser.',
      });
    };

    set({
      speakingMessageId: messageId,
      ttsStatus: 'speaking',
      ttsError: '',
    });

    window.speechSynthesis.speak(utterance);
  },
}));
