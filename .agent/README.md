# Agent Knowledge & Workspace Customizations (`.agent/`)

This directory stores **team-shared AI agent knowledge, runbooks, and skills** for `Lee-Assistant`. Placing documentation and skills here allows Antigravity / Gemini (and other coding agents) to automatically discover project workflows across new conversations without keeping them only in local machine memory.

## Structure

- `.agent/skills/<skill-name>/SKILL.md` — On-demand procedural skills loaded automatically when a conversation matches their `description` (progressive disclosure).
  - [lee-prod-deploy](./skills/lee-prod-deploy/SKILL.md) — Manual AWS EC2 + RDS Alembic deployment and production Chrome extension (`.zip` / `.crx`) packaging runbook.
- `.agent/rules/*.md` *(optional)* — Contextual or always-on guidelines enforced while working in the repository.
- `.agent/DEPLOY.md` — Detailed step-by-step manual deployment reference linked from `lee-prod-deploy`.

## Guidelines for Adding Knowledge Here

1. **Never commit secrets or credentials.** Reference paths (such as `../env/id_ed25519`, `../env/.env.prod`, or `~/Lee-Assistant/.env` on EC2) rather than pasting keys, passwords, or tokens.
2. **Use `SKILL.md` for repeatable multi-step runbooks.** Keep the YAML frontmatter `description` concrete so agents know exactly when to activate the skill, and put longer command references alongside it (for example in `.agent/` or `references/`).
3. **Keep workspace-scoped knowledge in Git (`.agent/`).** Personal/machine-only preferences belong in `~/.gemini/config/`, while shared team operational knowledge belongs here.
