# Publicar o fithook em dois serviços

O Easypanel recebe HTTPS em **fithook.com.br** e envia o tráfego para o frontend Nginx na porta **8080**. O navegador usa o mesmo endereço para a interface e a API. O Nginx encaminha `/api/` e `/hooks/` por HTTP ao backend na porta **4173**. O banco SQLite permanece no volume do backend.

## 1. Preparar a troca

- Use o mesmo projeto do Easypanel para os dois serviços. Preserve o App do backend. Confira o nome interno na rede do projeto e a montagem atual em `/data`.
- Confira se o commit a ser publicado está na branch usada pelo Easypanel. Os dois serviços devem usar a mesma versão de `thekiqdev/fithook`, com contexto de build na raiz. A branch local usada neste roteiro é `v1`.
- Guarde a configuração e a versão atuais. No terminal do backend faça um backup com nome novo, por exemplo `npm run backup -- /data/antes-do-dominio.sqlite`. Guarde uma cópia verificada fora do volume antes de atualizar o serviço.
- No DNS, aponte o registro A de `@` para o IPv4 público do servidor Easypanel. Para usar `www`, crie o CNAME `www` apontando para `fithook.com.br`. Confira se registros AAAA existentes chegam ao mesmo servidor. Preserve registros de e-mail.
- Prepare os dois serviços antes da troca. Há uma janela de indisponibilidade se a origem do backend mudar antes de o novo frontend estar acessível. Planeje a atualização dos webhooks existentes junto com a troca.

## 2. Backend existente

Use o builder Dockerfile com caminho `dockerfile.back`. Preserve uma réplica, a montagem persistente atual e a permissão de escrita para o usuário do Node. Evite executar duas versões simultâneas sobre o arquivo SQLite.

Em **Environment**, mescle os valores de [.env.back.example](../.env.back.example) com os atuais. As linhas necessárias para o domínio são

```dotenv
NODE_ENV=production
PORT=4173
PISTA_LISTEN_ADDRESS=0.0.0.0
PISTA_DATA_DIR=/data
FITHOOK_HTTPS_PROXY=1
FITHOOK_BILLING_PROXY_HOST=tasks.agenciadev_fithook-front
PISTA_PUBLIC_ORIGIN=https://fithook.com.br
PISTA_WEBHOOK_ORIGIN=https://fithook.com.br
```

Use as origens por extenso, sem barra final. A variável `$(PRIMARY_DOMAIN)` do backend pode continuar apontando para o endereço antigo do Easypanel. O backend verifica o host da requisição e a origem das operações de escrita. Uma divergência pode gerar **Endereço inválido** ou **Origem inválida**.

Preserve os valores existentes das integrações, o segredo dos webhooks e a chave de cifragem. As linhas comentadas do exemplo são opcionais. As chaves do Asaas são configuradas pelo superadmin.

