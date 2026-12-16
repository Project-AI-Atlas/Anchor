# Anchor — Executive AI Infrastructure Solutioning (Project AI-Atlas)

Zero-Data Progressive Web App hosted on GitHub Pages at:
`https://project-ai-atlas.github.io/Anchor/`

All confidential master pricing, engineering playbooks, and customer deals reside exclusively in a restricted Google Drive vault enforced by Google OAuth (Testing Mode) and Drive ACLs.

## Milestone 1 Setup (Browser-Only)
1. Upload all files from `anchor-m1-repo.zip` to the `main` branch of `Project-AI-Atlas/Anchor`.
2. In GitHub: **Settings → Pages → Build and deployment → Source → GitHub Actions**.
3. Open `public/anchor-config.json` in the GitHub web editor and paste your 4 non-secret IDs:
   - `googleClientId` (from Google Cloud OAuth Client, Origin: `https://project-ai-atlas.github.io`)
   - `catalogFileId`
   - `playbooksFolderId`
   - `dealsFolderId`
4. Commit the edit. GitHub Actions will typecheck, run Vitest tests, build, and deploy to GitHub Pages automatically.
