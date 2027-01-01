"""PreToolUse hook: keep agents inside app/ and away from the gates. Exit 2 blocks the call."""

import json
import os
import re
import sys
from pathlib import Path

HARNESS = (".claude", ".loop", "scripts", "Makefile", "CLAUDE.md")
PLATFORM = re.compile(
    r"^(dockerfile.*|.*\.dockerfile|containerfile.*|\.dockerignore|(docker-)?compose.*\.ya?ml)$",
    re.I,
)
TEST_DIRS = {"tests", "__tests__", "e2e"}
TEST_NAME = re.compile(r"^(test_.*\.py|.*_test\.py|conftest\.py|.*\.(test|spec)\.[jt]sx?)$")
DEVS = {"backend-dev", "frontend-dev"}
DESIGN = {"DESIGN.md", "PRODUCT.md", "design"}
# Only options may sit between `git` and `push`, so `git stash push` stays allowed.
SHIP_ONLY = re.compile(r"\bgit(\s+-\S+(\s+[^-\s]\S*)?)*\s+push\b|\bgh\s+(pr\s+merge|api)\b")


def check_path(raw: str, cwd: str, agent: str, app: Path) -> str | None:
    path = (Path(cwd) / raw).resolve()
    if not path.is_relative_to(app):
        return f"{path} is outside app/. Agents only work in app/."
    parts = path.relative_to(app).parts
    if not parts:
        return None
    if parts[0] in HARNESS:
        return f"{parts[0]} belongs to the loop harness. Agents must not change their own gates."
    if PLATFORM.match(path.name) or ".github" in parts:
        return f"{path.name} is platform work, which the repo owner writes by hand."
    if parts[0] == "specs" and agent != "planner":
        return "Only the planner writes specs. If the spec looks wrong, stop and say so."
    if parts[0] in DESIGN and agent != "ux-researcher":
        return "Only ux-researcher sets the design. Match the code to DESIGN.md, not the other way round."
    if agent in DEVS and (TEST_DIRS & set(parts[:-1]) or TEST_NAME.match(path.name)):
        return "Dev agents must not edit tests. If a test looks wrong, stop and say so."
    return None


def main() -> int:
    event = json.load(sys.stdin)
    tool_input = event["tool_input"]
    if event["tool_name"] == "Bash":
        hit = SHIP_ONLY.search(tool_input["command"])
        reason = "Only ./scripts/ship.sh may push or merge." if hit else None
    else:
        raw = tool_input.get("file_path") or tool_input["notebook_path"]
        app = Path(os.environ["CLAUDE_PROJECT_DIR"]).resolve()
        reason = check_path(raw, event["cwd"], event.get("agent_type", ""), app)
    if reason:
        print(reason, file=sys.stderr)
        return 2
    return 0


if __name__ == "__main__":
    try:
        sys.exit(main())
    except Exception as error:  # Any other exit code would let the call through.
        print(f"guard.py failed, blocking the call: {error!r}", file=sys.stderr)
        sys.exit(2)
