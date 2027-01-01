"""Self-check for the hooks. Run with `make test-harness`."""

import json
import os
import subprocess
import sys
import tempfile
from pathlib import Path

HOOKS = Path(__file__).parent


def run(hook: str, app: Path, event: dict) -> int:
    env = {**os.environ, "CLAUDE_PROJECT_DIR": str(app)}
    data = json.dumps({"cwd": str(app), **event})
    return subprocess.run(
        [sys.executable, HOOKS / hook], input=data, env=env, text=True, capture_output=True
    ).returncode


def sh(app: Path, command: str) -> str:
    return subprocess.run(
        command, shell=True, cwd=app, check=True, capture_output=True, text=True
    ).stdout.strip()


def test_guard(app: Path) -> None:
    source, test = "services/cart/src/cart/api.py", "services/cart/tests/test_api.py"
    writes = [
        ("backend-dev", source, 0),
        ("backend-dev", str(app / source), 0),
        ("backend-dev", "../infra/x.yaml", 2),
        ("backend-dev", "services/../../x", 2),
        ("backend-dev", "/etc/x", 2),
        ("backend-dev", test, 2),
        ("test-author", test, 0),
        ("frontend-dev", "web/cart/src/Cart.tsx", 0),
        ("frontend-dev", "web/cart/src/Cart.test.tsx", 2),
        ("test-author", "web/cart/src/Cart.test.tsx", 0),
        ("backend-dev", "services/cart/Dockerfile", 2),
        ("backend-dev", "compose.yaml", 2),
        ("backend-dev", "services/cart/src/cart/composer.py", 0),
        ("planner", "specs/001-catalog.md", 0),
        ("backend-dev", "specs/001-catalog.md", 2),
        ("ux-researcher", "DESIGN.md", 0),
        ("frontend-dev", "DESIGN.md", 2),
        ("frontend-dev", "design/research.md", 2),
        ("planner", "scripts/ship.sh", 2),
        ("planner", ".claude/settings.json", 2),
        ("planner", ".loop/check.abc", 2),
    ]
    for agent, path, expected in writes:
        event = {"tool_name": "Write", "tool_input": {"file_path": path}, "agent_type": agent}
        assert run("guard.py", app, event) == expected, (agent, path)

    commands = [
        ("git push", 2),
        ("git -C .. push origin main", 2),
        ("git add . && git push", 2),
        ("gh pr merge 1", 2),
        ("gh api -X PUT repos/o/r/pulls/1/merge", 2),
        ("git stash push", 0),
        ("git commit -m 'feat: push notifications'", 0),
        ("./scripts/ship.sh 'feat: x' 001/1", 0),
    ]
    for command, expected in commands:
        event = {"tool_name": "Bash", "tool_input": {"command": command}}
        assert run("guard.py", app, event) == expected, command

    assert run("guard.py", app, {"tool_name": "Write", "tool_input": {}}) == 2, "must fail closed"


def test_record(app: Path) -> None:
    def review(message: str, **extra: object) -> int:
        event = {"hook_event_name": "SubagentStop", "agent_type": "reviewer-code"}
        return run("record_verdict.py", app, {**event, "last_assistant_message": message, **extra})

    def make_check(stdout: str, command: str = "make check") -> None:
        event = {"hook_event_name": "PostToolUse", "tool_input": {"command": command}}
        assert run("record_verdict.py", app, {**event, "tool_response": {"stdout": stdout}}) == 0

    def recorded(gate: str) -> str | None:
        path = app / ".loop" / f"{gate}.{sh(app, 'git rev-parse HEAD:./')}"
        return path.read_text().strip() if path.exists() else None

    assert review("Looks good") == 2
    assert review("Looks good", stop_hook_active=True) == 0
    assert recorded("reviewer-code") is None
    assert review("Fine.\n\n**VERDICT: PASS**") == 0
    assert recorded("reviewer-code") == "PASS"
    assert next((app / ".loop").glob("*.md")).read_text() == (
        f"<!-- {sh(app, 'git branch --show-current')} -->\nFine.\n\n**VERDICT: PASS**"
    )
    assert review("VERDICT: PASS\nVERDICT: FAIL") == 0
    assert recorded("reviewer-code") == "FAIL"

    make_check("CHECK PASSED", command="echo CHECK PASSED")
    make_check("tests failed")
    assert recorded("check") is None
    make_check("ok\nCHECK PASSED\n")
    assert recorded("check") == "PASS"

    (app / "code.py").write_text("x = 1\n")
    sh(app, "git add . && git commit -qm change")
    assert recorded("check") is None, "a code change must make results stale"
    (app / "code.py").write_text("x = 2\n")
    make_check("CHECK PASSED")
    assert recorded("check") is None, "uncommitted changes must not be recorded"


with tempfile.TemporaryDirectory() as tmp:
    app = (Path(tmp) / "app").resolve()
    app.mkdir()
    (app / ".gitignore").write_text(".loop/\n")
    sh(
        app,
        "git init -q .. && git config user.name t && git config user.email t@example.com"
        " && git config commit.gpgsign false && git add . && git commit -qm init",
    )
    test_guard(app)
    test_record(app)
print("hooks ok")
