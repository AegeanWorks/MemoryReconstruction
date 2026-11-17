# Project Guidelines

Rules for this project only, written by people or AI agents. They add to AIKit's principles and
rank below them: a guideline never overrides a principle (PRINCIPLE-000 R6, PRINCIPLE-001 R4).
Add one with `python aikit.py guideline <name> "<rule>" --source <user|ADR-NNN|person>`, or by
hand as one line below in the form `- **G-NNN** (source): rule`; IDs are never reused.

Persisted state carries a format version. A loader refuses a version it does not support,
without modifying or quarantining that file; older versions migrate when a migration exists.

## Rules
- **G-001** (user): Do not ask a human for UI review; an agent reviews the running UI and records itself as reviewer.
- **G-002** (user): Landscape only: the game is never designed, laid out or tested for portrait phones. In portrait it shows a rotate-your-device screen and pauses; no portrait layout work.
- **G-003** (user): Desktop and landscape only: the game is intended for desktop and landscape screens. Phone and portrait layouts are not a design target; review UI at desktop sizes and landscape, and do not spend work on phone-specific polish.
