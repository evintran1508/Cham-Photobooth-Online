# Project Agent Instructions

## Git Workflow

- After completing any requested edit in this repository, run the relevant verification checks (`npm run lint`, `npm run build`, `npm test` when applicable).
- Once verification passes, commit the modified files directly on the `main` branch with a clear commit message and push directly to `origin main`.
- Do not create feature branches or pull requests unless explicitly requested.

## Push Safeguards

- Confirm the active branch is `main` before committing and pushing.
- Never force-push (`git push --force`) or overwrite remote history.
- Never stage secrets, `.env` files, or unrelated untracked files.
- If verification fails or `git push` is rejected because `origin/main` has diverged, stop and report the error instead of pushing.
