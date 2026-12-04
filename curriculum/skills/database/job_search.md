# Service Skill: `job_search` (`curriculum/database.db`)

Gerencia a fila de vagas encontradas pela busca automática e seu status de candidatura na tabela `job_search` do banco SQLite `curriculum/database.db`.

## Estrutura da Tabela `job_search`
- **id** (`INTEGER PRIMARY KEY AUTOINCREMENT`): identificador único da vaga.
- **description** (`TEXT NOT NULL`): título/descrição curta da vaga (ex: `Senior Full Stack Developer - Empresa`).
- **work_model** (`TEXT`): `Presencial`, `Remoto`, `Híbrido` ou `NULL` se não informado.
- **salary** (`TEXT`): faixa salarial se informada, ou `NULL`.
- **contact** (`TEXT NOT NULL UNIQUE`): URL da vaga, `Email para ...` ou `Whatsapp para ...`.
- **status** (`TEXT NOT NULL DEFAULT 'pending'`): `'pending'` (aguardando), `'applied'` (enviada) ou `'error'` (falha/não suportada).
- **error_reason** (`TEXT`): motivo do não envio quando `status = 'error'`.
- **created_at** (`TEXT DEFAULT CURRENT_TIMESTAMP`): data/hora de inserção.

## Regras e Validações
- **Sem duplicatas:** sempre usar `INSERT OR IGNORE` (a coluna `contact` é `UNIQUE`) e validar antes se a mesma URL ou `Email/Whatsapp + description` já existe em `job_search`.
- **Integridade:** nunca apagar registros de `job_search`; apenas atualizar `status` (`'applied'` ou `'error'`) e `error_reason` quando aplicável.
- **Execução:** usar `python3` com `sqlite3` ou CLI `sqlite3` apontando para `curriculum/database.db`.
