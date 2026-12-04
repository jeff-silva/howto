# Skill: Job Search Orchestrator (`job_search_00`)

Single entry point for the automated job hunting pipeline. Decides whether to apply for a pending job or search for new jobs.

## Prerequisites
- SQLite database at `curriculum/database.db` (managed via `curriculum/skills/database/job_search.md`).
- Chrome running via `curriculum/bin/browser.sh` (`google-chrome &`) with remote debugging enabled (`chrome://inspect/#remote-debugging`).

## Step-by-Step Workflow

1. **Check Pending Queue**
   - Query `curriculum/database.db`:
     ```sql
     SELECT COUNT(*) FROM job_search WHERE status = 'pending';
     ```
2. **Route Action**
   - **If `count > 0`:** Execute `curriculum/skills/job_search_apply.md` to apply for the next pending job.
   - **If `count == 0`:** Execute `curriculum/skills/job_search_find.md` to search for new matching jobs and populate `job_search`.
