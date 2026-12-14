import { useCallback, useEffect, useRef, useState } from 'react';

export type VoiceDictationErrorCode =
  | 'not-allowed'
  | 'no-speech'
  | 'network'
  | 'aborted'
  | 'unknown';

interface SpeechRecognitionAlternativeLike {
  transcript: string;
}

interface SpeechRecognitionResultLike {
  isFinal: boolean;
  length: number;
  [index: number]: SpeechRecognitionAlternativeLike;
}

interface SpeechRecognitionResultListLike {
  length: number;
  [index: number]: SpeechRecognitionResultLike;
}

interface SpeechRecognitionEventLike {
  results: SpeechRecognitionResultListLike;
}

interface SpeechRecognitionErrorEventLike {
  error?: string;
}

export interface SpeechRecognitionInstanceLike {
  lang: string;
  continuous: boolean;
  interimResults: boolean;
  maxAlternatives: number;
  onresult: ((event: SpeechRecognitionEventLike) => void) | null;
  onerror: ((event: SpeechRecognitionErrorEventLike) => void) | null;
  onend: (() => void) | null;
  start(): void;
  stop(): void;
  abort(): void;
}

type SpeechRecognitionConstructorLike = new () => SpeechRecognitionInstanceLike;

declare global {
  interface Window {
    SpeechRecognition?: SpeechRecognitionConstructorLike;
    webkitSpeechRecognition?: SpeechRecognitionConstructorLike;
  }
}

export interface UseVoiceDictationOptions {
  locale: 'fr' | 'ar';
  onTranscript: (transcript: string, isFinal: boolean) => void;
  onError?: (code: VoiceDictationErrorCode) => void;
}

export interface UseVoiceDictationResult {
  isSupported: boolean;
  isListening: boolean;
  start: () => boolean;
  stop: () => void;
  toggle: () => void;
}

function getSpeechRecognitionConstructor(): SpeechRecognitionConstructorLike | null {
  if (typeof window === 'undefined') {
    return null;
  }
  return window.SpeechRecognition ?? window.webkitSpeechRecognition ?? null;
}

function mapRecognitionError(rawError: string | undefined): VoiceDictationErrorCode {
  switch (rawError) {
    case 'not-allowed':
    case 'service-not-allowed':
      return 'not-allowed';
    case 'no-speech':
      return 'no-speech';
    case 'network':
      return 'network';
    case 'aborted':
      return 'aborted';
    default:
      return 'unknown';
  }
}

/**
 * Lightweight browser Web Speech API dictation hook (fr-FR / ar-DZ).
 * Privacy (D-18): performs browser-native speech-to-text only; never records or persists audio.
 */
export function useVoiceDictation({
  locale,
  onTranscript,
  onError,
}: UseVoiceDictationOptions): UseVoiceDictationResult {
  const isSupported = getSpeechRecognitionConstructor() !== null;
  const [isListening, setIsListening] = useState(false);

  const recognitionRef = useRef<SpeechRecognitionInstanceLike | null>(null);
  const onTranscriptRef = useRef(onTranscript);
  const onErrorRef = useRef(onError);
  const isListeningRef = useRef(false);

  onTranscriptRef.current = onTranscript;
  onErrorRef.current = onError;

  const teardownRecognition = useCallback((mode: 'stop' | 'abort') => {
    const instance = recognitionRef.current;
    recognitionRef.current = null;
    isListeningRef.current = false;
    setIsListening(false);
    if (!instance) {
      return;
    }
    instance.onresult = null;
    instance.onerror = null;
    instance.onend = null;
    try {
      if (mode === 'abort') {
        instance.abort();
      } else {
        instance.stop();
      }
    } catch {
      // Ignore browser state cleanup errors
    }
  }, []);

  const stop = useCallback(() => {
    teardownRecognition('stop');
  }, [teardownRecognition]);

  const start = useCallback((): boolean => {
    const Ctor = getSpeechRecognitionConstructor();
    if (!Ctor) {
      onErrorRef.current?.('unknown');
      return false;
    }

    if (recognitionRef.current) {
      teardownRecognition('abort');
    }

    try {
      const recognition = new Ctor();
      recognition.lang = locale === 'ar' ? 'ar-DZ' : 'fr-FR';
      recognition.continuous = false;
      recognition.interimResults = true;
      recognition.maxAlternatives = 1;

      recognition.onresult = (event) => {
        const parts: string[] = [];
        let allFinal = true;
        for (let i = 0; i < event.results.length; i += 1) {
          const result = event.results[i];
          const text = result?.[0]?.transcript ?? '';
          if (text) {
            parts.push(text.trim());
          }
          if (!result?.isFinal) {
            allFinal = false;
          }
        }
        const combined = parts.filter((part) => part.length > 0).join(' ').trim();
        if (combined.length > 0) {
          onTranscriptRef.current(combined, allFinal);
        }
      };

      recognition.onerror = (event) => {
        const code = mapRecognitionError(event?.error);
        recognitionRef.current = null;
        isListeningRef.current = false;
        setIsListening(false);
        onErrorRef.current?.(code);
      };

      recognition.onend = () => {
        recognitionRef.current = null;
        isListeningRef.current = false;
        setIsListening(false);
      };

      recognitionRef.current = recognition;
      isListeningRef.current = true;
      setIsListening(true);
      recognition.start();
      return true;
    } catch {
      recognitionRef.current = null;
      isListeningRef.current = false;
      setIsListening(false);
      onErrorRef.current?.('unknown');
      return false;
    }
  }, [locale, teardownRecognition]);

  const toggle = useCallback(() => {
    if (isListeningRef.current) {
      stop();
    } else {
      start();
    }
  }, [start, stop]);

  useEffect(() => {
    return () => {
      teardownRecognition('abort');
    };
  }, [teardownRecognition, locale]);

  return {
    isSupported,
    isListening,
    start,
    stop,
    toggle,
  };
}
