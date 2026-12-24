const LANGUAGE_TO_BCP47 = {
  English: 'en-US',
  Spanish: 'es-ES',
  French: 'fr-FR',
  German: 'de-DE',
  Hindi: 'hi-IN',
};

export function getSpeechLangTag(languageName = 'English') {
  return LANGUAGE_TO_BCP47[languageName] || 'en-US';
}

export function getVoiceCapabilities() {
  if (typeof window === 'undefined') {
    return {
      speechRecognitionSupported: false,
      speechSynthesisSupported: false,
    };
  }

  return {
    speechRecognitionSupported: Boolean(
      window.SpeechRecognition || window.webkitSpeechRecognition
    ),
    speechSynthesisSupported: Boolean(
      window.speechSynthesis && typeof window.SpeechSynthesisUtterance !== 'undefined'
    ),
  };
}

export function formatSpeechRecognitionError(errorCode) {
  switch (errorCode) {
    case 'not-allowed':
    case 'service-not-allowed':
      return 'Microphone permission was denied. Please allow microphone access in your browser and try again.';
    case 'no-speech':
      return 'No speech was detected. Try speaking clearly closer to your microphone.';
    case 'audio-capture':
      return 'No microphone device was found on this system.';
    case 'network':
      return 'Browser speech recognition service encountered a network error.';
    case 'language-not-supported':
      return 'Your browser does not support speech recognition for the selected language.';
    case 'aborted':
      return '';
    default:
      return 'Voice recognition failed. Please check microphone access or type your message.';
  }
}

/**
 * Strips Markdown formatting and fenced code blocks so SpeechSynthesis reads
 * responses naturally instead of speaking punctuation characters.
 */
export function stripMarkdownForSpeech(markdown = '') {
  if (typeof markdown !== 'string') return '';
  return markdown
    .replace(/```[\s\S]*?```/g, ' Code snippet omitted. ')
    .replace(/`([^`]+)`/g, '$1')
    .replace(/!\[([^\]]*)\]\([^)]+\)/g, '$1')
    .replace(/\[([^\]]+)\]\([^)]+\)/g, '$1')
    .replace(/^#{1,6}\s+/gm, '')
    .replace(/^\s*[-*+]\s+/gm, '')
    .replace(/^\s*\d+\.\s+/gm, '')
    .replace(/^\s*>\s?/gm, '')
    .replace(/\|/g, ' ')
    .replace(/[*_~]{1,3}/g, '')
    .replace(/\s+/g, ' ')
    .trim();
}
