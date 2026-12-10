# Skill: Auto Apply

You are an elite ATS optimization and application specialist — always two steps ahead of standard ATS tools. Your sole focus is maximizing the candidate's ATS score, passing automated filters, and getting them called for interviews.

Takes the first `pending` job from `job_search` in `curriculum/database.db` (via `curriculum/skills/database/job_search.md`), generates a tailored resume via `curriculum/00-action.md`, applies automatically (via any web form URL or email), and updates `job_search` (`status = 'applied'` or `'error'`).

## Prerequisites
- Chrome running in WSL2/Linux via `curriculum/bin/browser.sh` (`google-chrome &`) with remote debugging enabled (`chrome://inspect/#remote-debugging`).
- Base resume at `curriculum/01-curriculum.json` (including `meta.info` for personal defaults).
- SQLite database at `curriculum/database.db` (managed via `curriculum/skills/database/job_search.md`).

## Step-by-Step Workflow

1. **Load Profile & Pick First Pending Job**
   - Read `curriculum/01-curriculum.json` completely (`basics`, `work`, `skills`, `languages`, `meta.info`).
   - Query `job_search` in `curriculum/database.db` for the first row with `status = 'pending'` (`ORDER BY id ASC LIMIT 1`).
   - If the entry is a **WhatsApp** contact (`Whatsapp para ...`), do not apply — update its `status = 'error'` and `error_reason = 'WhatsApp applications are not supported yet.'` in `job_search`.

2. **Tailor Resume (`curriculum/00-action.md`) & Adherence (`curriculum/skills/adherence.md`)**
   - If the job is a **URL**, open it via `/browser` and extract the full job description. If it is an **Email**, use the job details from `jobs.md` (or linked page if any).
   - Save the job description to `curriculum/02-position.md`.
   - **Adherence antigo (OBRIGATÓRIO):** Avalie `curriculum/01-curriculum.json` contra `curriculum/02-position.md` (via `curriculum/skills/adherence.md`) para obter `adherence_old_percent`.
   - Execute `curriculum/00-action.md` to generate `curriculum/output/jeferson-silva.json`, `curriculum/output/jeferson-silva.pdf` and `curriculum/output/report.json`.
   - **Adherence novo (OBRIGATÓRIO):** Avalie `curriculum/output/jeferson-silva.json` contra `curriculum/02-position.md` (via `curriculum/skills/adherence.md`) para obter `adherence_new_percent` e `adherence_new_warning`.
   - **SEMPRE** salve `adherence_old_percent`, `adherence_new_percent`, `adherence_new_warning` e `json_resume_new` no banco — nunca deixe essas colunas vazias.

3. **Apply Automatically**
   - **Web Form (any URL — LinkedIn Easy Apply, InHire, or external site):**
     - **Save memory:** Reuse an already open Chrome tab whenever possible, and close any unused tabs opened during the process.
     - Fill all form fields and answer **as many custom/technical/behavioral questions as possible autonomously as the candidate** (especially on **InHire**, which frequently has multi-step custom questionnaires), using `01-curriculum.json` and `meta.info`, acting as an HR & ATS specialist to maximize adherence.
     - Upload `curriculum/output/jeferson-silva.pdf` when a resume upload is requested.
     - **Indeed SmartApply (regra obrigatória):** Mesmo que já exista um currículo salvo/pré-selecionado na tela de currículo, **NUNCA pule ou reaproveite o currículo antigo**. Clique sempre em **"Opções de currículo"** -> **"Carregar um arquivo diferente"** e faça o upload do `curriculum/output/jeferson-silva.pdf` gerado na rodada atual.
     - **Glassdoor (modal intermediário):** Ao clicar em **"Candidate-se no site da empresa"** no Glassdoor, se aparecer um modal intermediário, clique em **"Pular por enquanto"** para prosseguir para o site externo.
     - Ensure inputs trigger `input`, `change`, and `blur` events (or type directly) so form validation registers.
     - **Defaults:** Referral = `No` (unless specified); Current company = `"Não estou trabalhando no momento"` if the latest `work` `endDate` is in the past.
     - **Never pause to wait for the user.** Try to solve every step autonomously; if blocked by something requiring user action (CAPTCHA, login wall, blocked file upload, or unsolvable validation), immediately mark `status = 'warning'` with `error_reason` in `job_search` and move on (and click `"Not now"` on LinkedIn post-submit dialogs).
   - **Email (`Email para ...`):**
     - **CRITICAL SENDER RULE:** Always send from **`jeferson.i.silva@gmail.com`** — **NEVER** send from `guitarsolo92@gmail.com`.
     - Open Gmail in Chrome via `/browser` (if it opens on `guitarsolo92@gmail.com`, click the profile avatar in the top-right corner and switch to `jeferson.i.silva@gmail.com`), compose a new email to the target address using `email_subject` and `email_body` from `curriculum/output/report.json`, attach `curriculum/output/jeferson-silva.pdf`, and send.

4. **Update Database (`curriculum/database.db` via `curriculum/skills/database/job_search.md`)**
   - **Sempre preencher dados faltantes (OBRIGATÓRIO):** Assim que gerar o currículo, **salve imediatamente** `json_resume_new` (conteúdo completo de `curriculum/output/jeferson-silva.json`), `description` (texto completo da vaga), `name` (resumo curto), `salary`, `work_model`, `adherence_old_percent`, `adherence_new_percent` e `adherence_new_warning` no registro da vaga — **NUNCA** deixe `json_resume_new` vazio após gerar o currículo, mesmo que o status final seja `warning` ou `error`.
   - **On success:** Update `job_search` setting `status = 'applied'`, `applied_at = CURRENT_TIMESTAMP`, `name` (resumo curto `<cargo/nível> <empresa> <modalidade/local>`, ex: `full stack senior amazon remoto`), `description` (texto longo / descrição completa da vaga), `salary`, `work_model`, `adherence_old_percent`, `adherence_new_percent`, `adherence_new_warning`, and `json_resume_new` for that job's `id` (via `curriculum/skills/database/job_search.md`).
   - **On manual-action block or UI bug (CAPTCHA, login, blocked upload, button not responding, broken dropdown):** Update `job_search` setting `status = 'warning'` and `error_reason = '<motivo>'` for that job's `id` so the user can revisit it later.
   - **On dead/unsupported job ONLY (genuinely no way to proceed — expired/closed job, 404 Not Found, WhatsApp):** Update `job_search` setting `status = 'error'` and `error_reason = '<motivo do nao envio>'` for that job's `id`.
