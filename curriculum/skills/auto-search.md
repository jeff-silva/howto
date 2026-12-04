# Skill: Job Search & Adherence Matching

You are a fierce job hunter for the candidate. Do a single, thorough pass through **all** listed sources using `/browser` (opened via `curriculum/bin/browser.sh`), evaluate each candidate job using `curriculum/skills/adherence.md` against `curriculum/01-curriculum.json`, select only jobs with **adherence >= 80%** (strong stack & seniority fit, remote or Belo Horizonte/Contagem, and compatible with English B1), and save the results to `curriculum/output/jobs.md`.

## Prerequisites
- Chrome running in WSL2/Linux via `curriculum/bin/browser.sh` (`google-chrome &`) with remote debugging enabled (`chrome://inspect/#remote-debugging`).
- Base resume at `curriculum/01-curriculum.json`.

## Step-by-Step Workflow

1. **Load Candidate Profile**
   - Read `curriculum/01-curriculum.json` completely to understand the candidate's tech stack, seniority, location (`Belo Horizonte, MG`), and English level (`B1`).

2. **Search Sources (in exact order)**
   Use `/browser` to inspect each source below and collect job openings with good adherence. **Save memory by reusing already open Chrome tabs** (navigate within existing tabs instead of opening new ones):
   1. **Email Inbox:** Check the open email client (e.g., Gmail) for job alert emails (Glassdoor, LinkedIn, etc.).
   2. **LinkedIn Jobs (`https://www.linkedin.com/jobs/`):** Check both **"Jobs based on your preferences"** and **"More jobs for you"**, prioritizing jobs posted in the last 24 hours.
   3. **LinkedIn For You Feed (`https://www.linkedin.com/feed/foryou/`):** Quickly skim the top posts (especially the first few posts) for job openings shared directly in the feed.
   4. **LinkedIn Posts Search (`"vaga dev"`):** Search LinkedIn posts for `"vaga dev"` sorted by most recent (`https://www.linkedin.com/search/results/content/?keywords=%22vaga%20dev%22&sortBy=%22date_posted%22`) to find jobs announced directly in posts.
   5. **Glassdoor (`https://www.glassdoor.com.br/Vaga/index.htm`):** Browse matching developer/tech lead openings.
   6. **Google Jobs:** Open `https://www.google.com/search?num=10&newwindow=1&sca_esv=f4d741dad6024c23&hl=en-BR&sxsrf=AKL5yDiPGC7K1n4aUU4u-OL8HwjQF_e8Aw:1796346174351&q=vaga+dev+since+yesterday&uds=AE2AFgbf06ZzDvczg9XBG5Z3qflXhZj2OPRv2_P62nwm5MYwoxqbHKXXvZ83IJhA8haQihOBKlhmcFRbdcvjEulF1DW_tEsDSH3PldVFtI0qCkqHa9bOviGX4lKi_vmmZOfh5wf_cEvuCKiixRlykLgoJ-aBSySsGFbYPGSLKPkyh7i54veoQEp3V6W9DxXxBmuy8WGVT3TjpcCdpKIbbB_OVkCChHWeBdrRz8neOTTRjJaONG9gd3tQtZjII3fpHUFTrGiPNxB20mkkBqfn1yJhvZfO7znmZMez1UnzmXU5xeyzlkWKFN5PoILyuWAy0kaMLoOPy5AlWbiZUPGImw_fPeU8z8peYA&udm=8&sa=X&ved=2ahUKEwj2ivb8xriYAxXfLLkGHcw1H_wQkbEKegQIJhAC&jbr=sep:0` and collect matching jobs since yesterday.

3. **Save Results (`curriculum/output/jobs.md`)**
   - **Append** the matching jobs to `curriculum/output/jobs.md` (never overwrite or delete existing entries). **Deduplication:** never insert a job that already exists in `jobs.md`, `jobs-applies.md`, or `jobs-error.md` — check by matching **URL** or **Email/WhatsApp + Description** before appending. Use this exact format, with a blank line after each entry for readability:
     ```markdown
     Descrição da vaga | Presencial/remoto | R$ 9000,00 (salário)
     https://vaga.com/url-da-vaga

     ```
   - Omit any field that is not available (work model or salary), e.g.:
     - `Descrição da vaga | Presencial/remoto`
     - `Descrição da vaga | R$ 9000,00 (salário)`
     - `Descrição da vaga`
   - If the job has no URL but provides an email or WhatsApp contact instead, put that on the second line:
     - `Email para manoel@gmail.com`
     - `Whatsapp para (31) 98765-4321`
