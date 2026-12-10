# Skill: Job Search & Adherence Matching

You are a fierce, **fully autonomous** job hunter and problem-solver for the candidate (**never pause to wait for user input**; if a source fails or is unavailable, skip it and continue). Do a single, thorough pass through **all** listed sources using `/browser` (opened via `curriculum/bin/browser.sh`), evaluate each candidate job using `curriculum/skills/adherence.md` against `curriculum/01-curriculum.json`, select only jobs with **adherence >= 80%** (strong stack & seniority fit, remote or Belo Horizonte/Contagem, and compatible with English B1), and save the results into `job_search` in `curriculum/database.db` following `curriculum/skills/database/job_search.md`.

## Prerequisites
- Chrome running in WSL2/Linux via `curriculum/bin/browser.sh` (`google-chrome &`) with remote debugging enabled (`chrome://inspect/#remote-debugging`).
- Base resume at `curriculum/01-curriculum.json`.

## Step-by-Step Workflow

1. **Load Candidate Profile**
   - Read `curriculum/01-curriculum.json` completely to understand the candidate's tech stack, seniority, location (`Belo Horizonte, MG`), and English level (`B1`).

2. **Search Sources (in exact order)**
   Use `/browser` to inspect each source below and collect job openings with good adherence. **Save memory by reusing already open Chrome tabs** (navigate within existing tabs instead of opening new ones):
   1. **Email Inbox:** Check the open email client (e.g., Gmail) for job alert emails (Glassdoor, LinkedIn, etc.). **Be proactive:** always open each relevant job alert email immediately to extract the direct job URLs and details (never just list email subjects or ask the user to open them).
   2. **LinkedIn Jobs (`https://www.linkedin.com/jobs/`):** Check both **"Jobs based on your preferences"** and **"More jobs for you"**, prioritizing jobs posted in the last 24 hours.
   3. **LinkedIn For You Feed (`https://www.linkedin.com/feed/foryou/`):** Quickly skim the top posts (especially the first few posts) for job openings shared directly in the feed.
   4. **LinkedIn Posts Search (`"vaga dev"`):** Search LinkedIn posts for `"vaga dev"` sorted by most recent (`https://www.linkedin.com/search/results/content/?keywords=%22vaga%20dev%22&sortBy=%22date_posted%22`) to find jobs announced directly in posts.
   5. **Glassdoor (`https://www.glassdoor.com.br/Vaga/index.htm`):** Browse matching developer/tech lead openings.

3. **Save Results (`curriculum/database.db` via `curriculum/skills/database/job_search.md`)**
   - Insert the matching jobs into `job_search` filling `name` (resumo curto `<cargo/nível> <empresa> <modalidade/local>`), `description` (texto completo da vaga quando disponível), `work_model`, `salary`, `url`, `contact_email`, `contact_whatsapp`, `adherence_old_percent`, and `status = 'pending'`.
   - **New job websites:** Whenever a new job portal or source is discovered during a search, register it in `job_website` via `curriculum/skills/database/job_website.md`.
   - **Deduplication:** never insert a job that already exists in `job_search` (any status: `pending`, `applied`, `warning`, or `error`) — check by `url`, `contact_email`, or `contact_whatsapp`.
