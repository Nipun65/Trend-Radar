# Trend Radar

Social research dashboard: search a topic on Reddit, YouTube and TikTok and get pain points, audience insights, content and product ideas.

## Features
- Overview with AI summary, sentiment and platform charts
- Ranked pain points, each linked to real comments, with one-click PRD drafts
- Trend explorer with filters and sorting
- Audience questions and comment search
- Content studio: ideas, video hooks and one-click scripts
- 7-day content calendar (CSV export)
- Creator discovery
- Ask questions about your research
- Saved history, side-by-side comparison, Markdown export

## Stack
Next.js, React, TypeScript, Node.js API routes, Monid social API, Gemini

## Run
```bash
npm install
cp .env.example .env.local   # add both keys
npm run dev
```
Monid key: app.monid.ai. Gemini key: aistudio.google.com.

## Design notes
- Only free Monid routes can be called. Calls run one at a time, 3 seconds apart, and successful results are saved in `.cache/` for 48 hours. Temporary failures (rate limit, server error, timeout) are retried automatically while the tab is open, up to 6 times. Permanent ones (such as a deleted post) are skipped and the next post is used.
- AI pain points must cite real comment IDs, otherwise they are dropped.
- Each visitor gets 20 searches and 30 AI actions an hour. This is in memory, so use a shared store on serverless hosts.
- A full search takes up to 12 calls (free tier: 50/hour, 200/day).
