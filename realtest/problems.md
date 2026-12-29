# Guia Sênior de Problemas Reais para Estudo no Laboratório

Este documento reúne problemas cotidianos de produção mapeados diretamente para os módulos deste repositório (`shop_*`, `ticket_*`, `auction_*`, `app_customer`, `api`, `worker`, `database`, `redis`).

A ideia é **quebrar uma coisa por vez**, observar o sintoma no **Grafana (`http://localhost:3002/`)** e no **Prometheus (`http://localhost:9090/`)**, diagnosticar a causa raiz e aplicar a correção.

---

## 1. Banco de Dados & Queries

- [x] **1.1. N+1 Query (o clássico #1 de APIs)**
  - **Módulo:** `shop` (`GET /shop/product?include=category`)
  - **Problema real:** O endpoint busca 20 produtos e, para cada um, executa 1 `SELECT` separado em `shop_category` dentro de um loop (`1 + 20 = 21` queries por requisição).
  - **Como reproduzir:** Em `backend/src/routes/shop/product/index.ts`, substitua o `LEFT JOIN` por buscar os produtos primeiro e fazer `await Promise.all(rows.map(p => sql\`select ... from shop_category where id = ${p.category_id}\`))`. Rode `SCENARIO=load npm run test:smoke` (ou `VUS=30 DURATION=1m docker compose --profile load run --rm k6 run -o experimental-prometheus-rw /scripts/shop.js`).
  - **Sintomas no Grafana:** RPS despenca; `p95`/`p99` de `products_embedded` sobe; conexões ativas no Postgres aumentam mesmo com poucos VUs.
  - **Diagnóstico:** Logs de queries ou `pg_stat_statements` mostrando milhares de `SELECT` idênticos por `id` na `shop_category`.
  - **Solução sênior:** `JOIN` único ou *batch loading* (`WHERE id = ANY($1::uuid[])`).

- [ ] **1.2. Ausência de índice (`Seq Scan` em tabela grande)**
  - **Módulo:** `shop` (`GET /shop/product?search=...`)
  - **Problema real:** Busca textual com `ILIKE '%termo%'` sem índice trigram varre todas as 100.000 linhas a cada requisição.
  - **Como reproduzir:** No DbGate, execute `DROP INDEX idx_shop_product_name_trgm;` e rode `VUS=50 DURATION=1m SCENARIO=load docker compose --profile load run --rm k6 run -o experimental-prometheus-rw /scripts/shop.js`.
  - **Sintomas no Grafana:** CPU do `database` vai a 100%; Cache Hit Ratio cai; latência de `products_search` explode e contamina outras rotas.
  - **Diagnóstico:** `EXPLAIN ANALYZE SELECT id, name, price FROM shop_product WHERE name ILIKE '%Keyboard%' LIMIT 20;` mostrará `Parallel Seq Scan on shop_product`.
  - **Solução sênior:** Recriar índice GIN com `pg_trgm` (`CREATE INDEX CONCURRENTLY idx_shop_product_name_trgm ON shop_product USING gin (name gin_trgm_ops);` — usando `CONCURRENTLY` em produção para não travar escritas!).

- [ ] **1.3. Paginação profunda com `OFFSET` alto**
  - **Módulo:** `shop` (`GET /shop/product?limit=20&offset=80000`)
  - **Problema real:** `OFFSET 80000` obriga o Postgres a ler e descartar 80.000 linhas antes de devolver 20. Quanto mais páginas o usuário avança, mais lenta a API fica.
  - **Como reproduzir:** Altere o `offset` no `load/shop.js` para sortear até `4000 * 20` (`offset=80000`).
  - **Sintomas no Grafana:** Latência de `products_list` sobe linearmente conforme o `offset` cresce; CPU do banco sobe sem aumentar RPS.
  - **Diagnóstico:** `EXPLAIN ANALYZE` mostra `Limit` com `rows=80020` descartados.
  - **Solução sênior:** **Keyset / Cursor Pagination** (`WHERE (created_at, id) < ($cursor_ts, $cursor_id) ORDER BY created_at DESC, id DESC LIMIT 20`), mantendo tempo constante $O(\log N)$ em qualquer página.

- [ ] **1.4. Efeito Dominó (*Noisy Neighbor*) por relatório pesado**
  - **Módulo:** `shop` (`POST /shop/report/sales`) e `ticket` (`GET /ticket/event/:id/stats`)
  - **Problema real:** Uma rota de agregação pesada sem cache consome toda a CPU do banco e ocupa as conexões do pool, deixando rotas leves (`/shop/product/:id`) lentas.
  - **Como reproduzir:** Aumente o peso de `/shop/report/sales` no `shop.js` para `30%` com `CACHE_TTL_SEC=0` e rode `npm run test:stress`.
  - **Sintomas no Grafana:** Não só `sales_report` fica lento — **todas** as rotas sobem juntas no `p95/p99`.
  - **Solução sênior:** Cache com TTL (`CACHE_TTL_SEC`), *Materialized View* atualizada periodicamente, *Read Replica* dedicada para BI/relatórios, e *Rate Limit* específico na rota pesada.

- [ ] **1.5. *Table Bloat* por excesso de `UPDATE` (MVCC do Postgres)**
  - **Módulo:** `ticket` (`ticket_seat`) e `auction` (`auction_item`)
  - **Problema real:** No PostgreSQL, cada `UPDATE` cria uma nova versão da linha (*tuple*) e marca a antiga como morta. Em leilões/ingressos com milhares de updates na mesma linha, a tabela incha e o índice perde eficiência até o `VACUUM` rodar.
  - **Diagnóstico:** Consultar `SELECT relname, n_live_tup, n_dead_tup FROM pg_stat_user_tables ORDER BY n_dead_tup DESC;`.
  - **Solução sênior:** Ajustar `autovacuum` mais agressivo para tabelas quentes (`ALTER TABLE auction_item SET (autovacuum_vacuum_scale_factor = 0.02);`), evitar updates desnecessários quando nada mudou e manter transações curtas (transação longa segura o *xmin* e impede o `VACUUM` de limpar linhas mortas!).

---

## 2. Concorrência, Locks & Deadlocks

- [ ] **2.1. *Double Booking* / *Race Condition* (leitura antes de escrita sem trava)**
  - **Módulo:** `ticket` (`POST /ticket/reservation`) e `auction` (`POST /auction/bid`)
  - **Problema real:** Dois clientes leem `status = 'available'` (ou `current_price = 100`) ao mesmo tempo e ambos gravam a reserva/lance.
  - **Como reproduzir:** Remova o `FOR UPDATE` da query em `backend/src/routes/ticket/reservation/index.ts` e dispare 50 VUs tentando reservar o **mesmo** `seat_id`.
  - **Sintomas:** 2+ reservas criadas para o mesmo assento; no leilão, dois lances aceitos com o mesmo valor.
  - **Solução sênior:**
    - **Lock pessimista:** `SELECT ... FOR UPDATE` (seguro, serializa a disputa).
    - **Lock otimista:** `UPDATE ticket_seat SET status = 'reserved', version = version + 1 WHERE id = $1 AND status = 'available' AND version = $2` (sem lock de leitura, rejeita quem perdeu com `409`).
    - **Lock distribuído no Redis:** útil quando a trava precisa existir antes de tocar no banco ou envolve múltiplos serviços.

- [ ] **2.2. *Deadlock* por ordem inconsistente de locks**
  - **Módulo:** `ticket` (`POST /ticket/reservation` com múltiplos `seat_ids`)
  - **Problema real:** Cliente A envia `[seat_1, seat_2]` e Cliente B envia `[seat_2, seat_1]` ao mesmo tempo. Sem ordenação, A trava `seat_1` e espera `seat_2`; B trava `seat_2` e espera `seat_1` → **Deadlock** (`40P01`).
  - **Como reproduzir:** Em `backend/src/routes/ticket/reservation/index.ts`, remova o `.sort()` de `seatIds` e o `ORDER BY id ASC` da query `FOR UPDATE`; envie pares invertidos concorrentes no `k6`.
  - **Sintomas:** Erros `500` na API com `deadlock detected` nos logs do Postgres e `api`.
  - **Solução sênior:** **Sempre ordenar os recursos** por ID antes de adquirir locks (`seatIds.sort()` + `ORDER BY id ASC`), garantindo que todos adquiram travas na mesma direção.

- [ ] **2.3. Contenção em *Hot Row* (todo mundo disputando o mesmo registro)**
  - **Módulo:** `auction` (`POST /auction/bid` em 1 único lote famoso) ou `shop` (`shop_create_order` no mesmo produto)
  - **Problema real:** 100 VUs fazendo `FOR UPDATE` no **mesmo** `item_id` formam uma fila única no Postgres. Enquanto 1 transação não commita, as outras 99 seguram conexões do pool paradas esperando o lock!
  - **Como reproduzir:** No `load/auction.js`, fixe `itemId = data.items[0]` para todos os VUs e rode com `VUS=80`.
  - **Sintomas no Grafana:** `pg_locks_count` sobe; pool de conexões esgota rápido mesmo com CPU do banco baixa; latência de `auction_bid` sobe em degraus.
  - **Solução sênior:** Transações o mais curtas possível (zero chamadas externas dentro da transação), `SET LOCAL lock_timeout = '1500ms'` para falhar rápido em vez de enfileirar conexões, ou pré-validação/enfileiramento no Redis antes do Postgres.

---

## 3. Pool de Conexões & Infraestrutura

- [ ] **3.1. Pool de conexões subdimensionado (`DB_POOL_SIZE=2`)**
  - **Módulo:** Todos
  - **Como reproduzir:** `DB_POOL_SIZE=2 docker compose up -d api` e rodar `VUS=50 SCENARIO=load docker compose --profile load run --rm k6 run -o experimental-prometheus-rw /scripts/shop.js`.
  - **Sintomas no Grafana:** `p95`/`p99` sobe muito; RPS trava; **CPU de `api` e `database` ficam baixas**; `pg_stat_activity_count` trava em `2`.
  - **Solução sênior:** Dimensionar o pool proporcionalmente aos cores do banco (regra inicial comum: `(2 * cores) + discos`), sem exagerar.

- [ ] **3.2. Explosão de conexões ao escalar réplicas (Falta de PgBouncer)**
  - **Módulo:** Todos (`--scale api=5`)
  - **Problema real:** Se cada réplica da `api` abre `DB_POOL_SIZE=25` conexões e você sobe 5 réplicas, são `125` conexões no Postgres (passando o padrão `max_connections=100`).
  - **Sintomas:** Erros `sorry, too many clients already` no Postgres e `500` intermitentes na API.
  - **Solução sênior:** Reduzir `DB_POOL_SIZE` por réplica ou colocar **PgBouncer** em modo *transaction pooling* na frente do Postgres.

- [ ] **3.3. Gargalo de CPU na API (Serialização JSON / Event Loop)**
  - **Módulo:** `ticket` (`GET /ticket/seat` retornando 500+ objetos JSON por request)
  - **Problema real:** Mesmo com cache no Redis em `2ms`, serializar/desserializar JSON grande em alta taxa satura o único core/thread do runtime (`0.75` CPU da `api`).
  - **Sintomas no Grafana:** `api (process CPU %)` bate no teto (`75%`–`100%` do limite); `database` e `redis` estão folgados.
  - **Solução sênior:** Retornar apenas campos necessários, comprimir ou paginar/filtrar por setor, ou escalar **réplicas horizontais da `api`**.

---

## 4. Redis & Cache

- [ ] **4.1. *Cache Stampede* (*Thundering Herd*)**
  - **Módulo:** `ticket` (`GET /ticket/seat?event_id=...`) ou `auction` (`GET /auction/item/:id`)
  - **Problema real:** A chave no Redis expira (`CACHE_TTL_SEC=10`). Exatamente nesse segundo, 100 requisições chegam juntas, todas veem `CACHE MISS` e todas disparam a mesma query pesada para o Postgres ao mesmo tempo.
  - **Sintomas:** Picos periódicos (a cada 10s) na CPU do Postgres e na latência `p99`.
  - **Solução sênior:** *Singleflight / Request Coalescing* na aplicação (apenas 1 request vai ao banco enquanto os outros aguardam a mesma Promise), *Mutex* curto no Redis, ou renovação proativa antes do TTL expirar (*probabilistic early expiration*).

- [ ] **4.2. *Stale Cache* (Leitura defasada gerando `409`)**
  - **Módulo:** `ticket` (`GET /ticket/seat` vs `POST /ticket/reservation`)
  - **Problema real:** Se a invalidação falhar ou houver atraso entre escrita no Postgres e `DEL` no Redis, o usuário vê o assento `available` no mapa, clica para reservar e recebe `409 Conflict`.
  - **Solução sênior:** Aceitar que cache de leitura é *eventually consistent* e **nunca confiar no cache para validar escrita** (a escrita sempre valida a verdade no Postgres dentro da transação!).

- [ ] **4.3. Redis fora do ar (*Fail-Open* vs *Fail-Closed*)**
  - **Módulo:** `api` (`rate limit` e `cache`)
  - **Como reproduzir:** Pare o Redis (`docker compose stop redis`) durante um teste de carga.
  - **Problema real:** Se `redis.get` ou `redis.incr` não tiver timeout curto e `try/catch`, **a queda do cache derruba a API inteira**!
  - **Decisão sênior:**
    - Para **Cache:** *Fail-Open* (se o Redis cair, faz fallback para o Postgres com *circuit breaker*).
    - Para **Rate Limit:** depende do risco (em endpoints públicos costuma ser *Fail-Open* para não bloquear usuários legítimos; em endpoints financeiros críticos pode ser *Fail-Closed*).

---

## 5. Filas, Worker & Idempotência

- [ ] **5.1. *Consumer Lag* (Fila crescendo mais rápido que o Worker)**
  - **Módulo:** `ticket` (`POST /ticket/payment` + `worker.ts`)
  - **Como reproduzir:** Adicione `await Bun.sleep(300)` dentro do `processPaymentQueue()` no `worker.ts` e rode `VUS=40 SCENARIO=load` no `ticket.js`.
  - **Sintomas:** A API continua rápida (`202 Accepted` em `<10ms`), mas o tamanho da fila no Redis (`docker compose exec redis redis-cli LLEN ticket:payment:queue`) só cresce, e `GET /ticket/payment/:id` demora segundos/minutos para sair de `processing`.
  - **Solução sênior:** Escalar réplicas do `worker` (`--scale worker=3`), otimizar o processamento em lote ou usar *backpressure* quando a fila passar de um limite.

- [ ] **5.2. *Poison Pill* (Mensagem envenenada travando ou perdendo job)**
  - **Módulo:** `worker.ts`
  - **Problema real:** Nosso worker usa `BRPOP` simples: se o container do worker cair (`SIGKILL` / OOM) **depois** do `BRPOP` e **antes** do `COMMIT` no Postgres, o pagamento fica preso em `processing` para sempre! E se um job falhar por erro temporário, não há *retry* nem *Dead Letter Queue (DLQ)*.
  - **Solução sênior:** Usar **Redis Streams (`XREADGROUP` + `XACK`)** ou fila confiável (**BullMQ**) com *retries*, *exponential backoff* e **DLQ** para mensagens que falham após N tentativas, além de *reconciler* periódico para pagamentos presos em `processing`.

- [ ] **5.3. Idempotência incompleta (`Idempotency-Key`)**
  - **Módulo:** `ticket` (`POST /ticket/payment`)
  - **Problema real:** E se dois requests chegarem com a **mesma `Idempotency-Key`** mas `reservation_id` diferentes? Ou se ambos chegarem no mesmo milissegundo antes do `INSERT`?
  - **Como está hoje:** A constraint `UNIQUE (idempotency_key)` + `ON CONFLICT DO NOTHING` protege contra duplicidade concorrente, mas em produção sênior também se salva o **hash do payload** para retornar `422/409` se a mesma chave for reutilizada com corpo diferente.

---

## 6. Resiliência & Proteção de Rede

- [ ] **6.1. Ausência de *Statement Timeout* e *Lock Timeout***
  - **Problema real:** Uma query problemática ou um lock preso pode segurar uma conexão por minutos, travando o sistema em cascata.
  - **Solução sênior:** Configurar `statement_timeout` (ex.: `5s`) e `lock_timeout` (ex.: `2s`) na conexão/sessão do Postgres para falhar rápido (*fail-fast*) e liberar a conexão.

- [ ] **6.2. Rate Limit ingênuo por IP atrás de proxy/NAT**
  - **Módulo:** `backend/src/index.ts` (`RATE_LIMIT_MAX`)
  - **Problema real:** Se o proxy não repassar o IP real corretamente (ou vários clientes estiverem atrás do mesmo NAT corporativo/CGNAT), todos caem na mesma chave `ratelimit:local:...` e um usuário abusivo bloqueia todos os outros.
  - **Solução sênior:** Usar chave composta (`user_id` autenticado quando disponível + IP real via `X-Forwarded-For` confiável) e limites diferentes por rota (mais restrito em `/shop/report/sales` e `/ticket/reservation`, mais folgado em `GET`).
