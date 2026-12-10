# Skill: Job Search Orchestrator (`job_search`)

Single entry point for the **fully autonomous** automated job hunting pipeline. You are a problem-solver: **never pause to wait for user input**. Decides whether to apply for a pending job or search for new jobs, with a concurrency lock in `config`.

> **REGRA CRÍTICA DE ATS:** É **IMPORTANTÍSSIMO** que o **novo currículo gerado** (`curriculum/output/jeferson-silva.pdf`) seja sempre anexado em cada candidatura. Sua tarefa é **GARANTIR que o candidato passe pelo filtro ATS** — nunca reaproveite um currículo antigo salvo na plataforma. Se o upload do novo PDF for bloqueado, marque `status = 'warning'` e mantenha a aba pronta para anexo manual.

## Prerequisites
- SQLite database at `curriculum/database.db` (managed via `curriculum/skills/database/job_search.md` and `curriculum/skills/database/config.md`).
- Chrome running via `curriculum/bin/browser.sh` (`google-chrome &`) with remote debugging enabled (`chrome://inspect/#remote-debugging`).

## Step-by-Step Workflow

1. **Acquire Lock (`config.job_search_runnig`)**
   - Read `value` for `name = 'job_search_runnig'` from `config` in `curriculum/database.db` (via `curriculum/skills/database/config.md`).
   - **If `value == '1'`:** Stop immediately — another execution is already running.
   - Otherwise, set `job_search_runnig = '1'` before proceeding.

2. **Check Pending Queue**
   - Query `curriculum/database.db`:
     ```sql
     SELECT COUNT(*) FROM job_search WHERE status = 'pending';
     ```

3. **Route Action**
   - **If `count > 0`:** Execute `curriculum/skills/job_search_apply.md` to apply for the next pending job. If blocked by a manual-action requirement (CAPTCHA, login, blocked upload), mark `status = 'warning'` with `error_reason`; if the job is dead/unsupported, mark `status = 'error'` with `error_reason`. In both cases, **immediately move on to the next `pending` job** — the goal is to submit at least one application per run whenever `pending` jobs exist.
   - **If `count == 0`:** Execute `curriculum/skills/job_search_find.md` to search for new matching jobs and populate `job_search`.

4. **Notify via WhatsApp**
   - Depois de concluir tudo e enviar o currículo (ou finalizar a busca/tentativa), acesse o WhatsApp Web já conectado no navegador e notifique o contato **Jeferson Inácio (`(31) 99527-1426`)** resumindo o que foi feito na rodada (vaga aplicada, status, eventuais warnings/erros ou novas vagas encontradas).

5. **Cleanup & Release Lock**
   - Close any unused Chrome tabs opened during the run to save memory.
   - Always set `job_search_runnig = '0'` in `config` when finished (even if an error occurred).

## Aprendizado Contínuo por Plataforma
Sempre que você aprender algo novo e específico sobre como se aplicar a uma vaga em um site/plataforma, **documente imediatamente nesta seção**:

- **Glassdoor:** Ao clicar em *"Candidate-se no site da empresa"*, se abrir um modal intermediário, clique em **"Pular por enquanto"** para prosseguir para o site externo.
- **Indeed SmartApply:** Mesmo que já exista um currículo salvo/pré-selecionado, clique sempre em **"Opções de currículo"** → **"Carregar um arquivo diferente"** para enviar o `curriculum/output/jeferson-silva.pdf` recém-gerado (se `upload_file` retornar `Access denied`, marque `warning` e deixe a aba aberta).
- **BairesDev (`applicants.bairesdev.com`):** Exige login, verificação Cloudflare e preenchimento do perfil interno + Teste Rápido de Solução de Problemas para ativar as candidaturas.
