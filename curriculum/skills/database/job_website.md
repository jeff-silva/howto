# Service Skill: `job_website` (`curriculum/database.db`)

Gerencia os sites e fontes de vagas de emprego monitorados na tabela `job_website` do banco SQLite `curriculum/database.db`.

## Estrutura da Tabela `job_website`
- **id** (`INTEGER PRIMARY KEY AUTOINCREMENT`): identificador único do site.
- **name** (`TEXT NOT NULL`): nome humano do site (ex: `LinkedIn Jobs`, `Rebase Jobs`, `Glassdoor`).
- **url** (`TEXT NOT NULL UNIQUE`): URL do site ou da busca de vagas.
- **description** (`TEXT`): descrição do foco do site (ex: vagas para devs, remoto para brasileiros na gringa, etc.).

## Regras
- Sempre usar `INSERT OR IGNORE` (a coluna `url` é `UNIQUE`) para evitar duplicatas.
- **Execução:** usar `python3` com `sqlite3` ou CLI `sqlite3` apontando para `curriculum/database.db`.
