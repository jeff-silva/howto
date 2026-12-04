# Service Skill: `config` (`curriculum/database.db`)

Gerencia configurações e flags de estado/bloqueio do sistema na tabela `config` do banco SQLite `curriculum/database.db`.

## Estrutura da Tabela `config`
- **name** (`TEXT PRIMARY KEY`): chave única da configuração (ex: `job_search_runnig`).
- **value** (`TEXT`): valor armazenado (pode ser string, número ou JSON serializado).

## Regras
- Sempre usar `INSERT OR REPLACE` ou `ON CONFLICT(name) DO UPDATE SET value = excluded.value` para gravar/atualizar uma chave.
- Para flags booleanas/lock (como `job_search_runnig`), usar `'1'` para ativo e `'0'` para inativo.
- **Execução:** usar `python3` com `sqlite3` ou CLI `sqlite3` apontando para `curriculum/database.db`.
