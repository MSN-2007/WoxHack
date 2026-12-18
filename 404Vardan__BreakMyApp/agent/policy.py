"""Scope and budget enforcement. The agent never leaves the allowed hosts and stops when a budget runs out."""
from __future__ import annotations

import ipaddress
import os
import re
import socket
import time
from urllib.parse import urlparse

from .config import Config

# Paths the agent never visits unless a mission explicitly includes them.
SKIP_PATHS = re.compile(r"/(logout|log-out|signout|sign-out|delete|remove|admin|__demo)(/|$|\?)", re.I)


def public_host(host: str) -> bool:
    """True if every address the host resolves to is on the public internet.

    Used when the lab runs as a hosted service (BMA_HOSTED=1): ticking "I own this app" may add a
    public site, never a private, loopback or cloud-internal address.
    """
    try:
        infos = socket.getaddrinfo(host, None)
    except OSError:
        return False
    for info in infos:
        ip = ipaddress.ip_address(info[4][0])
        if not ip.is_global:
            return False
    return bool(infos)


class BudgetExceeded(Exception):
    pass


class Policy:
    def __init__(self, config: Config, target_url: str, owner_confirmed: bool):
        self.config = config
        self.hosts = set(config.allowlist)
        target_host = urlparse(target_url).hostname
        hosted = os.getenv("BMA_HOSTED") == "1"
        if owner_confirmed and target_host and target_host not in self.hosts:
            if not hosted or public_host(target_host):
                self.hosts.add(target_host)
        self.target_allowed = target_host in self.hosts
        self.local_port = None
        if hosted:
            # Hosted: the only local app the agent may ever touch is DemoKart, never the backend itself.
            self.local_port = int(os.getenv("BMA_DEMO_PORT", "8000"))
            if target_host in ("127.0.0.1", "localhost"):
                self.target_allowed = self.target_allowed and (urlparse(target_url).port or 80) == self.local_port
        self.actions = 0
        self.started = time.monotonic()
        self.blocked: list[dict] = []

    def allows(self, url: str) -> bool:
        parts = urlparse(url)
        if parts.scheme in ("data", "blob", "about", "javascript"):
            return True
        if self.local_port and parts.hostname in ("127.0.0.1", "localhost") and (parts.port or 80) != self.local_port:
            return False
        return parts.hostname in self.hosts

    def skip_path(self, path: str) -> bool:
        return bool(SKIP_PATHS.search(path))

    def charge(self, n: int = 1) -> None:
        self.actions += n
        if self.actions > self.config.max_actions:
            raise BudgetExceeded(f"action budget of {self.config.max_actions} used up")
        self.check_time()

    def check_time(self) -> None:
        if self.elapsed > self.config.max_seconds:
            raise BudgetExceeded(f"time budget of {self.config.max_seconds}s used up")

    @property
    def elapsed(self) -> float:
        return time.monotonic() - self.started
