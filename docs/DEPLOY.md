# Foco — recuperação e publicação

## Diagnóstico de 24/12/2026

O [login](https://foco-pomodoro.gabrielamarals.workers.dev/login) respondeu HTTP 200. O Cloudflare Worker serve React, Next.js e Vinext e encaminha `/api` ao FastAPI no Render. Os pedidos a `/api/health`, `/api/auth/me` e ao [health direto](https://foco-api-thc3.onrender.com/health) excederam o tempo de espera.

O [log do Render](https://dashboard.render.com/web/srv-d9r3h14s728c73cu7pcg/logs) confirmou `psycopg.OperationalError: failed to resolve host` para o endereço interno do PostgreSQL. A API sai com código 1 ao executar Alembic antes de iniciar o Uvicorn. O último deploy bem-sucedido foi `ed3218d`. A falha ocorre antes da autenticação. O serviço usava PostgreSQL via SQLAlchemy e psycopg.

O [Blueprint](https://dashboard.render.com/blueprint/exs-d9r3elfqj5pc73amfdkg/syncs) criou `foco-database` em agosto de 2026. Em dezembro, a lista completa do workspace só mostrou `foco-api`. A expiração é a explicação provável. O PostgreSQL gratuito do Render expira em 30 dias e o provedor exclui os dados após mais 14 dias sem upgrade. O painel não mostrou uma confirmação explícita da exclusão. [Política do Render](https://render.com/docs/free)

O banco antigo não está disponível para exportação no painel. O proprietário informou que não tem backup e a busca local não encontrou uma cópia do Foco. O plano gratuito não inclui recuperação automática. Se o provedor já excluiu o banco, é preciso uma cópia anterior para recuperar contas, sessões, perfis, metas, categorias e preferências. Com o Neon vazio, será necessário cadastrar as contas novamente. [Backups do Render](https://render.com/docs/postgresql-backups)

## Correções

- O Blueprint usa um PostgreSQL externo em `DATABASE_URL`. Em produção, a API exige PostgreSQL, valida TLS no Neon e verifica tabelas no `/health`. SQLite continua disponível no desenvolvimento.
- A revisão 01 cria o esquema atual. A 04 tentava criar novamente `client_session_id`, causando `DuplicateColumn` em PostgreSQL. Agora ela inspeciona o esquema e só cria o que falta. As revisões 02 e 03 preservam os usuários. O Alembic serializa as migrações PostgreSQL e interrompe a inicialização se encontrar tabelas sem histórico.
- O login mantém Argon2id, tokens aleatórios com hash SHA-256 no banco e cookies HttpOnly de 30 dias. Produção exige HTTPS. O Google exige e-mail verificado e a API protege a associação existente com a conta Google.
- O Worker restringe o destino do proxy e o login informa indisponibilidade temporária. O frontend também recebeu correções de tipos.

## Publicação gratuita

1. Crie um projeto vazio no [Neon](https://console.neon.tech/) no plano Free, preferencialmente na região próxima de Oregon. Em **Connect**, selecione a conexão direta, com TLS, e copie a URI inteira. A conexão direta permite usar o bloqueio de migração. Guarde a URI apenas nos segredos do serviço.
2. Se houver dados em qualquer banco de origem ou destino, faça e valide o backup antes de continuar. Para um projeto vazio, confirme que o banco selecionado está vazio.
3. Em **Render → foco-api → Environment**, substitua `DATABASE_URL` pela URI do Neon. Para um serviço já criado, `sync: false` exige atualização manual no painel. Salve sem disparar o deploy antigo. [Variáveis no Blueprint](https://render.com/docs/blueprint-spec)
4. Integre a correção à `main` e confira a sincronização automática de `foco-pomodoro-beta`. Se necessário, use **Manual Sync** e **Deploy latest commit**. O Render instala `requirements.txt` e executa `alembic upgrade head` antes do Uvicorn. Confira nos logs a revisão `20260807_04` e a inicialização da API.
5. O Worker atual pode continuar encaminhando as chamadas para o mesmo serviço. Para publicar também as melhorias do frontend, preserve a configuração protegida `API_ORIGIN` no Cloudflare. A partir de `frontend/`, use Node 22.13+ e pnpm, execute `pnpm install --frozen-lockfile` e `pnpm run deploy` com acesso à conta correta. Confira a configuração do Worker antes e depois do deploy.
6. Verifique o [health da API](https://foco-api-thc3.onrender.com/health) e o [health pelo Worker](https://foco-pomodoro.gabrielamarals.workers.dev/api/health). Ambos devem devolver HTTP 200 com `database: connected`. Sem sessão, `/api/auth/me` deve responder 401. Cadastre uma conta, faça login, registre um Pomodoro e confira o histórico após reiniciar a API. Teste Google separadamente se estiver configurado.

### Variáveis

| Local | Nome | Valor |
| --- | --- | --- |
| Render | DATABASE_URL | URI PostgreSQL direta do Neon com `sslmode=require` ou verificação mais forte |
| Render | ENVIRONMENT | production |
| Render | FRONTEND_URL e CORS_ORIGINS | https://foco-pomodoro.gabrielamarals.workers.dev |
| Render | COOKIE_SECURE e COOKIE_SAMESITE | true e lax |
| Render | GOOGLE_CLIENT_ID e GOOGLE_CLIENT_SECRET | Credenciais existentes, opcionais para login por senha |
| Render e Google Cloud | GOOGLE_REDIRECT_URI | https://foco-pomodoro.gabrielamarals.workers.dev/api/auth/google/callback |
| Worker | API_ORIGIN | https://foco-api-thc3.onrender.com |
| Frontend | NEXT_PUBLIC_API_URL | /api, padrão |
| Render | PORT | Fornecido automaticamente |

O navegador usa a mesma origem para o site e a API. O callback do Google precisa corresponder exatamente à URI autorizada no Google Cloud. A configuração local `VITE_API_ORIGIN` serve ao desenvolvimento.

## Backups e restauração

Use ferramentas PostgreSQL compatíveis com a versão do servidor. Configure a conexão em um serviço libpq local protegido, com credenciais em arquivo privado. Exemplo com o serviço `foco_origem` e um arquivo novo fora do Git.

```bash
umask 077
pg_dump --dbname=service=foco_origem --format=custom --no-owner --no-acl --file=foco-2026-12-24.dump
pg_restore --list foco-2026-12-24.dump
pg_restore --dbname=service=foco_teste --single-transaction --no-owner --no-acl foco-2026-12-24.dump
```

Use um destino de teste vazio. Verifique a revisão do Alembic, contagens por tabela e a leitura das sessões antes de trocar a conexão. Para uma migração real, suspenda as gravações durante a exportação final. Guarde uma cópia cifrada fora do servidor. Repita o backup diariamente. Se surgir um backup antigo depois de o novo banco receber cadastros, restaure em outro banco e reconcilie os registros antes de qualquer troca.

## Custos e limites

- **Recomendação imediata — R$ 0 dentro das cotas.** Mantenha o Worker, o Render Web Free e o Neon Free. O Render dorme após 15 minutos e pode demorar cerca de um minuto para voltar. As 750 horas mensais são compartilhadas por workspace. O Neon pausa o processamento após 5 minutos, preservando o armazenamento. O plano inclui 100 projetos, 100 CU-horas e 1 GB por projeto, 20 GB no total, 5 GB de tráfego público por projeto e até 6 horas de histórico para restauração. Workers Free oferece 100 mil requisições diárias. [Render](https://render.com/docs/free) · [Neon](https://neon.com/docs/introduction/plans) · [Pausa do Neon](https://neon.com/docs/introduction/scale-to-zero) · [Cloudflare](https://developers.cloudflare.com/workers/platform/pricing/)
- **Oracle Always Free — R$ 0 dentro da cota.** A1 ARM com até 2 OCPUs e 12 GB de RAM no total, sujeito à capacidade da região. A Oracle pode recolher a VM após sete dias com baixa utilização de CPU, rede e memória. Exige administração Linux e backups externos. [Oracle](https://docs.oracle.com/en-us/iaas/Content/FreeTier/freetier_topic-Always_Free_Resources.htm)
- **VPS Linux paga.** A Locaweb anuncia 1 GB por R$ 15,90/mês equivalentes no contrato de 24 meses, com renovação a R$ 23,92/mês. A opção de 2 GB renova a R$ 31,92/mês. A VPS paga costuma operar continuamente, sem pausa automática por ociosidade. Um GB é limitado para dez aplicações simultâneas. Considere domínio, backups e prazo contratado no orçamento. [Locaweb](https://www.locaweb.com.br/servidor-vps/)

Para dez projetos, as cotas gratuitas do Neon permitem separar bancos. O limite compartilhado do Render pode suspender todos os serviços gratuitos até o mês seguinte. Uma VM com recursos suficientes permite compartilhar a infraestrutura.

## VPS com Docker Compose

O Compose hospeda a API, o PostgreSQL com volume persistente e o Caddy com HTTPS automático. O frontend continua no Worker. Aponte o DNS do domínio da API para a VPS, libere portas 80 e 443 e instale Docker com Compose v2. Crie um `.env` privado na raiz com `API_DOMAIN` (apenas hostname), `FRONTEND_URL` (origem HTTPS do Worker) e `POSTGRES_PASSWORD` (senha aleatória hexadecimal, por exemplo via `openssl rand -hex 32`). Defina as credenciais Google se usadas.

```bash
docker compose config --quiet
docker compose up -d --build
docker compose ps
```

Confira `https://DOMINIO_DA_API/health` e atualize `API_ORIGIN` no Worker. Para outros projetos, mantenha um único Caddy nas portas públicas. Conecte cada API à rede `foco_web` com um apelido exclusivo e adicione um bloco no Caddyfile com o domínio e `reverse_proxy apelido:porta`. Recarregue o Caddy com `docker compose exec proxy caddy reload --config /etc/caddy/Caddyfile`. Use projetos Compose, redes privadas, credenciais e volumes separados para cada banco. Monitore memória e disco.

## Validação local

`python -m unittest discover -s tests -v` passou em oito testes, incluindo falha de conexão, cadastro, senha incorreta, logout, isolamento, idempotência e persistência entre processos. O mesmo fluxo de migração e reinício passou em PostgreSQL 17 local descartável. Para repetir, defina `TEST_DATABASE_URL` exclusivamente para um banco vazio de testes e execute `python tests/test_restart.py`.

No frontend, build e TypeScript passaram. O lint reportou quatro avisos preexistentes de dependências de hooks. O Compose passou em `config --quiet`. A execução dos contêineres depende do Docker Desktop, que estava desligado. A validação pública do login depende do novo banco.
