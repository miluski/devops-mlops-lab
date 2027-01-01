.PHONY: check autopilot test-harness

check:
	@./scripts/check.sh

autopilot:
	@./scripts/autopilot.sh

test-harness:
	@python3 .claude/hooks/test_hooks.py
	@./scripts/test_ship.sh
	@./scripts/test_add_skill.sh
	@./scripts/test_prs.sh
	@./scripts/test_autopilot.sh
