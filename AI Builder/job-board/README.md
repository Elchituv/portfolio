# Job Search Agents: Job Board — a multi-agent job hunt with a Hebrew tracking app

> Can a set of small, scheduled AI agents find relevant jobs, score them against my CVs and keep the whole application process in one place, so my time goes to applying and learning instead of reading ads?

![Claude](https://img.shields.io/badge/Agents-Claude-555555) ![Google Sheets](https://img.shields.io/badge/Data-Google%20Sheets-555555) ![JavaScript](https://img.shields.io/badge/App-JavaScript-555555) ![Cloudflare Workers](https://img.shields.io/badge/Hosting-Cloudflare%20Workers-555555)

**Status:** in progress. The agents run twice a day; the web app in this folder is the front end.

---

## The business question
Data jobs in Israel are posted in many places at once: WhatsApp and Telegram groups, Facebook groups, LinkedIn, job boards and company career pages. The same ad shows up five times, some ads are long dead ("ghost jobs"), and each real one still needs a match check against the CV, a tailored CV, a contact at the company and a follow-up date. Done by hand, that is hours a day of reading instead of applying.

The goal: one pipeline that collects, deduplicates, verifies and scores every ad, and one app where I see only what needs me today.

## How it works

```mermaid
flowchart LR
  subgraph Sources[Source agents]
    WA[WhatsApp groups]
    TG[Telegram channels]
    FB[Facebook groups]
    LI[LinkedIn via Apify]
    JB[Job boards and career pages]
  end
  Sources --> M[Manager agent<br/>dedupe, ghost-job check,<br/>1-100% match to CV]
  M -->|above the minimum| B[(Board)]
  M -->|below| SA[(Set aside)]
  B --> G[Gap Checker] --> T[Tutor<br/>sprint study plan]
  B --> N[Matching & Networking<br/>contacts per job]
  B --> R[Resume agent<br/>tailored CV] --> Q[QA agent]
  B --> I[Interview agent<br/>prep + reflection]
  B & SA & G & T & N & Q & I --> S[(Google Sheet)]
  S <--> APP[Job Board web app]
```

| Agent | What it does |
|---|---|
| Source agents | Read new posts since the previous run from each channel and drop them in an inbox, one row per ad |
| Manager | Merges duplicates, fills missing details, checks the ad is still live and not a ghost job, scores the match to each CV (1-100%) |
| Gap Checker | Ranks the 10 most important, realistic skill gaps across all ads, merging close ones, once a week |
| Tutor | Turns the gaps into at most 5 short sprints of 25-minute sessions, with a 10-minute "hard day" version of each |
| Matching & Networking | Finds people linked to each job (future colleagues, recruiters) and the best way to apply |
| Resume + QA | Tailors a CV per strong job without adding anything I haven't done, then checks it against the ad |
| Interview + Failures & Successes | Builds a prep plan once an interview is set, and records what worked and what to change |

The agents run on a schedule, morning and evening; the evening run adds only new jobs. Everything they produce lands in one Google Sheet, which acts as the system's database (one row per job in each tab).

## The web app (this folder)
A small static app, in Hebrew and right-to-left, that reads and writes that Sheet.

- **Board:** every job as a full-width strip, sorted by priority, match, stage, date or follow-up. The match bar is red up to 33%, orange to 66% and green above. The stage bar follows the Stages tab (by default: not sent, sent, phone, HR, test, professional, professional test, professional 2), marks interview and test stages, and one click moves a job to a stage. Removing a job asks for a reason in one click: inactive or not a fit removes it from every list, and a partial fit (with an optional note) lets the next review decide whether it joins the set-aside list.
- **Per-job contacts page:** the people found for that job, their role, one line about them, whether I've been in touch, and a link to their LinkedIn profile. Links to the job's and the company's LinkedIn pages sit on every strip.
- **Tailored CV inside each job:** the CV with the QA note, what changed after feedback, a box to write back about gaps, one-click approval when no change is needed, and a button that asks the next run to rebuild it.
- **Interviews and tests:** added by hand from a job (kind, date, stage) or by the agents, with the files and the post-interview review (what went well, what to improve, action plan).
- **Stages:** rename, mark, reorder, add and delete hiring stages; deleting a stage that still holds jobs first asks where they go.
- **Study plan:** the five most urgent gaps as topics, each split into short sprints. Every session has its material, a three-question quiz and a small match or order game, read from JSON in the Sheet. Passing the quiz marks the session done, and the topic's percent is written back; a number he sets by hand wins. Each gap links to its topic and shows the same bar.
- **Set aside, Skill gaps, Golden set:** a one-click "back to the Board" or removal with a reason, a ranked top 10 of gaps, and in-app rating, tags and notes for a golden set of jobs used to check the scoring.

**Two ways to reach the data, one code base.** Inside Claude, the app calls the Google Sheets connector. On its own site it signs in with Google (OAuth token in the browser, `spreadsheets` scope) and calls the Sheets REST API. Interview recordings and transcripts are uploaded from the site to a private Drive folder with the narrow `drive.file` scope, which only reaches files the app itself created, and the file link goes into the interview's row for the agents to analyse. No server, no database of its own.

**Safe writes.** The app writes only the cells the user clicks (a stage, a remove mark, a reply, a score) or a new row he adds, and a new row goes only into an empty row under the last one. Before each write it re-reads the row and checks that the company and role still match, so a run that reordered the Sheet in the meantime can't make it write into the wrong job. It never writes formula columns. Data from the Sheet is always escaped before it reaches the page.

## Data
- One Google Sheet, private to its owner. Tabs: Board, Stages, Set aside, Interviews, Tailored CVs, Contacts, Gaps, Study plan, Study material, Golden set, plus run logs.
- Columns are read by header name, so the agents can add columns without breaking the app; a feature whose column doesn't exist yet stays hidden.
- Each job gets a stable job ID from the agents, which joins the Board to its contacts and tailored CV even when rows move between runs.
- No data, IDs or personal details are in this repository. The Sheet ID and the OAuth client ID come from environment variables at build time.

## Evaluation
A **golden set** of about 20 varied jobs that I rate myself (1-100) in the app, before the system's score is shown. Comparing the two shows where the scoring drifts, and the QA agent re-checks a few jobs against it each run.

## Limitations
- Marks such as "remove" or "back to the Board" take effect at the next agent run, so up to half a day later.
- The Google access token lasts an hour; after that the app asks to sign in again.
- The agents can only read groups and sites that allow it; image-only posts are flagged rather than read.

## How to run
**Locally**
1. Copy `site/config.example.js` to `site/config.js` and fill in the Sheet ID and an OAuth web client ID.
2. In Google Cloud, add `http://localhost:3000` as an authorized JavaScript origin of that client, and enable the Google Sheets API.
3. `npx serve site` and open http://localhost:3000.

**Cloudflare (a Worker that serves static files)**
- Build command: `cd "AI Builder/job-board" && node build.mjs`
- Deploy command: `cd "AI Builder/job-board" && npx wrangler deploy --assets=site --name=job-board --compatibility-date=2026-12-30`
- Build variables: `SHEET_ID`, `GOOGLE_CLIENT_ID` (build-time variables, since `build.mjs` reads them while building)
- Add the `*.workers.dev` address (and any custom domain) as an authorized JavaScript origin of the OAuth client. Cloudflare Access can lock the site to one Google account as a second layer.

## Files
| File | Description |
|---|---|
| `site/index.html` | Page structure and tabs |
| `site/styles.css` | Light page, dark job strips, red/orange/green bars |
| `site/app.js` | Reading the Sheet, rendering each tab, safe cell writes, both data paths |
| `site/config.example.js` | Template for the two IDs |
| `site/_headers` | Content Security Policy and other headers, applied by Cloudflare |
| `site/.assetsignore` | Keeps the config template out of the deployed site |
| `build.mjs` | Writes `site/config.js` from environment variables at deploy time |

**Tools:** Claude (agents and scheduled runs), Apify, Google Sheets API, Google Identity Services, vanilla JavaScript, Cloudflare Workers.

[← Back](../README.md)
