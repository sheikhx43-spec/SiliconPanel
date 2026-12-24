---
title: Contribution Guidelines
---

# Silicon Panel — Contribution Guidelines

Thank you for your interest in contributing to **Silicon Panel**, developed and powered by **Silicon Empire Ltd** and authored by **Md Mainul Hasan**.

## Ways to Contribute

- **Testing & Bug Reports**:
  - Test the latest builds from the `main` or `beta` branch. If you encounter an issue, file a detailed bug report on [GitHub Issues](https://github.com/sheikhx43-spec/SiliconPanel/issues).
- **Code Review and Bug Fixes**:
  - Review the codebase and submit a pull request if you spot bugs, edge cases, or documentation typos.
- **New Features**:
  - Have a feature idea that improves Silicon Panel? Open an issue to discuss the design or submit a pull request with your implementation and tests. While our team reviews all reasonable contributions, complex features may be scheduled for a future milestone.
- **Documentation & Translations**:
  - Help improve guides, CLI documentation, or interface translations by opening a pull request or issue on [GitHub](https://github.com/sheikhx43-spec/SiliconPanel/issues).

## Development Guidelines

Additional technical setup details can be found in the [Development](/docs/contributing/development) documentation.

### Code Formatting and Comments

Please follow existing naming conventions and coding standards, and add clear comments where logic is non-obvious.

Run `npm install` from the root of the repository before committing changes so formatting and lint hooks run cleanly.

### Workflow and Branches

Development takes place across structured branches to keep releases predictable and stable:

| Branch    | Description |
| --------- | ----------- |
| `main`    | Active development snapshot for upcoming **Silicon Panel** features and fixes. |
| `beta`    | Pre-release testing branch for validating upcoming builds before promotion. |
| `release` | Stable production-ready release branch. |

### Creating a New Branch and Submitting Pull Requests

1. Fork the [`sheikhx43-spec/SiliconPanel`](https://github.com/sheikhx43-spec/SiliconPanel) repository under your GitHub account.
2. Clone your fork and ensure you are up to date with `main`.
3. Create a focused topic branch for your work.

### Branch Naming Convention

- **Prefix:** `feature/`, `fix/`, `refactor/`, `docs/`, or `test/`
- **Optional Issue ID:** GitHub issue number if applicable
- **Title:** concise kebab-case summary

Examples:
- `feature/12-custom-telemetry-widget`
- `fix/45-mail-quota-calculation`
- `refactor/panel-state-helpers`
- `test/login-validation`

### Squashing Commits

For small incremental commits on the same change (such as minor CSS or typo adjustments), please squash commits cleanly before merging so the repository history stays readable.

### Pull Request Review Process

- The **Silicon Panel** team will review your changes and verify automated tests and builds.
- If adjustments are requested, feedback will be posted directly on the pull request.
- Once approved, your contribution will be merged for inclusion in an upcoming **Silicon Panel** release.

All pull requests should include a concise title, a clear summary of the changes, and only commits relevant to the issue being addressed.

## Licensing Notice

**Silicon Panel** is licensed under the **GNU General Public License v3.0 (GPLv3)**. By submitting a contribution, you agree that your work will be licensed under GPLv3 alongside the project.

## Thank You

We appreciate every contribution—bug reports, documentation improvements, and code alike—that helps strengthen **Silicon Panel**.

Best regards,<br>
**Silicon Empire Ltd & Md Mainul Hasan** — Silicon Panel Team
