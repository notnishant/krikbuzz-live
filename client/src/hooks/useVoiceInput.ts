import { useCallback, useRef, useState } from 'react';

interface SpeechRecognitionEventLike {
  results: {
    [index: number]: {
      [index: number]: { transcript: string };
    };
  };
}

interface SpeechRecognitionLike {
  lang: string;
  interimResults: boolean;
  maxAlternatives: number;
  start(): void;
  stop(): void;
  onresult: ((ev: SpeechRecognitionEventLike) => void) | null;
  onerror: ((ev: { error?: string }) => void) | null;
  onend: (() => void) | null;
}

type SpeechCtor = new () => SpeechRecognitionLike;

/**
 * Bonus: Voice "Ask the match" via Web Speech API (Chrome, Edge, Safari).
 */
export function useVoiceInput(onTranscript: (text: string) => void) {
  const ctor =
    typeof window !== 'undefined'
      ? ((window as unknown as { SpeechRecognition?: SpeechCtor; webkitSpeechRecognition?: SpeechCtor })
          .SpeechRecognition ??
        (window as unknown as { webkitSpeechRecognition?: SpeechCtor }).webkitSpeechRecognition)
      : undefined;

  const supported = Boolean(ctor);
  const [listening, setListening] = useState(false);
  const [voiceError, setVoiceError] = useState<string | null>(null);
  const recRef = useRef<SpeechRecognitionLike | null>(null);

  const toggle = useCallback(() => {
    if (!ctor) {
      setVoiceError('Voice input is not supported in this browser.');
      return;
    }
    if (listening) {
      recRef.current?.stop();
      setListening(false);
      return;
    }
    try {
      setVoiceError(null);
      const rec = new ctor();
      rec.lang = 'en-IN';
      rec.interimResults = false;
      rec.maxAlternatives = 1;
      rec.onresult = (event) => {
        const transcript = event.results[0]?.[0]?.transcript?.trim();
        if (transcript) onTranscript(transcript);
      };
      rec.onerror = (event) => {
        setVoiceError(event.error ? `Mic error: ${event.error}` : 'Could not hear audio');
        setListening(false);
      };
      rec.onend = () => {
        setListening(false);
      };
      recRef.current = rec;
      rec.start();
      setListening(true);
    } catch {
      setVoiceError('Microphone access failed');
      setListening(false);
    }
  }, [ctor, listening, onTranscript]);

  return { supported, listening, voiceError, toggle };
}
