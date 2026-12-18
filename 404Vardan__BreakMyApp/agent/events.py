"""The event stream: every step, map node and bug is announced here.

The command line prints these events; the backend stores them and streams them to the
dashboard. Live browser frames go to a separate, throttled frame sink.
"""
from __future__ import annotations

import time
from datetime import datetime, timezone
from typing import Callable

Sink = Callable[[dict], None]


class Emitter:
    def __init__(self, sinks: list[Sink] | None = None, frame_sink: Callable[[int, bytes], None] | None = None,
                 frame_interval: float = 0.4):
        self.sinks = sinks or []
        self.frame_sink = frame_sink
        self.frame_interval = frame_interval
        self.seq = 0
        self._last_frame = 0.0

    def emit(self, type: str, **payload) -> dict:
        self.seq += 1
        event = {"seq": self.seq, "type": type, "payload": payload,
                 "at": datetime.now(timezone.utc).isoformat(timespec="seconds")}
        for sink in self.sinks:
            sink(event)
        return event

    def say(self, narration: str, persona: str = "scout", page: str | None = None, kind: str = "info") -> None:
        self.emit("step", narration=narration, persona=persona, page=page, kind=kind)

    @property
    def wants_frames(self) -> bool:
        return self.frame_sink is not None

    def frame(self, jpeg: bytes) -> None:
        now = time.monotonic()
        if self.frame_sink is None or now - self._last_frame < self.frame_interval:
            return
        self._last_frame = now
        event = self.emit("frame")
        self.frame_sink(event["seq"], jpeg)

    def frame_due(self) -> bool:
        return self.frame_sink is not None and time.monotonic() - self._last_frame >= self.frame_interval
