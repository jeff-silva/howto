# Service Skill: `job_search` (`curriculum/database.db`)

Gerencia todo o ciclo de vida das vagas (busca, adaptação de currículo, candidatura e erros) na tabela `job_search` do banco SQLite `curriculum/database.db`.

## Estrutura da Tabela `job_search`
- **id** (`INTEGER PRIMARY KEY AUTOINCREMENT`): identificador único da vaga.
- **name** (`TEXT`): nome da vaga / descrição curta obrigatória no formato `<cargo/nível> <empresa> <modalidade/local>` (ex: `full stack senior amazon remoto`, `backend pleno system presencial belo horizonte`).
- **description** (`TEXT`): texto longo / descrição detalhada completa da vaga (preenchida ao extrair/aplicar).
- **work_model** (`TEXT`): `Presencial`, `Remoto`, `Híbrido` ou `NULL` se não informado.
- **salary** (`TEXT`): faixa salarial se informada, ou `NULL`.
- **url** (`TEXT`): URL da vaga (quando disponível).
- **contact_email** (`TEXT`): e-mail de contato para envio de currículo (quando disponível).
- **contact_whatsapp** (`TEXT`): número de WhatsApp para contato (quando disponível).
- **status** (`TEXT NOT NULL DEFAULT 'pending'`): `'pending'` (aguardando), `'applied'` (enviada), `'warning'` (requer ação manual do usuário, ex: anexo bloqueado, login, CAPTCHA) ou `'error'` (vaga inválida/expirada/não suportada).
- **adherence_old_percent** (`INTEGER`): percentual de aderência do currículo base (`01-curriculum.json`) antes da adaptação (0 a 100).
- **adherence_new_percent** (`INTEGER`): percentual de aderência retornado por `curriculum/skills/adherence.md` (0 a 100).
- **adherence_new_warning** (`TEXT`): pontos fracos / alertas de aderência retornados por `curriculum/skills/adherence.md` (ou `NULL` se não houver).
- **json_resume_new** (`TEXT`): JSON completo do currículo adaptado (`curriculum/output/jeferson-silva.json`).
- **error_reason** (`TEXT`): motivo do não envio quando `status = 'error'`.
- **applied_at** (`TEXT`): data/hora em que a candidatura foi enviada (`CURRENT_TIMESTAMP` quando `status = 'applied'`).
- **created_at** (`TEXT DEFAULT CURRENT_TIMESTAMP`): data/hora de inserção.

## Regras e Validações
- **Sem duplicatas:** validar antes se a mesma `url`, `contact_email` ou `contact_whatsapp` já existe em `job_search`.
- **Ciclo de vida:**
  - `job_search_find.md` insere com `status = 'pending'`.
  - `00-action.md` / `job_search_apply.md` / `linkedin-easy-apply.md` atualizam `name`, `description` (texto longo), `adherence_old_percent`, `adherence_new_percent`, `adherence_new_warning`, `json_resume_new` e `status = 'applied'` (ou `status = 'error'` + `error_reason`).
- **Integridade:** nunca apagar registros históricos de `job_search`.
- **Execução:** usar `python3` com `sqlite3` ou CLI `sqlite3` apontando para `curriculum/database.db`.