**Cartão com IP dinâmico.** Substitua `FITHOOK_BILLING_PROXY_IP` por `FITHOOK_BILLING_PROXY_HOST` no backend uma única vez. Use o nome do frontend conforme o exemplo acima, sem porta. O [DNS do Docker Swarm](https://docs.docker.com/engine/swarm/networking/) retorna os endereços das réplicas em execução pelo prefixo `tasks.`. O backend consulta esses registros na rede privada ao verificar o cartão e novamente antes de enviar a assinatura. O nome tem precedência sobre o IP fixo. Se a consulta falhar, o cartão fica indisponível até que a origem possa ser confirmada. O Pix continua independente.

Use a rede privada do projeto e permita acesso ao frontend somente pela borda confiável que substitui `X-Real-IP` pelo IP verificado do visitante. Mantenha o backend interno. Em uma instalação sem Swarm, use o alias DNS privado exclusivo de cada contêiner nos dois exemplos, sem o prefixo `tasks.`. A descoberta utiliza o DNS Docker em `127.0.0.11` e endereços IPv4 privados.

O backend aplica as migrações na inicialização. Para executar a migração manualmente na shell da nova versão, use `npm run migrate`. Não crie outro volume ou outra instância de banco para o frontend.

## 3. Novo App de frontend

1. Crie um App, por exemplo `fithook-front`. Selecione a mesma origem Git e o caminho `dockerfile.front`.
2. Em **Environment**, cole as duas variáveis de [.env.front.example](../.env.front.example).

```dotenv
FITHOOK_PUBLIC_HOST=fithook.com.br
FITHOOK_BACKEND=tasks.agenciadev_fithook:4173
```

O segundo valor é um exemplo para o projeto `agenciadev` e serviço `fithook`. O prefixo `tasks.` encaminha a requisição diretamente ao contêiner do backend para preservar o IP de origem do Nginx. Antes de mudar um destino em uso, confira com `getent hosts tasks.agenciadev_fithook` no terminal do frontend. Se não houver resposta, mantenha o destino funcional e confira o nome do serviço e a rede. Mantenha todas as credenciais no backend.

3. Em **Domains**, configure `fithook.com.br` como principal, caminho `/`, HTTPS habilitado, destino interno **HTTP** na porta **8080**. Configure também `www.fithook.com.br` com o mesmo destino e certificado HTTPS se for usar o redirecionamento. O Nginx responde com 308 para o domínio principal.
4. Se o domínio já estiver atribuído ao backend, transfira a rota para o frontend durante a troca. Evite manter duas rotas para o mesmo host e caminho. A porta 4173 fica na rede interna.
5. Publique as configurações do backend e do frontend. Acompanhe os logs de inicialização e os certificados. A troca de domínio exige novo login.

## 4. Conferir e recuperar

| Verificação | Resultado esperado |
| --- | --- |
| [Saúde do frontend](https://fithook.com.br/healthz) | HTTP 200 com `ok` |
| [Catálogo da API](https://fithook.com.br/api/public/plans) | HTTP 200 com JSON, mesmo quando o catálogo estiver vazio |
| [Sessão em janela anônima](https://fithook.com.br/api/state) | HTTP 401 antes do login |
| [www](https://www.fithook.com.br/) | Redirecionamento para o domínio principal se o alias estiver configurado |
| Conta existente | Login, unidades, planos e dados preservados |
| Superadmin → Configurações → Integrações → Pagamentos → Asaas | IP para cartão · Recebido · Automático via DNS |

Um 502 na API com `/healthz` funcionando pede conferência do nome interno, porta, rede e logs do backend. Um 421 indica que o host chegou ao Nginx sem corresponder ao domínio configurado. O domínio automático do frontend só funciona se for o host configurado. Um 403 com **Endereço inválido** pede conferência de `PISTA_PUBLIC_ORIGIN` e `FITHOOK_PUBLIC_HOST`.

Atualize os destinos de webhook nas integrações que já recebem eventos. Alterar a variável do servidor não atualiza automaticamente os cadastros externos. Confira a URL HTTPS no superadmin antes de sincronizar o Asaas. Verifique os endereços das operadoras antes de desativar o domínio antigo. Evite registrar URLs de convite e webhook nos logs de borda.

Se o frontend falhar, o backend também serve a interface. Como contingência, transfira temporariamente o domínio principal para HTTP 4173 do backend mantendo a mesma origem pública. Para voltar ao domínio antigo, restaure também as origens anteriores e os respectivos webhooks. Não execute uma versão antiga sobre um esquema de banco incompatível.

## 5. Limites e ensaio local

Publique primeiro o backend e depois o frontend da mesma revisão. Confira se `/api/public/plans` responde com `onboarding` igual a `true`. Em janela anônima, clique em **Criar conta** e confirme a abertura de `/#cadastro`. O fluxo é habilitado por padrão. Em **Superadmin → Planos**, publique uma opção gratuita ou com dias de teste e inclua **Integrações** para exibir TotalPass e Wellhub. Sem ofertas, o cadastro aguarda na etapa Plano. A contratação pública não aceita pagamentos de sandbox. As cobranças reais começam desativadas. Siga o [roteiro de homologação e ativação](memoria-pagamentos.md) para liberar cartão e Pix Automático.

Com Docker disponível, rode `npm run test:docker` na raiz do projeto. O ensaio usa os arquivos de exemplo, uma rede Docker isolada com aliases de teste e um banco descartável. Ele substitui o frontend mantendo o backend ligado, confere o reconhecimento do novo IP e a recusa de cabeçalhos diretos. Também verifica o host, o redirecionamento, a sessão, a API e a recusa de webhook sem autenticação. A rede Swarm do servidor, a borda HTTPS e a entrega por operadoras precisam de validação no ambiente real.

Consulte [App Service no Easypanel](https://easypanel.io/docs/services/app) para configuração de build, ambiente, domínios e volumes.
