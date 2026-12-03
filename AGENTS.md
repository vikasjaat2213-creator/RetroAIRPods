# RetroPods Workspace Instructions

- **Windows CLI:** PowerShell execution policy blocks `npm.ps1`; always use `npm.cmd` / `npx.cmd`.
- **Secret Protection:** Never stage, commit, or push `.env`, `**/.env`, `*.db`, or real credentials. Always verify `git status` excludes secrets before pushing.
- **GitHub Sync (`origin main` -> `https://github.com/vikasjaat2213-creator/RetroAIRPods.git`):** Whenever you complete code, configuration, or documentation updates in this workspace upon the user's request and verify they build/pass tests cleanly, run `git status`, commit the changes cleanly, and push to `origin main` (or report clearly if GitHub sign-in/authentication is needed).
