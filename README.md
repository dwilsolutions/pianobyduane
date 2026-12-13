# PianoByDuane

Song-first piano practice: add a song from YouTube, check its chord chart by ear, then learn it one section at a time.

- Web app: React + TypeScript + Vite + Tailwind (`src/`)
- Data: Supabase (tables in `supabase/migrations/0005_song_first.sql`, run once in the Supabase SQL Editor)
- Chart drafting: Netlify Edge Function (`netlify/edge-functions/api.ts`) calling the Claude API with `ANTHROPIC_API_KEY` set in Netlify
- Deploy: Netlify builds from this repository on every push

Commands: `npm install`, `npm run dev`, `npm test`, `npm run build`.
