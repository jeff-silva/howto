# Service Skill: `job_applied` (`curriculum/database.db`)

Gerencia o histórico de todas as vagas para as quais foi gerado currículo adaptado e/ou enviada candidatura na tabela `job_applied` do banco SQLite `curriculum/database.db`.

## Estrutura da Tabela `job_applied`
- **id** (`INTEGER PRIMARY KEY AUTOINCREMENT`): identificador único do registro.
- **url** (`TEXT`): URL da vaga (opcional).
- **name** (`TEXT NOT NULL`): nome bem resumido da vaga (ex: `Full Stack em Belo Horizonte`, `Frontend Vue + React`).
- **description** (`TEXT NOT NULL`): descrição completa da vaga.
- **adherence** (`TEXT NOT NULL`): JSON retornado por `curriculum/skills/adherence.md` (`{"percentage": 0, "weak_points": [...]}`).
- **json_resume_new** (`TEXT NOT NULL`): JSON completo do currículo adaptado (`curriculum/output/jeferson-silva.json`).
- **created_at** (`TEXT DEFAULT CURRENT_TIMESTAMP`): data/hora de criação.

## Regras
- Sempre salvar um novo registro em `job_applied` toda vez que um currículo adaptado for gerado via `curriculum/00-action.md`.
- Garantir que `adherence` e `json_resume_new` sejam strings JSON válidas.
- Nunca apagar registros históricos de `job_applied`.
- **Execução:** usar `python3` com `sqlite3` ou CLI `sqlite3` apontando para `curriculum/database.db`.
