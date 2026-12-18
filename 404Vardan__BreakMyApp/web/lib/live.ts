"use client";

import { useEffect, useRef, useState } from "react";
import { API, type LiveEvent } from "./api";
import { isRecorded, replayEvents } from "./recorded";

/**
 * Subscribes to a mission's live events. The browser's EventSource reconnects on its own and
 * sends Last-Event-ID, so the backend resends anything missed. Closes when the page is hidden.
 */
export function useLiveEvents(missionId: string | null, onEvent: (e: LiveEvent) => void) {
  const handler = useRef(onEvent);
  const [connected, setConnected] = useState(false);
  useEffect(() => {
    handler.current = onEvent;
  });
  useEffect(() => {
    if (!missionId) return;
    if (isRecorded()) {
      // recorded run: play the real events back instead of listening to a live backend
      const ready = setTimeout(() => setConnected(true), 0);
      const stop = replayEvents((e) => handler.current(e));
      return () => {
        clearTimeout(ready);
        stop();
        setConnected(false);
      };
    }
    const source = new EventSource(`${API}/api/missions/${missionId}/events`);
    const receive = (msg: MessageEvent) => {
      try {
        const data = JSON.parse(msg.data);
        handler.current({ id: Number(msg.lastEventId) || 0, type: data.type, seq: data.seq, payload: data.payload ?? {}, at: data.at });
      } catch {
        /* ignore keep-alive noise */
      }
    };
    const types = ["mission.state", "scout.node", "scout.edge", "scout.node.status", "step", "frame", "attack.start",
      "suspect", "verify.start", "verify", "bug.confirmed", "bug.suspected", "bug.discarded", "health", "retest.start",
      "retest", "retest.result", "retest.completed", "retest.failed", "retest.saved", "mission.done", "scoreboard", "promise.found", "lab.result",
      "automation_error", "environment_issue"];
    types.forEach((t) => source.addEventListener(t, receive));
    source.onopen = () => setConnected(true);
    source.onerror = () => setConnected(false);
    return () => {
      source.close();
      setConnected(false);
    };
  }, [missionId]);
  return connected;
}
