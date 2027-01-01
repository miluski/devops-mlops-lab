"""Record gate results in .loop/<gate>.<tree>, keyed by the git tree of app/.

SubagentStop stores a reviewer's verdict; PostToolUse stores a passing `make check`.
Keying by tree makes a result stale as soon as app/ changes.
"""

import json
import os
import re
import subprocess
import sys
from pathlib import Path


def git(app: Path, *args: str) -> str:
    run = subprocess.run(["git", *args], cwd=app, check=True, capture_output=True, text=True)
    return run.stdout.strip()


def last_line(text: str) -> str:
    lines = text.strip().splitlines()
    return lines[-1].strip(" *`") if lines else ""


def main() -> int:
    event = json.load(sys.stdin)
    app = Path(os.environ["CLAUDE_PROJECT_DIR"]).resolve()

    if event["hook_event_name"] == "PostToolUse":
        if event["tool_input"]["command"].strip() != "make check":
            return 0
        response = event["tool_response"]
        if Path(event["cwd"]).resolve() != app or not isinstance(response, dict):
            return 0
        if last_line(response.get("stdout", "")) != "CHECK PASSED":
            return 0
        gate, result = "check", "PASS"
    else:
        gate = event["agent_type"]
        match = re.fullmatch(r"VERDICT: (PASS|FAIL)", last_line(event.get("last_assistant_message") or ""))
        if not match:
            if event.get("stop_hook_active"):
                return 0
            print("End with exactly `VERDICT: PASS` or `VERDICT: FAIL` on the last line.", file=sys.stderr)
            return 2
        result = match[1]

    if git(app, "status", "--porcelain", "."):
        # Uncommitted changes are not in the tree hash, so the result would be recorded for the wrong code.
        print(f"{gate}: not recorded, app/ has uncommitted changes.", file=sys.stderr)
        return 0
    loop = app / ".loop"
    loop.mkdir(exist_ok=True)
    record = f"{gate}.{git(app, 'rev-parse', 'HEAD:./')}"
    (loop / record).write_text(result + "\n")
    if gate != "check":
        # ship.sh posts it on the PR of the branch named in the first line.
        branch = git(app, "branch", "--show-current")
        (loop / f"{record}.md").write_text(f"<!-- {branch} -->\n{event['last_assistant_message']}")
    return 0


if __name__ == "__main__":
    sys.exit(main())
