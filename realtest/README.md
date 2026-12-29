# Laboratório Local de Carga e Observabilidade (PostgreSQL + PostgREST + k6)

Ambiente local em Docker/WSL para estudar gargalos de API, PostgreSQL, índices, pool de conexões, contenção de locks e escalabilidade em condições controladas de recursos (simulando uma VPS pequena).

> **Aviso de segurança:** este laboratório é **exclusivamente local**. Usa senhas de laboratório (`app/app`), permissões amplas para a role `anon`, e Grafana com acesso anônimo habilitado. **Nunca** exponha este ambiente à internet ou use essas configurações em produção.

---

## Serviços e Portas

| Serviço | Porta | Profile | Descrição |
| --- | --- | --- | --- |
| `database` | interna (`5432`) | padrão | PostgreSQL 16 (`1.0` CPU, `512m` RAM) |
| `api` | `3000` | padrão | Elysia + Bun (`backend/src/routes/`, `/swagger` e `/metrics`, `0.75` CPU, `256m` RAM) |
| `swagger` | `8080` | padrão | Swagger UI apontando para `http://localhost:3000/swagger/json` |
| `dbgate` | `8081` | padrão | Interface web para o PostgreSQL |
| `k6` | — | `load` | Executor de testes de carga (`1.0` CPU, `256m` RAM) |
| `prometheus` | `9090` | `obs` | Coleta métricas de k6, PostgREST, Postgres e containers |
| `grafana` | `3002` | `obs` | Dashboard pré-provisionado (`Load Lab / PostgREST + PostgreSQL Load Lab`) |
| `postgres-exporter` | interna (`9187`) | `obs` | Métricas de conexões, locks, cache hit e tabelas |
| `cadvisor` | interna (`8080`) | `obs` | CPU/RAM por container (alternativa sem privilégios: `docker stats`) |

---

## Subir, Parar e Resetar

```bash
# Subir ambiente base (database, api, dbgate, swagger)
docker compose up -d

# Subir com observabilidade (Prometheus + Grafana)
docker compose --profile obs up -d

# Parar mantendo os dados
docker compose --profile obs down
```

### Aplicar schema e seed em um volume `pgdata` já existente
Scripts em `/docker-entrypoint-initdb.d` só rodam automaticamente quando o volume `pgdata` é criado do zero. Para aplicar em um banco que já existe (sem perder dados):

```bash
docker compose exec -T database psql -U app -d app < database/02-schema.sql
docker compose exec -T database psql -U app -d app < database/03-seed.sql
```

### Alterar o volume de dados do seed
Por padrão o `03-seed.sql` gera **50 categorias**, **100.000 produtos**, **20.000 clientes** e **300.000 pedidos (+ itens)**. Para reduzir ou aumentar ao rodar manualmente:

```bash
docker compose exec -T -e PGOPTIONS="-c app.seed_products=10000 -c app.seed_orders=30000" \
  database psql -U app -d app < database/03-seed.sql
```

### Resetar tudo do zero
> **Atenção:** `docker compose down -v` apaga **todos os volumes** (`pgdata`, `prom_data`, `grafana_data`), destruindo os dados do banco.

```bash
docker compose --profile obs --profile load down -v
docker compose up -d
```

---

## Rodando os Testes de Carga (k6)

Os testes rodam dentro da rede do Compose contra `http://api:3000` (configurável via `BASE_URL`).

```bash
# 1. Smoke (validação rápida: 3 VUs por 20s)
SCENARIO=smoke docker compose --profile load run --rm k6

# 2. Load (carga normal sustentada: rampa até 15 VUs por 1m)
SCENARIO=load docker compose --profile load run --rm k6

# 3. Stress (rampa progressiva até 90 VUs para achar o joelho da curva)
SCENARIO=stress docker compose --profile load run --rm k6

# 4. Spike (pico súbito de 5 -> 80 VUs)
SCENARIO=spike docker compose --profile load run --rm k6

# 5. Soak (carga moderada contínua: 12 VUs por 10m)
SCENARIO=soak docker compose --profile load run --rm k6
```

Para enviar as métricas do k6 em tempo real para o **Prometheus/Grafana** (com o profile `obs` ativo):

```bash
SCENARIO=load docker compose --profile load run --rm k6 run -o experimental-prometheus-rw /scripts/shop.js
```

Você também pode sobrescrever `VUS`, `DURATION` e `BASE_URL`:

```bash
SCENARIO=load VUS=25 DURATION=2m docker compose --profile load run --rm k6
```

---

## Roteiro de Experimentos (uma variável por vez)

1. **Baseline**: suba `--profile obs`, rode `SCENARIO=load` com `-o experimental-prometheus-rw` e anote RPS, p50/p95/p99, taxa de erro e CPU de `api`/`database`.
2. **Stress até o joelho da curva**: rode `SCENARIO=stress` e observe em qual patamar de VUs o p95/p99 dispara e o RPS para de crescer (saturação de CPU ou pool).
3. **Impacto de índice (`EXPLAIN ANALYZE`)**:
   ```sql
   -- Ver plano com índice trigram:
   EXPLAIN ANALYZE SELECT id, name, price FROM shop_product WHERE name ILIKE '%Keyboard%' LIMIT 20;
   -- Remover temporariamente e repetir o teste de carga:
   DROP INDEX idx_shop_product_name_trgm;
   -- Recriar ao final:
   CREATE INDEX idx_shop_product_name_trgm ON shop_product USING gin (name gin_trgm_ops);
   ```
4. **Tamanho do pool (`DB_POOL_SIZE`)**:
   ```bash
   DB_POOL_SIZE=2 docker compose up -d api   # força fila de conexões no pool
   DB_POOL_SIZE=25 docker compose up -d api  # compara latência e conexões no Postgres
   ```
5. **Escalar réplicas da `api`**:
   Para rodar 2 ou 3 réplicas do Elysia sem conflito na porta `3000` do host, remova temporariamente `ports: ["3000:3000"]` do serviço `api` no `compose.yml` e suba com:
   ```bash
   docker compose up -d --scale api=3
   ```
   O DNS interno do Docker faz round-robin em `http://api:3000` para o `k6`. (Lembre-se de restaurar `ports: ["3000:3000"]` quando voltar para 1 réplica.)
6. **Spike e Soak**:
   - `SCENARIO=spike`: avalia recuperação após pico súbito (fila de conexões e timeouts).
   - `SCENARIO=soak`: avalia vazamento de memória, crescimento de tabelas/bloat e estabilidade ao longo do tempo.

---

## Como Interpretar as Métricas

- **RPS alto + latência baixa**: sistema saudável dentro da capacidade.
- **RPS estagna + p95/p99 sobe**: você atingiu o **joelho da curva** (saturação de CPU, disco ou pool).
- **`pgrst_db_pool_waiting > 0`**: requisições esperando conexão livre no pool do PostgREST (queries lentas no Postgres ou `PGRST_DB_POOL` pequeno).
- **CPU da `api` em 100% (0.75 core)**: gargalo de serialização JSON/HTTP no PostgREST → escalar réplicas da `api` ajuda.
- **CPU do `database` em 100% (1.0 core) ou Cache Hit < 95%**: gargalo no banco (falta de índice, agregação pesada, pouca RAM para working set).
- **Locks elevados (`pg_locks_count`)**: contenção em escrita concorrente (ex.: `FOR UPDATE` em `shop_create_order` sobre os mesmos produtos).
- **Taxa de erro > 0%**: timeouts de pool/statement, recusa de conexão ou esgotamento de recursos.
