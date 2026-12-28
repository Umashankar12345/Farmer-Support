const LANG_BCP47 = {
  en: 'en-IN',
  hi: 'hi-IN',
  pa: 'pa-IN',
};

/**
 * Browser-native Speech-to-Text using Web Speech API (SpeechRecognition).
 * Throws a clear error if unsupported or microphone permission is denied.
 */
export function startVoiceRecording(language = 'en') {
  return new Promise((resolve, reject) => {
    const SpeechRecognition = window.SpeechRecognition || window.webkitSpeechRecognition;
    if (!SpeechRecognition) {
      reject(new Error('Speech recognition is not supported in this browser. Please type your question.'));
      return;
    }

    const recognition = new SpeechRecognition();
    recognition.lang = LANG_BCP47[language] || 'en-IN';
    recognition.continuous = false;
    recognition.interimResults = false;

    recognition.onresult = (event) => {
      const transcript = Array.from(event.results)
        .map((r) => r[0].transcript)
        .join(' ')
        .trim();
      resolve(transcript);
    };

    recognition.onerror = (event) => {
      if (event.error === 'not-allowed' || event.error === 'service-not-allowed') {
        reject(new Error('Microphone permission denied. Please allow microphone access in browser settings.'));
      } else {
        reject(new Error(`Voice recognition error: ${event.error}`));
      }
    };

    recognition.start();
  });
}

/**
 * Browser-native Text-to-Speech using SpeechSynthesis.
 */
export function speakText(text, language = 'en') {
  if (!('speechSynthesis' in window) || !text) return false;
  window.speechSynthesis.cancel();
  const utterance = new SpeechSynthesisUtterance(text);
  utterance.lang = LANG_BCP47[language] || 'en-IN';
  window.speechSynthesis.speak(utterance);
  return true;
}
