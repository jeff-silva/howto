# Skill: Banco de Dados (`curriculum/database.db`)

Banco SQLite utilizado para organizar fontes de vagas, buscas e candidaturas. Toda leitura, inserção, atualização e validação no banco deve seguir as regras abaixo.

## Tabelas

### `job_website`
Sites e fontes de vagas de emprego monitorados.

- **id** (`INTEGER`, chave primária): identificador único do site.
- **name** (`TEXT`, obrigatório): nome humano do site (ex: `LinkedIn Jobs`, `Rebase Jobs`, `Glassdoor`).
- **url** (`TEXT`, obrigatório, único): URL do site ou da busca de vagas.
- **description** (`TEXT`): descrição do foco do site (ex: vagas para devs, remoto para brasileiros na gringa, etc.).

### `job_search`
Vagas encontradas pela busca automática e seu status de candidatura.

- **id** (`INTEGER`, chave primária): identificador único da vaga.
- **description** (`TEXT`, obrigatório): título/descrição curta da vaga (ex: `Senior Full Stack Developer - Empresa`).
- **work_model** (`TEXT`): `Presencial`, `Remoto`, `Híbrido` ou `NULL` se não informado.
- **salary** (`TEXT`): faixa salarial se informada, ou `NULL`.
- **contact** (`TEXT`, obrigatório, único): URL da vaga, `Email para ...` ou `Whatsapp para ...`.
- **status** (`TEXT`, obrigatório, padrão `'pending'`): `'pending'` (aguardando), `'applied'` (enviada) ou `'error'` (falha/não suportada).
- **error_reason** (`TEXT`): motivo do não envio quando `status = 'error'`.
- **created_at** (`TEXT`, padrão `CURRENT_TIMESTAMP`): data/hora de inserção.

### `job_skill`
Skills faltantes identificadas nas vagas para estudo futuro.

- **id** (`INTEGER`, chave primária): identificador único da skill.
- **name** (`TEXT`, obrigatório, único): nome da skill ou tecnologia.
- **created_at** (`TEXT`, padrão `CURRENT_TIMESTAMP`): data/hora de inserção.

## Regras e Validações
- **Sem duplicatas:** sempre usar `INSERT OR IGNORE` (a coluna `contact` é `UNIQUE`) e validar antes se a mesma URL ou `Email/Whatsapp + description` já existe em `job_search`.
- **Integridade:** nunca apagar registros de `job_search`; apenas atualizar `status` (`'applied'` ou `'error'`) e `error_reason` quando aplicável.
- **Execução:** usar `python3` com `sqlite3` ou CLI `sqlite3` apontando para `curriculum/database.db`.
