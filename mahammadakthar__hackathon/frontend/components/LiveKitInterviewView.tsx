"use client";

import React, { useCallback, useEffect, useRef, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  BarVisualizer,
  LiveKitRoom,
  RoomAudioRenderer,
  VoiceAssistantControlBar,
  useRoomContext,
  useVoiceAssistant,
} from "@livekit/components-react";
import { RoomEvent } from "livekit-client";
import { AudioWaveform, PhoneOff, Radio, Send } from "lucide-react";
import {
  analyzeResumeAndJd,
  fetchPresets,
  fetchSession,
  generateReport,
  getLiveKitToken,
} from "@/lib/api";
import type { SessionDetail } from "@/lib/types";
import { usePrepPulse } from "@/components/PrepPulseProvider";

interface TranscriptEntry {
  id: string;
  role: "ai" | "user";
  text: string;
}

function LiveKitVoiceRoomInner({
  sessionId,
  session,
  onDisconnectAndReport,
  evaluating,
}: {
  sessionId: string;
  session: SessionDetail | null;
  onDisconnectAndReport: () => void;
  evaluating: boolean;
}) {
  const room = useRoomContext();
  const { state, audioTrack, agentTranscriptions } = useVoiceAssistant();
  const { activeUserName } = usePrepPulse();

  const [transcripts, setTranscripts] = useState<TranscriptEntry[]>([]);
  const [textInput, setTextInput] = useState("");
  const seenSegmentsRef = useRef<Set<string>>(new Set());
  const feedEndRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    feedEndRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [transcripts, agentTranscriptions]);

  useEffect(() => {
    if (!room) return;

    const handleTranscription = (
      segments: Array<{ id?: string; text: string; final: boolean }>,
      participant?: { isLocal?: boolean }
    ) => {
      const role: "ai" | "user" = participant?.isLocal ? "user" : "ai";
      for (const seg of segments) {
        if (!seg.final || !seg.text.trim()) continue;
        const key = seg.id || `${role}:${seg.text.trim()}`;
        if (seenSegmentsRef.current.has(key)) continue;
        seenSegmentsRef.current.add(key);
        setTranscripts((prev) => [
          ...prev,
          { id: `${key}-${Date.now()}`, role, text: seg.text.trim() },
        ]);
      }
    };

    room.on(RoomEvent.TranscriptionReceived, handleTranscription);
    return () => {
      room.off(RoomEvent.TranscriptionReceived, handleTranscription);
    };
  }, [room]);

  async function handleSendText(e: React.FormEvent) {
    e.preventDefault();
    const clean = textInput.trim();
    if (!clean || !room) return;
    setTextInput("");
    setTranscripts((prev) => [
      ...prev,
      { id: `user-${Date.now()}`, role: "user", text: clean },
    ]);
    await room.localParticipant.publishData(new TextEncoder().encode(clean), {
      reliable: true,
      topic: "candidate_text",
    });
  }

  return (
    <div className="space-y-5 animate-fade-in-up">
      {/* Status Header */}
      <div className="ob-card rounded-2xl px-5 py-3.5 flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-3">
          <span className="inline-flex items-center gap-1.5 text-xs font-medium text-white ob-pill px-3 py-1 rounded-full">
            <span className="w-1.5 h-1.5 rounded-full bg-white animate-pulse" />
            LiveKit • Morgan-22b8
          </span>
          <span className="text-xs text-zinc-400">
            {session?.target_role || "Mock Interview"}{" "}
            {sessionId ? `(${sessionId.slice(0, 8)})` : ""}
          </span>
        </div>

        <button
          type="button"
          disabled={evaluating}
          onClick={onDisconnectAndReport}
          className="ob-btn inline-flex items-center gap-1.5 px-4 py-1.5 rounded-full text-xs font-semibold bg-white hover:bg-zinc-200 text-black disabled:opacity-60"
        >
          <PhoneOff className="w-3.5 h-3.5" />
          {evaluating ? "Generating Report..." : "Finish & Evaluate"}
        </button>
      </div>

      {/* Main Voice Stage + Transcript */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
        {/* Left: LiveKit Voice Visualizer & Controls */}
        <div className="lg:col-span-5 ob-card rounded-2xl p-6 flex flex-col items-center justify-between gap-6 min-h-[360px]">
          <div className="text-center space-y-1.5">
            <span className="text-[10px] font-mono-code uppercase tracking-[0.14em] text-zinc-400">
              Voice Agent State
            </span>
            <h2 className="text-lg font-semibold text-white capitalize">
              {state || "connecting"}
            </h2>
            <p className="text-xs text-zinc-500">
              AssemblyAI STT • Gemma 4 31B • Cartesia Sonic-3
            </p>
          </div>

          <div className="w-36 h-36 rounded-full hero-emblem flex items-center justify-center">
            <BarVisualizer
              state={state}
              barCount={7}
              trackRef={audioTrack}
              className="lk-audio-bar-visualizer scale-150"
            />
          </div>

          <div className="w-full flex justify-center">
            <VoiceAssistantControlBar controls={{ leave: false }} />
          </div>
        </div>

        {/* Right: Live Voice Transcript */}
        <div className="lg:col-span-7 ob-card rounded-2xl p-5 flex flex-col h-[420px]">
          <div className="flex items-center justify-between pb-3 mb-3 border-b border-white/[0.06]">
            <span className="text-[10px] font-semibold uppercase tracking-wider text-zinc-500">
              Live Conversation Transcript
            </span>
            <span className="text-[11px] font-mono-code text-zinc-400">
              {transcripts.length} message{transcripts.length === 1 ? "" : "s"}
            </span>
          </div>

          <div className="flex-1 overflow-y-auto thin-scroll space-y-3 pr-1">
            {transcripts.length === 0 ? (
              <div className="h-full flex flex-col items-center justify-center text-center text-xs text-zinc-500 gap-2">
                <Radio className="w-5 h-5 text-zinc-400 animate-pulse" />
                <p>
                  Connected to <strong className="text-zinc-200">Morgan-22b8</strong>. Speak into
                  your microphone to begin.
                </p>
              </div>
            ) : (
              transcripts.map((m) =>
                m.role === "ai" ? (
                  <div key={m.id} className="flex flex-col items-start gap-1 animate-message-pop">
                    <span className="text-[11px] text-zinc-500">PrepPulse (Morgan-22b8)</span>
                    <div className="max-w-[90%] rounded-2xl bg-white/[0.05] border border-white/[0.08] px-3.5 py-2.5 text-xs sm:text-sm text-zinc-200 leading-relaxed">
                      {m.text}
                    </div>
                  </div>
                ) : (
                  <div key={m.id} className="flex flex-col items-end gap-1 animate-message-pop">
                    <span className="text-[11px] text-zinc-500">{activeUserName}</span>
                    <div className="max-w-[90%] rounded-2xl bg-white text-black px-3.5 py-2.5 text-xs sm:text-sm font-medium leading-relaxed">
                      {m.text}
                    </div>
                  </div>
                )
              )
            )}
            <div ref={feedEndRef} />
          </div>

          <form
            onSubmit={(e) => void handleSendText(e)}
            className="pt-3 mt-3 border-t border-white/[0.06] flex gap-2"
          >
            <input
              type="text"
              value={textInput}
              onChange={(e) => setTextInput(e.target.value)}
              placeholder="Optional text message to LiveKit room..."
              className="flex-1 rounded-full bg-black border border-white/15 px-4 py-2 text-xs sm:text-sm text-white placeholder-zinc-500 focus:outline-none focus:border-white/40"
            />
            <button
              type="submit"
              className="ob-btn px-4 py-2 rounded-full bg-white hover:bg-zinc-200 text-black text-xs font-semibold inline-flex items-center gap-1.5"
            >
              <Send className="w-3.5 h-3.5" />
              Send
            </button>
          </form>
        </div>
      </div>

      <RoomAudioRenderer />
    </div>
  );
}

