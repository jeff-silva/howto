# Banco de Dados (`curriculum/database.db`)

Banco SQLite utilizado para organizar fontes de vagas, buscas e candidaturas.

## `job_website`
Sites e fontes de vagas de emprego monitorados.

- **id** (`INTEGER`, chave primária): identificador único do site.
- **name** (`TEXT`, obrigatório): nome humano do site (ex: `LinkedIn Jobs`, `Rebase Jobs`, `Glassdoor`).
- **url** (`TEXT`, obrigatório, único): URL do site ou da busca de vagas.
- **description** (`TEXT`): descrição do foco do site (ex: vagas para devs, remoto para brasileiros na gringa, etc.).
