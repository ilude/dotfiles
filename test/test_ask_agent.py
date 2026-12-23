import importlib.util
import json
import subprocess
from pathlib import Path

import pytest

SPEC = importlib.util.spec_from_file_location(
    "ask_agent", Path(__file__).resolve().parents[1] / "scripts" / "ask-agent.py"
)
ask_agent = importlib.util.module_from_spec(SPEC)
SPEC.loader.exec_module(ask_agent)


def test_finds_only_the_matching_answer_posted_to_the_thread():
    thread = {
        "messages": [
            {"role": "user", "text": "GROK-RESULT other\nwrong"},
            {"role": "assistant", "text": "GROK-RESULT abc123\nan agent quoting it"},
            {"role": "user", "text": "GROK-RESULT abc123\nThe answer.\nMore."},
        ]
    }
    assert ask_agent.find_result(thread, "abc123") == "The answer.\nMore."
    assert ask_agent.find_result(thread, "missing") is None


def test_hermes_gets_the_task_on_stdin_and_the_session_line_is_dropped(monkeypatch):
    seen = {}

    def fake_run(command, **kwargs):
        seen.update(command=command, task=kwargs["input"])
        return subprocess.CompletedProcess(command, 0, "session_id: 2026_x\nDone.\n", "")

    monkeypatch.setattr(ask_agent.subprocess, "run", fake_run)
    task = 'it\'s "quoted" $HOME `x`\n-second line'
    assert ask_agent.ask_hermes(task, 5) == "Done."
    assert seen["task"] == task
    assert not any("quoted" in part for part in seen["command"])


def test_a_timeout_warns_against_sending_the_task_again(monkeypatch):
    def slow(command, **kwargs):
        raise subprocess.TimeoutExpired(command, kwargs["timeout"])

    monkeypatch.setattr(ask_agent.subprocess, "run", slow)
    with pytest.raises(ask_agent.AskError, match="may still be running"):
        ask_agent.ask_hermes("task", 1)


def test_an_unfinished_t3_thread_is_an_error(monkeypatch):
    reply = json.dumps({"threadId": "t", "status": "failed", "reply": None})
    monkeypatch.setattr(ask_agent, "run", lambda *_: reply)
    with pytest.raises(ask_agent.AskError, match="t is failed"):
        ask_agent.start_thread("~/x", "title", "task", 5)
