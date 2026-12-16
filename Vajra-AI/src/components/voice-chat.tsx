import React, { useEffect, useRef, useState } from "react";
import {
  connectLiveVoice,
  sendLiveAudio,
} from "../lib/liveVoice";
import type {
  LiveVoiceSession,
} from "../lib/liveVoice";

export default function VoiceChat({
  onClose,
}: {
  onClose: () => void;
}) {
  const [status, setStatus] = useState<
    "connecting" | "listening" | "speaking" | "error"
  >("connecting");

  const [error, setError] = useState("");

  const sessionRef =
    useRef<LiveVoiceSession | null>(null);

  const inputContextRef =
    useRef<AudioContext | null>(null);

  const outputContextRef =
    useRef<AudioContext | null>(null);

  const streamRef =
    useRef<MediaStream | null>(null);

  const sourceRef =
    useRef<MediaStreamAudioSourceNode | null>(null);

  const processorRef =
    useRef<ScriptProcessorNode | null>(null);

  const nextPlayTimeRef =
    useRef(0);

  const activeSourcesRef =
    useRef<AudioBufferSourceNode[]>([]);

  const keepRunningRef =
    useRef(true);

  /*
   * Float32 → Int16 PCM
   */
  const floatTo16BitPCM = (
    input: Float32Array
  ): Int16Array => {
    const output = new Int16Array(
      input.length
    );

    for (let i = 0; i < input.length; i++) {
      const sample = Math.max(
        -1,
        Math.min(1, input[i])
      );

      output[i] =
        sample < 0
          ? sample * 0x8000
          : sample * 0x7fff;
    }

    return output;
  };

  /*
   * ArrayBuffer → Base64
   */
  const arrayBufferToBase64 = (
    buffer: ArrayBuffer
  ): string => {
    const bytes = new Uint8Array(buffer);

    let binary = "";

    const chunkSize = 0x8000;

    for (
      let i = 0;
      i < bytes.length;
      i += chunkSize
    ) {
      const chunk = bytes.subarray(
        i,
        Math.min(
          i + chunkSize,
          bytes.length
        )
      );

      binary += String.fromCharCode(
        ...chunk
      );
    }

    return btoa(binary);
  };

  /*
   * Base64 → Uint8Array
   */
  const base64ToUint8Array = (
    base64: string
  ): Uint8Array => {
    const binary = atob(base64);

    const bytes = new Uint8Array(
      binary.length
    );

    for (
      let i = 0;
      i < binary.length;
      i++
    ) {
      bytes[i] = binary.charCodeAt(i);
    }

    return bytes;
  };

  /*
   * Stop all currently playing Vajra AI audio.
   *
   * This is important for interruption /
   * barge-in behaviour.
   */
  const stopOutputAudio = () => {
    activeSourcesRef.current.forEach(
      (source) => {
        try {
          source.stop();
        } catch {
          // Already stopped.
        }

        try {
          source.disconnect();
        } catch {
          // Ignore.
        }
      }
    );

    activeSourcesRef.current = [];

    nextPlayTimeRef.current = 0;

    if (outputContextRef.current) {
      nextPlayTimeRef.current =
        outputContextRef.current.currentTime;
    }
  };

  /*
   * Play the Live API's 24kHz PCM audio.
   */
  const playGeminiAudio = async (
    base64Audio: string
  ) => {
    if (!keepRunningRef.current) {
      return;
    }

    let audioContext =
      outputContextRef.current;

    if (!audioContext) {
      audioContext =
        new AudioContext({
          sampleRate: 24000,
        });

      outputContextRef.current =
        audioContext;
    }

    if (audioContext.state === "suspended") {
      await audioContext.resume();
    }

    const bytes =
      base64ToUint8Array(base64Audio);

    /*
     * Gemini returns signed 16-bit PCM.
     */
    const pcmData =
      new Int16Array(
        bytes.buffer,
        bytes.byteOffset,
        Math.floor(bytes.byteLength / 2)
      );

    const audioBuffer =
      audioContext.createBuffer(
        1,
        pcmData.length,
        24000
      );

    const channel =
      audioBuffer.getChannelData(0);

    for (
      let i = 0;
      i < pcmData.length;
      i++
    ) {
      channel[i] =
        pcmData[i] / 32768;
    }

    const source =
      audioContext.createBufferSource();

    source.buffer = audioBuffer;

    source.connect(
      audioContext.destination
    );

    const startTime = Math.max(
      audioContext.currentTime,
      nextPlayTimeRef.current
    );

    source.start(startTime);

    nextPlayTimeRef.current =
      startTime +
      audioBuffer.duration;

    activeSourcesRef.current.push(
      source
    );

    source.onended = () => {
      activeSourcesRef.current =
        activeSourcesRef.current.filter(
          (item) => item !== source
        );

      try {
        source.disconnect();
      } catch {
        // Ignore.
      }

      if (
        activeSourcesRef.current.length ===
          0 &&
        keepRunningRef.current
      ) {
        setStatus("listening");
      }
    };

    setStatus("speaking");
  };

  /*
   * Start microphone.
   */
  const startMicrophone = async (
    session: LiveVoiceSession
  ) => {
    try {
      const stream =
        await navigator.mediaDevices.getUserMedia(
          {
            audio: {
              channelCount: 1,
              echoCancellation: true,
              noiseSuppression: true,
              autoGainControl: true,
            },
          }
        );

      streamRef.current = stream;

      const audioContext =
        new AudioContext({
          sampleRate: 16000,
        });

      inputContextRef.current =
        audioContext;

      if (
        audioContext.state ===
        "suspended"
      ) {
        await audioContext.resume();
      }

      const source =
        audioContext.createMediaStreamSource(
          stream
        );

      sourceRef.current = source;

      const processor =
        audioContext.createScriptProcessor(
          4096,
          1,
          1
        );

      processorRef.current =
        processor;

      processor.onaudioprocess = (
        event
      ) => {
        if (
          !keepRunningRef.current
        ) {
          return;
        }

        const input =
          event.inputBuffer.getChannelData(
            0
          );

        const pcm =
          floatTo16BitPCM(input);

        const base64Audio =
          arrayBufferToBase64(
            pcm.buffer as ArrayBuffer
          );

        try {
          sendLiveAudio(
            session,
            base64Audio
          );
        } catch (error) {
          console.error(
            "Failed to send microphone audio:",
            error
          );
        }
      };

      source.connect(processor);

      /*
       * Keep ScriptProcessor alive.
       */
      processor.connect(
        audioContext.destination
      );

      setStatus("listening");
    } catch (error) {
      console.error(
        "Microphone error:",
        error
      );

      setStatus("error");

      setError(
        "Microphone permission is required for Voice Chat."
      );
    }
  };

  useEffect(() => {
    keepRunningRef.current =
      true;

    let mounted = true;

    const startVoice = async () => {
      try {
        setStatus("connecting");
        setError("");

        /*
         * Connect Gemini Live.
         */
        const session =
          await connectLiveVoice({
            /*
             * Gemini sends audio here.
             */
            onAudio: (
              base64Audio
            ) => {
              playGeminiAudio(
                base64Audio
              ).catch((error) => {
                console.error(
                  "Audio playback error:",
                  error
                );
              });
            },

            /*
             * User interrupted Gemini.
             */
            onInterrupted: () => {
              console.log(
                "User interrupted Gemini."
              );

              stopOutputAudio();

              if (
                keepRunningRef.current
              ) {
                setStatus(
                  "listening"
                );
              }
            },
          });

        if (!mounted) {
          session.close();
          return;
        }

        sessionRef.current =
          session;

        /*
         * Start microphone.
         */
        await startMicrophone(
          session
        );
      } catch (error) {
        console.error(
          "Live Voice initialization error:",
          error
        );

        if (!mounted) {
          return;
        }

        setStatus("error");

        setError(
          "Could not connect to Gemini Live."
        );
      }
    };

    startVoice();

    return () => {
      mounted = false;

      keepRunningRef.current =
        false;

      stopOutputAudio();

      /*
       * Stop microphone.
       */
      streamRef.current
        ?.getTracks()
        .forEach((track) => {
          track.stop();
        });

      streamRef.current = null;

      /*
       * Disconnect input.
       */
      try {
        processorRef.current?.disconnect();
        sourceRef.current?.disconnect();
      } catch {
        // Ignore.
      }

      processorRef.current = null;
      sourceRef.current = null;

      /*
       * Close input AudioContext.
       */
      inputContextRef.current
        ?.close()
        .catch(() => {});

      inputContextRef.current =
        null;

      /*
       * Close output AudioContext.
       */
      outputContextRef.current
        ?.close()
        .catch(() => {});

      outputContextRef.current =
        null;

      /*
       * Close Live session.
       */
      try {
        sessionRef.current?.close();
      } catch {
        // Ignore.
      }

      sessionRef.current = null;
    };
  }, []);

  const handleClose = () => {
    keepRunningRef.current =
      false;

    stopOutputAudio();

    streamRef.current
      ?.getTracks()
      .forEach((track) => {
        track.stop();
      });

    try {
      processorRef.current?.disconnect();
      sourceRef.current?.disconnect();
    } catch {
      // Ignore.
    }

    inputContextRef.current
      ?.close()
      .catch(() => {});

    outputContextRef.current
      ?.close()
      .catch(() => {});

    try {
      sessionRef.current?.close();
    } catch {
      // Ignore.
    }

    streamRef.current = null;
    sessionRef.current = null;

    onClose();
  };

  return (
    <div className="voice-chat-overlay">
      <div className="voice-chat-card">

        <button
          className="voice-close-btn"
          onClick={handleClose}
          title="Back to Chat"
          aria-label="Back to Chat"
        >
          ✕
        </button>

        <div
          className={`voice-circle ${status}`}
        >
          🎤
        </div>

        <h2>
          Voice Conversation
        </h2>

        <p>
          {status === "connecting" &&
            "Connecting..."}

          {status === "listening" &&
            "Listening..."}

          {status === "speaking" &&
            "Vedant AI is speaking..."}

          {status === "error" &&
            "Voice connection unavailable"}
        </p>

        {error && (
          <div className="voice-error">
            {error}
          </div>
        )}

      </div>
    </div>
  );
}