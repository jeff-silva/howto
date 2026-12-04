# Service Skill: `job_skill` (`curriculum/database.db`)

Gerencia as skills faltantes identificadas nas vagas para estudo futuro na tabela `job_skill` do banco SQLite `curriculum/database.db`.

## Estrutura da Tabela `job_skill`
- **id** (`INTEGER PRIMARY KEY AUTOINCREMENT`): identificador único da skill.
- **name** (`TEXT NOT NULL UNIQUE`): nome da skill ou tecnologia.
- **created_at** (`TEXT DEFAULT CURRENT_TIMESTAMP`): data/hora de inserção.

## Regras
- Sempre usar `INSERT OR IGNORE` (a coluna `name` é `UNIQUE`) para evitar duplicatas.
- Nunca apagar skills já registradas.
- **Execução:** usar `python3` com `sqlite3` ou CLI `sqlite3` apontando para `curriculum/database.db`.
