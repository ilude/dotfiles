"""Home MCP routes share the operator CLI's SSH, Bitwarden and callback code."""

from __future__ import annotations

import importlib
import shutil
import subprocess

ask = importlib.import_module("ask-agent")

COUNCIL = """The owner explicitly requests a council. You are the T3 Pi orchestrator.
Follow pi/profiles/default/docs/subagents.md (model routing and Councils) and
pi/profiles/default/agents/council.md. Use t3_delegate_role with agent=council.
Handle the external Opus seat as the parent. No edits, deployment or recursive
agent-comms handoff. Keep the same brief and evidence across independent seats.
Use foreground coordination and rejoin outstanding work with t3_role_control
when no independent work remains. The requesting MCP client needs the synthesis
in this turn and cannot receive later T3 notifications. Report actual seats,
rebuttal, dissent, gaps and recommendation. Never substitute a generic panel.
Start your final answer with COUNCIL COMPLETE only after the required rounds,
COUNCIL PARTIAL for missing coverage, or COUNCIL BLOCKED for a failed launch.

Owner's brief:
"""


def routes(include_bots: bool = True) -> list[dict]:
    result = [
        {
            "id": "t3",
            "description": "Personal coding and research on t3-home in ~/.dotfiles.",
            "configured": bool(shutil.which("t3")),
            "limitations": "Use native T3 for other projects, model routing and steering.",
        },
        {
            "id": "council",
            "description": "Remote personal councils from Hermes or Grok Bot. T3 clients use "
            "their own local Pi orchestrator instead. Never forward local work here.",
            "configured": bool(shutil.which("t3")),
            "limitations": "No local checkout context. Report partial or blocked seats.",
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
        if agent in ("t3", "council"):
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
        elif agent in ("t3", "council"):
            if agent == "council":
                thread = ask.start_thread(
                    "~/.dotfiles",
                    "Council - " + message.strip().splitlines()[0][:65],
                    COUNCIL + message,
                    timeout,
                    "pi",
                    "openai-codex/gpt-6.3-astra",
                    ["thinking=low"],
                )
            else:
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
            result = {
                "answer": thread["reply"],
                "thread_id": thread["threadId"],
                "link": link,
            }
            if agent == "council":
                result["status"] = next(
                    (
                        status
                        for label, status in (
                            ("COMPLETE", "completed"),
                            ("PARTIAL", "partial"),
                            ("BLOCKED", "blocked"),
                        )
                        if thread["reply"].strip().startswith("COUNCIL " + label)
                    ),
                    "unconfirmed",
                )
            return result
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