export function LiveKitInterviewView({ initialSessionId }: { initialSessionId?: string }) {
  const router = useRouter();
  const { activeUserId, activeUserName, setLastSessionId, showToast } = usePrepPulse();

  const [sessionId, setSessionId] = useState<string>(initialSessionId || "");
  const [session, setSession] = useState<SessionDetail | null>(null);
  const [token, setToken] = useState<string | null>(null);
  const [serverUrl, setServerUrl] = useState<string>("");
  const [roomName, setRoomName] = useState<string>("");
  const [loading, setLoading] = useState<boolean>(true);
  const [evaluating, setEvaluating] = useState<boolean>(false);
  const [configError, setConfigError] = useState<string | null>(null);

  const connectRoom = useCallback(async () => {
    setLoading(true);
    setConfigError(null);
    try {
      let targetId = initialSessionId;
      if (!targetId || targetId === "demo") {
        const presets = await fetchPresets();
        const preset = presets.find((p) => p.id === activeUserId) || presets[0];
        const analyzed = await analyzeResumeAndJd({
          userId: activeUserId,
          resumeText: preset.resume_text,
          jdText: preset.jd_text,
          roundType: "Technical",
          scope: "combined",
        });
        targetId = analyzed.session_id;
      }

      setSessionId(targetId);
      setLastSessionId(targetId);

      const sess = await fetchSession(targetId);
      setSession(sess);

      const lk = await getLiveKitToken({
        sessionId: targetId,
        userId: activeUserId,
        participantName: activeUserName,
      });

      setRoomName(lk.room_name);
      if (lk.demo_mode || !lk.token || !lk.server_url || !lk.server_url.startsWith("wss://")) {
        setToken(null);
        setServerUrl(lk.server_url || "");
        setConfigError(
          "LiveKit Cloud credentials are not configured in .env yet (requires wss://<project>.livekit.cloud, LIVEKIT_API_KEY, and LIVEKIT_API_SECRET)."
        );
      } else {
        setToken(lk.token);
        setServerUrl(lk.server_url);
      }
    } catch (err) {
      const msg = err instanceof Error ? err.message : "Failed to initialize LiveKit interview";
      setConfigError(msg);
      showToast(msg);
    } finally {
      setLoading(false);
    }
  }, [initialSessionId, activeUserId, activeUserName, setLastSessionId, showToast]);

  useEffect(() => {
    void connectRoom();
  }, [connectRoom]);

  async function handleDisconnectAndReport() {
    if (!sessionId || evaluating) return;
    setEvaluating(true);
    setToken(null);
    try {
      await generateReport(sessionId);
      showToast("Evaluation report generated");
      router.push(`/report/${sessionId}`);
    } catch (err) {
      showToast(err instanceof Error ? err.message : "Failed to generate report");
      setEvaluating(false);
    }
  }

  return (
    <section className="max-w-6xl mx-auto px-4 sm:px-6 py-8 space-y-6 animate-fade-in-up">
      <div>
        <span className="inline-flex items-center px-2.5 py-0.5 rounded-full ob-pill text-[10px] font-medium uppercase tracking-[0.12em] text-zinc-400">
          LiveKit Voice Interview • Morgan-22b8
        </span>
        <h1 className="text-2xl font-semibold text-white tracking-tight mt-2">
          Voice Interview Session
        </h1>
      </div>

      {loading ? (
        <div className="ob-card rounded-2xl p-10 text-center space-y-3">
          <div className="w-12 h-12 mx-auto rounded-2xl hero-emblem flex items-center justify-center">
            <AudioWaveform className="w-5 h-5 text-white animate-pulse" />
          </div>
          <p className="text-xs text-zinc-400">Minting LiveKit room token for Morgan-22b8...</p>
        </div>
      ) : token && serverUrl ? (
        <LiveKitRoom
          token={token}
          serverUrl={serverUrl}
          connect={true}
          audio={true}
          video={false}
        >
          <LiveKitVoiceRoomInner
            sessionId={sessionId}
            session={session}
            onDisconnectAndReport={() => void handleDisconnectAndReport()}
            evaluating={evaluating}
          />
        </LiveKitRoom>
      ) : (
        <div className="ob-card rounded-2xl p-6 sm:p-8 space-y-5">
          <div className="flex items-start gap-4">
            <div className="w-11 h-11 rounded-xl hero-emblem flex items-center justify-center shrink-0">
              <AudioWaveform className="w-5 h-5 text-white" />
            </div>
            <div className="space-y-1.5">
              <h2 className="text-base font-semibold text-white">
                LiveKit Cloud Configuration Required
              </h2>
              <p className="text-xs text-zinc-400 leading-relaxed">
                {configError || "Waiting for LiveKit Cloud room token."}
              </p>
              {roomName && (
                <p className="text-[11px] font-mono-code text-zinc-500">
                  Target Room: {roomName} • Agent: Morgan-22b8
                </p>
              )}
            </div>
          </div>

          <div className="rounded-xl bg-black/80 border border-white/[0.08] p-4 font-mono-code text-xs text-zinc-300 space-y-1.5 overflow-x-auto">
            <div className="text-zinc-500"># 1. Save in root .env and agent/.env.local:</div>
            <div>LIVEKIT_URL=wss://your-project.livekit.cloud</div>
            <div>LIVEKIT_API_KEY=your-livekit-api-key</div>
            <div>LIVEKIT_API_SECRET=your-livekit-api-secret</div>
            <div className="text-zinc-500 pt-2"># 2. Run the Morgan-22b8 voice worker:</div>
            <div>cd agent && .venv/bin/python worker.py dev</div>
          </div>

          <div className="flex flex-wrap items-center gap-3">
            <button
              type="button"
              onClick={() => void connectRoom()}
              className="ob-btn px-5 py-2.5 rounded-full bg-white hover:bg-zinc-200 text-black text-xs font-semibold"
            >
              Retry LiveKit Connection
            </button>
            <Link
              href="/setup"
              className="ob-btn px-4 py-2.5 rounded-full ob-pill hover:bg-white/10 text-zinc-200 text-xs font-medium"
            >
              Back to Setup
            </Link>
          </div>
        </div>
      )}
    </section>
  );
}
