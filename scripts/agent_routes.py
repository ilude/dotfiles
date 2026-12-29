"""Home MCP routes share the operator CLI's SSH, Bitwarden and callback code."""

from __future__ import annotations

import importlib
import shutil
import subprocess

ask = importlib.import_module("ask-agent")


def routes(include_bots: bool = True) -> list[dict]:
    result = [
        {
            "id": "t3",
            "description": "Personal coding and research on t3-home in ~/.dotfiles.",
            "configured": bool(shutil.which("t3")),
            "limitations": "Use native T3 for other projects, model routing and steering.",
        },
        {
            "id": "hermes",
            "description": "Personal schedules, Telegram, homelab operations and session research.",
            "configured": bool(shutil.which("ssh")),
            "limitations": "Starts a separate Hermes run, not a continuation of a chat.",
        },
    ]
    if not include_bots:
        return result
    try:
        bots = ask.grok_bots()
    except (ask.AskError, OSError, ValueError, KeyError, subprocess.TimeoutExpired):
        return result + [{"id": "grok", "configured": False, "description": "Registry unavailable"}]
    for alias, (url, key) in sorted(bots.items()):
        result.append(
            {
                "id": f"grok:{alias}",
                "description": "Grok Bot webhook: " + alias,
                "configured": bool(url and key),
                "limitations": "Fresh run. Home callbacks may be restricted; check the bot chat "
                "before retrying. For 5800X-only replies use the local CLI.",
            }
        )
    return result


def health(agent: str) -> dict:
    """Probe transports without commissioning work."""
    if agent.startswith("grok:"):
        return next(
            (r for r in routes() if r["id"] == agent),
            {"configured": False, "detail": "No webhook configuration found"},
        )
    try:
        if agent == "t3":
            ask.run(["systemctl", "--user", "is-active", "t3code.service"], "", 5)
        elif agent == "hermes":
            ask.ssh(ask.HERMES, "test -x /usr/local/bin/hermes", "", 12)
        else:
            raise ValueError("Unknown agent")
    except ask.AskError:
        return {"agent": agent, "reachable": False}
    return {"agent": agent, "reachable": True}


def send(agent: str, message: str, timeout: int) -> dict:
    """One attempt. A timeout never proves the remote operation stopped."""
    try:
        if agent == "hermes":
            answer = ask.ask_hermes(message, timeout)
        elif agent == "t3":
            thread = ask.start_thread(
                "~/.dotfiles", message.strip().splitlines()[0][:80], message, timeout
            )
            link = thread.get("link") or thread.get("thread", {}).get("link")
            if not link:
                try:
                    info = ask.t3(["thread", "show", thread["threadId"]], "", 10)
                    link = info["thread"].get("link")
                except (ask.AskError, KeyError, ValueError):
                    pass  # A missing link does not invalidate the completed answer.
            return {
                "answer": thread["reply"],
                "thread_id": thread["threadId"],
                "link": link,
            }
        elif agent.startswith("grok:"):
            answer = ask.ask_grok(message, timeout, agent.split(":", 1)[1], None, None, ask.T3)
        else:
            raise ValueError("Unknown agent")
        return {"answer": answer}
    except ask.AskError as error:
        detail = str(error)
        if "not answered yet" in detail or "No answer within" in detail:
            return {"status": "timed_out", "detail": detail}
        return {"status": "failed", "detail": "Transport error. Check destination before retrying."}
