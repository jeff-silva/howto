# Service Skill: `job_search` (`curriculum/database.db`)

Gerencia todo o ciclo de vida das vagas (busca, adaptação de currículo, candidatura e erros) na tabela `job_search` do banco SQLite `curriculum/database.db`.

## Estrutura da Tabela `job_search`
- **id** (`INTEGER PRIMARY KEY AUTOINCREMENT`): identificador único da vaga.
- **name** (`TEXT`): nome bem resumido da vaga (ex: `Full Stack em Belo Horizonte`, `Frontend Vue + React`).
- **description** (`TEXT NOT NULL`): título/descrição curta da vaga.
- **full_description** (`TEXT`): descrição completa da vaga (preenchida ao gerar currículo/aplicar).
- **work_model** (`TEXT`): `Presencial`, `Remoto`, `Híbrido` ou `NULL` se não informado.
- **salary** (`TEXT`): faixa salarial se informada, ou `NULL`.
- **url** (`TEXT`): URL da vaga (quando disponível).
- **contact_email** (`TEXT`): e-mail de contato para envio de currículo (quando disponível).
- **contact_whatsapp** (`TEXT`): número de WhatsApp para contato (quando disponível).
- **contact** (`TEXT NOT NULL UNIQUE`): chave única original (URL, `Email para ...` ou `Whatsapp para ...`) usada para deduplicação.
- **status** (`TEXT NOT NULL DEFAULT 'pending'`): `'pending'` (aguardando), `'applied'` (enviada), `'warning'` (requer ação manual do usuário, ex: anexo bloqueado, login, CAPTCHA) ou `'error'` (vaga inválida/expirada/não suportada).
- **adherence** (`TEXT`): JSON retornado por `curriculum/skills/adherence.md` (`{"percentage": 0, "weak_points": [...]}`).
- **json_resume_new** (`TEXT`): JSON completo do currículo adaptado (`curriculum/output/jeferson-silva.json`).
- **error_reason** (`TEXT`): motivo do não envio quando `status = 'error'`.
- **applied_at** (`TEXT`): data/hora em que a candidatura foi enviada (`CURRENT_TIMESTAMP` quando `status = 'applied'`).
- **created_at** (`TEXT DEFAULT CURRENT_TIMESTAMP`): data/hora de inserção.

## Regras e Validações
- **Sem duplicatas:** sempre usar `INSERT OR IGNORE` (a coluna `contact` é `UNIQUE`) e validar antes se a mesma URL ou `Email/Whatsapp + description` já existe em `job_search`.
- **Ciclo de vida:**
  - `job_search_find.md` insere com `status = 'pending'`.
  - `00-action.md` / `job_search_apply.md` / `linkedin-easy-apply.md` atualizam `name`, `full_description`, `adherence`, `json_resume_new` e `status = 'applied'` (ou `status = 'error'` + `error_reason`).
- **Integridade:** nunca apagar registros históricos de `job_search`.
- **Execução:** usar `python3` com `sqlite3` ou CLI `sqlite3` apontando para `curriculum/database.db`.
