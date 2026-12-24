# Pennine Retirement Planner

A client-side UK retirement financial modelling app (React + Vite PWA). All calculations, drafts, and saved plans run strictly inside your browser with zero backend required.

## Deploying to GitHub Pages

This repository is pre-configured with relative asset paths (`base: './'`), a `.nojekyll` file, and a GitHub Actions deployment workflow (`.github/workflows/deploy-pages.yml`).

1. Push this repository to GitHub (default branch `main`).
2. In your GitHub repository, open **Settings → Pages**.
3. Under **Build and deployment → Source**, choose **GitHub Actions**.
4. Push a commit to `main` (or run **Actions → Deploy to GitHub Pages → Run workflow**).

GitHub Pages will build the static site into `dist/` and publish it automatically.

## Local Development

```bash
npm install
npm run dev      # Start local dev server
npm run lint     # Type-check with TypeScript
npm run build    # Build static site into dist/
npm run preview  # Preview the production build locally
```

## Backups & Data Storage

Saved plans and in-progress drafts are stored in your browser's local storage for the exact site URL. Use **Export** / **Import backup** inside the app to keep JSON backups or move plans between devices.
