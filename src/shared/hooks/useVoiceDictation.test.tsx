import { act, renderHook } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import {
  useVoiceDictation,
  type SpeechRecognitionInstanceLike,
} from './useVoiceDictation';

describe('useVoiceDictation', () => {
  const originalSpeechRecognition = window.SpeechRecognition;
  const originalWebkitSpeechRecognition = window.webkitSpeechRecognition;

  afterEach(() => {
    window.SpeechRecognition = originalSpeechRecognition;
    window.webkitSpeechRecognition = originalWebkitSpeechRecognition;
    vi.restoreAllMocks();
  });

  it('indique isSupported = false quand Web Speech API est absente', () => {
    delete window.SpeechRecognition;
    delete window.webkitSpeechRecognition;

    const onTranscript = vi.fn();
    const { result } = renderHook(() =>
      useVoiceDictation({ locale: 'fr', onTranscript }),
    );

    expect(result.current.isSupported).toBe(false);
    expect(result.current.isListening).toBe(false);
  });

  it('configure fr-FR / ar-DZ, transcrit les résultats, mappe les erreurs et nettoie au démontage', () => {
    const instances: Array<{
      instance: SpeechRecognitionInstanceLike;
      startSpy: ReturnType<typeof vi.fn>;
      stopSpy: ReturnType<typeof vi.fn>;
      abortSpy: ReturnType<typeof vi.fn>;
    }> = [];

    class MockSpeechRecognition implements SpeechRecognitionInstanceLike {
      lang = '';
      continuous = true;
      interimResults = false;
      maxAlternatives = 0;
      onresult: SpeechRecognitionInstanceLike['onresult'] = null;
      onerror: SpeechRecognitionInstanceLike['onerror'] = null;
      onend: SpeechRecognitionInstanceLike['onend'] = null;
      start = vi.fn();
      stop = vi.fn();
      abort = vi.fn();

      constructor() {
        instances.push({
          instance: this,
          startSpy: this.start,
          stopSpy: this.stop,
          abortSpy: this.abort,
        });
      }
    }

    window.webkitSpeechRecognition =
      MockSpeechRecognition as unknown as typeof window.SpeechRecognition;

    const onTranscript = vi.fn();
    const onError = vi.fn();

    const { result, rerender, unmount } = renderHook(
      ({ locale }: { locale: 'fr' | 'ar' }) =>
        useVoiceDictation({ locale, onTranscript, onError }),
      { initialProps: { locale: 'fr' } },
    );

    expect(result.current.isSupported).toBe(true);

    act(() => {
      expect(result.current.start()).toBe(true);
    });

    expect(instances).toHaveLength(1);
    const first = instances[0];
    expect(first.instance.lang).toBe('fr-FR');
    expect(first.instance.continuous).toBe(false);
    expect(first.instance.interimResults).toBe(true);
    expect(first.startSpy).toHaveBeenCalledTimes(1);
    expect(result.current.isListening).toBe(true);

    act(() => {
      first.instance.onresult?.({
        results: {
          length: 1,
          0: {
            isFinal: false,
            length: 1,
            0: { transcript: 'étapes friction' },
          },
        },
      });
    });

    expect(onTranscript).toHaveBeenCalledWith('étapes friction', false);

    act(() => {
      first.instance.onerror?.({ error: 'not-allowed' });
    });

    expect(onError).toHaveBeenCalledWith('not-allowed');
    expect(result.current.isListening).toBe(false);

    rerender({ locale: 'ar' });

    act(() => {
      expect(result.current.start()).toBe(true);
    });

    const second = instances[1];
    expect(second.instance.lang).toBe('ar-DZ');
    expect(result.current.isListening).toBe(true);

    unmount();
    expect(second.abortSpy).toHaveBeenCalledTimes(1);
  });
});
