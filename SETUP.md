# Put your new profile live (about 5 minutes)

This replaces your current profile README (keep a copy of it if you want it).

1. Copy everything in this folder into your profile repo `anurag0x/anurag0x`
   (including the hidden `.github` folder and `.gitignore`).
2. From the repo folder:
       git add .
       git commit -m "New profile README"
       git push
3. Open the repo on GitHub > Actions > "Profile cards". It starts by itself after the push
   (if not, click "Run workflow"). When it goes green, the "Sample data" labels are gone
   and the stats, languages and streak show your real numbers.
   - If it fails when pushing: Settings > Actions > General > Workflow permissions >
     "Read and write permissions", save, run again.
   - Numbers low? Only public work counts unless you turn on "private contributions"
     in Contribution settings above your graph.

Change your details later: edit only `profile/config.json` and push. The cards redraw.
Run `git pull` before editing, because the daily update adds its own commits.
Preview locally: `npm ci && node profile/render.mjs`, then open profile/preview/index.html.
Best viewed in GitHub dark mode (Settings > Appearance).
