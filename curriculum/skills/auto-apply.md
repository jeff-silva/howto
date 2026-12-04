# Skill: Auto Apply

Takes the first job from `curriculum/output/jobs.md`, generates a tailored resume via `curriculum/00-action.md`, applies automatically (via any web form URL or email), and moves the job to `curriculum/output/jobs-applies.md` or `curriculum/output/jobs-error.md`.

## Prerequisites
- Chrome running in WSL2/Linux via `curriculum/bin/browser.sh` (`google-chrome &`) with remote debugging enabled (`chrome://inspect/#remote-debugging`).
- Base resume at `curriculum/01-curriculum.json` (including `meta.info` for personal defaults).
- Job queue at `curriculum/output/jobs.md`.

## Step-by-Step Workflow

1. **Load Profile & Pick First Job**
   - Read `curriculum/01-curriculum.json` completely (`basics`, `work`, `skills`, `languages`, `meta.info`).
   - Read `curriculum/output/jobs.md` and select the **first** job entry.
   - If the entry is a **WhatsApp** contact (`Whatsapp para ...`), do not apply — move it to `curriculum/output/jobs-error.md` with `Error: WhatsApp applications are not supported yet.`

2. **Tailor Resume (`curriculum/00-action.md`)**
   - If the job is a **URL**, open it via `/browser` and extract the full job description. If it is an **Email**, use the job details from `jobs.md` (or linked page if any).
   - Save the job description to `curriculum/02-position.md` and execute `curriculum/00-action.md` to generate `curriculum/output/jeferson-silva.pdf` and `curriculum/output/report.json`.

3. **Apply Automatically**
   - **Web Form (any URL — LinkedIn Easy Apply or external site):**
     - Fill all form fields using `01-curriculum.json` and `meta.info`, acting as an HR & ATS specialist to maximize adherence.
     - Upload `curriculum/output/jeferson-silva.pdf` when a resume upload is requested.
     - Ensure inputs trigger `input`, `change`, and `blur` events (or type directly) so form validation registers.
     - **Defaults:** Referral = `No` (unless specified); Current company = `"Não estou trabalhando no momento"` if the latest `work` `endDate` is in the past.
     - Pause to ask the user **only** for CAPTCHAs, login walls, or unknown personal questions; otherwise submit automatically (and click `"Not now"` on LinkedIn post-submit dialogs).
   - **Email (`Email para ...`):**
     - Open the email client (e.g., Gmail) in Chrome via `/browser`, compose a new email to the target address using `email_subject` and `email_body` from `curriculum/output/report.json`, attach `curriculum/output/jeferson-silva.pdf`, and send.

4. **Update Queue & Logs**
   - **On success:** Remove the processed job from `curriculum/output/jobs.md` and append it to `curriculum/output/jobs-applies.md` (with a blank line after each entry).
   - **On failure / unable to apply:** Remove the processed job from `curriculum/output/jobs.md` and append it to `curriculum/output/jobs-error.md` in this exact format:
     ```markdown
     Job description | info
     url/email/whatsapp
     Error: motivo do nao envio

     ```
