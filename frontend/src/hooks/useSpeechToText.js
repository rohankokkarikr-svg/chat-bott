import { useCallback, useEffect, useRef, useState } from 'react';
import {
  formatSpeechRecognitionError,
  getSpeechLangTag,
  getVoiceCapabilities,
} from '../utils/voiceUtils';

/**
 * Browser SpeechRecognition hook that streams recognized text into the editable
 * composer draft without auto-sending.
 */
export function useSpeechToText({ language = 'English', draft, setDraft }) {
  const recognitionRef = useRef(null);
  const baseDraftRef = useRef('');
  const finalTranscriptRef = useRef('');
  const draftRef = useRef(draft);

  const [isListening, setIsListening] = useState(false);
  const [interimText, setInterimText] = useState('');
  const [speechError, setSpeechError] = useState('');

  useEffect(() => {
    draftRef.current = draft;
  }, [draft]);

  const stopListening = useCallback(() => {
    if (recognitionRef.current) {
      try {
        recognitionRef.current.stop();
      } catch {
        // Ignore already-stopped recognition errors
      }
    }
    setIsListening(false);
    setInterimText('');
  }, []);

  useEffect(() => {
    return () => {
      if (recognitionRef.current) {
        try {
          recognitionRef.current.abort();
        } catch {
          // Cleanup silently on unmount
        }
      }
    };
  }, []);

  const startListening = useCallback(() => {
    setSpeechError('');

    const { speechRecognitionSupported } = getVoiceCapabilities();
    if (!speechRecognitionSupported) {
      setSpeechError(
        'Speech-to-text is not supported in this browser (supported in browsers like Chrome or Edge). Please type your message instead.'
      );
      return;
    }

    const SpeechRecognitionCtor =
      window.SpeechRecognition || window.webkitSpeechRecognition;

    const recognition = new SpeechRecognitionCtor();
    recognition.continuous = true;
    recognition.interimResults = true;
    recognition.lang = getSpeechLangTag(language);

    baseDraftRef.current = draftRef.current ? draftRef.current.trimEnd() : '';
    finalTranscriptRef.current = '';

    recognition.onstart = () => {
      setIsListening(true);
      setInterimText('');
    };

    recognition.onresult = (event) => {
      let finalized = '';
      let interim = '';

      for (let i = 0; i < event.results.length; i += 1) {
        const result = event.results[i];
        const piece = result[0]?.transcript || '';
        if (result.isFinal) {
          finalized += `${piece} `;
        } else {
          interim += piece;
        }
      }

      finalTranscriptRef.current = finalized.trim();
      setInterimText(interim.trim());

      const base = baseDraftRef.current;
      const combined = [base, finalTranscriptRef.current]
        .filter(Boolean)
        .join(' ');
      setDraft(combined);
    };

    recognition.onerror = (event) => {
      const msg = formatSpeechRecognitionError(event?.error);
      if (msg) setSpeechError(msg);
      setIsListening(false);
      setInterimText('');
    };

    recognition.onend = () => {
      setIsListening(false);
      setInterimText('');
      recognitionRef.current = null;
    };

    recognitionRef.current = recognition;
    try {
      recognition.start();
    } catch {
      setSpeechError('Could not start microphone recognition. Please try again.');
      setIsListening(false);
      recognitionRef.current = null;
    }
  }, [language, setDraft]);

  const toggleListening = useCallback(() => {
    if (isListening) {
      stopListening();
    } else {
      startListening();
    }
  }, [isListening, startListening, stopListening]);

  return {
    isListening,
    interimText,
    speechError,
    clearSpeechError: () => setSpeechError(''),
    languageTag: getSpeechLangTag(language),
    toggleListening,
    stopListening,
  };
}
