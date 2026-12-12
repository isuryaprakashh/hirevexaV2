/**
 * useSpeechToText Hook
 * Voice dictation through the browser's SpeechRecognition API, where available.
 */
import { useState, useEffect, useCallback } from 'react';

export function useSpeechToText() {
    const [isListening, setIsListening] = useState(false);
    const [transcript, setTranscript] = useState('');
    const [recognition, setRecognition] = useState(null);
    const [supported, setSupported] = useState(true);

    useEffect(() => {
        const SpeechRecognition = window.SpeechRecognition || window.webkitSpeechRecognition;
        if (!SpeechRecognition) {
            setSupported(false);
            return;
        }

        const instance = new SpeechRecognition();
        instance.continuous = true;
        instance.interimResults = true;
        instance.lang = 'en-US';

        instance.onresult = (event) => {
            for (let i = event.resultIndex; i < event.results.length; i++) {
                if (event.results[i].isFinal) {
                    const spoken = event.results[i][0].transcript;
                    setTranscript((prev) => `${prev} ${spoken}`.trim());
                }
            }
        };
        instance.onerror = () => setIsListening(false);
        instance.onend = () => setIsListening(false);

        setRecognition(instance);
        return () => instance.abort();
    }, []);

    const startListening = useCallback(() => {
        if (!recognition || isListening) return;
        try {
            recognition.start();
            setIsListening(true);
        } catch (error) {
            console.error('Could not start dictation', error);
        }
    }, [recognition, isListening]);

    const stopListening = useCallback(() => {
        if (!recognition || !isListening) return;
        recognition.stop();
        setIsListening(false);
    }, [recognition, isListening]);

    const resetTranscript = useCallback(() => setTranscript(''), []);

    return { isListening, transcript, startListening, stopListening, resetTranscript, supported };
}
