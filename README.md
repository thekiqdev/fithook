# fithook

Protótipo local para testar a chegada de alunos na JV Futevolei. A unidade inicia com alunos fictícios, pacotes particulares pagos por Pix simulado e vínculos de demonstração com TotalPass e Wellhub. A Arena Central e o Estúdio Norte também estão disponíveis no seletor de unidades. Os registros persistem em SQLite, em `.data/pista.sqlite`.

## Executar

Use Node.js 22.13 ou superior. Na pasta do projeto, execute `npm start` e abra [o painel local](http://127.0.0.1:4173). A variável `PORT` permite selecionar outra porta. Para rodar o teste de integração com uma base temporária, execute `npm test`.

## Publicar no Easypanel

Para o MVP, um serviço **App** com `dockerfile.back` serve a interface, a API e os webhooks no mesmo domínio. O banco é SQLite e usa uma única réplica do backend. [Configuração de serviços App](https://easypanel.io/docs/services/app)

1. Selecione a origem GitHub `thekiqdev/fithook`, branch `v1` para a versão com Agenda, contexto na raiz do repositório e builder Dockerfile. Informe o caminho `dockerfile.back`.
2. Em Storage, monte um volume persistente em `/data`. Se usar um diretório do servidor, conceda escrita ao usuário da imagem (UID 1000). Configure uma réplica e desative a sobreposição de versões durante o deploy.
3. Em Domains, defina o domínio principal com HTTPS e destino interno **HTTP, porta 4173**. Em Environment, configure `PISTA_PUBLIC_ORIGIN=https://$(PRIMARY_DOMAIN)`. O proxy do Easypanel termina o TLS. A imagem exige a origem HTTPS e inicia com login obrigatório.
4. Clique em **Deploy**. O backend aplica as migrações pendentes antes de aceitar conexões. A shell do serviço também oferece o comando `npm run migrate`. Se o banco já existir, faça um backup antes do primeiro deploy. A migração atualiza o esquema do arquivo `/data/pista.sqlite` e preserva os registros. Para levar uma base de outra máquina, transfira um backup verificado separadamente para o volume antes de iniciar o serviço.
5. Abra o domínio, crie a conta da unidade e confira o acesso após reiniciar o serviço. Um volume novo em produção inicia vazio. Para receber check-ins oficiais, configure também `PISTA_WEBHOOK_ORIGIN` com a mesma origem e as credenciais da operadora descritas abaixo.

**Frontend separado (opcional).** Crie um segundo App com o mesmo repositório e `dockerfile.front`. Aponte o domínio público para a porta HTTP **8080** desse serviço. No front configure `FITHOOK_BACKEND=<host-interno-do-backend>:4173` usando o nome interno fornecido pelo painel. No back informe em `PISTA_PUBLIC_ORIGIN` a URL HTTPS **do frontend** por extenso. O Nginx encaminha `/api/` e `/hooks/` pela rede do projeto e preserva o domínio usado pelos cookies e convites. O volume e as credenciais ficam no backend. Publique o backend primeiro.

## Agenda de reservas

Em **Agenda**, a equipe consulta as reservas da unidade em períodos de sete dias, no horário de São Paulo. A situação exibida é a última recebida da operadora. Cancelamentos atualizam a mesma reserva. A presença e o ranking continuam dependendo da chegada do aluno.

**TotalPass.** Com aulas disponíveis no app e acesso à API Booking, abra **Agenda → TotalPass → Conectar** como administrador e informe a `place_api_key`. O backend usa `PISTA_TOTALPASS_PARTNER_KEY`, `PISTA_WEBHOOK_ORIGIN` e `PISTA_WEBHOOK_SECRET`. Ele cadastra um webhook próprio para reservas e importa as do dia e dos seis dias seguintes. Se encontrar outro endereço de Booking, a conexão é interrompida para preservar o serviço atual. Unidades que exigem confirmação da vaga precisam manter o responsável por essa aprovação. [API de Booking](https://ajuda.totalpass.com.br/hc/pt-br/articles/48923933171483) · [Consulta de reservas](https://dev.totalpass.com/reference/get_partner-slot)

**Wellhub.** Habilite o produto Booking com o Wellhub e configure o Gym ID em `PISTA_WELLHUB_UNITS`. Use `FITHOOK_WELLHUB_BOOKING_TOKEN` e `FITHOOK_WELLHUB_BOOKING_SIGNING_KEY` quando as credenciais de Booking forem específicas. Se forem compartilhadas, o backend usa `PISTA_WELLHUB_TOKEN` e `PISTA_WELLHUB_SIGNING_KEY`. O ambiente segue `PISTA_WELLHUB_ENV` e inicia em sandbox. Em **Agenda → Wellhub → Conectar**, habilite o recebimento e copie o endereço exibido. Cadastre com a operadora o envio de solicitações, cancelamentos e cancelamentos tardios. Quando o cadastro pedir rotas por evento, acrescente `/booking/requested`, `/booking/cancelation` e `/booking/lateCancelation` ao endereço exibido. A agenda passa a registrar os eventos entregues após a ativação. Enquanto busca os dados da aula, mostra **Horário a confirmar**. [Eventos de Booking](https://developers.wellhub.com/product/booking-api/1.0/webhooks)

O Wellhub exige uma decisão do integrador responsável em até 15 minutos. Este fluxo do fithook acompanha as solicitações. Combine o encaminhamento dos eventos com o integrador que já confirma as vagas antes de alterar o destino de produção. Se o fithook for o único integrador da unidade, conclua o fluxo de aprovação antes de ativar reservas reais. [Guia de Booking do Wellhub](https://developers.wellhub.com/product/booking-api/1.0/getting-started)

Para conferir a ativação em homologação, faça uma reserva pelo aplicativo da operadora para uma aula existente, confira o aluno e o horário na Agenda e cancele a mesma reserva pelo aplicativo. A equipe deve encontrar uma única linha atualizada, e o total de presenças deve permanecer igual.

## Turno acompanhado na JV

Abra **Hoje → Roteiro do turno**. Use as fichas fictícias para testar planos e Pix, chegadas por operadora e fechamento do ranking. Depois de cada atividade, abra **Registrar resultado** e descreva qualquer dificuldade observada. Todos os perfis da equipe da unidade consultam as mesmas observações. Ao iniciar outro dia, o seletor **Consultar turno** permite rever os resultados anteriores. As datas seguem o horário de São Paulo.

## Testar uma primeira visita

1. Em **Hoje**, clique em **Registrar chegada**. Para testar um pacote, escolha Júlia Reis e confira o saldo antes de confirmar. Para testar o primeiro acesso de uma operadora, clique em **Simular primeira visita**, selecione a operadora e informe um identificador fictício novo. Deixe a presença registrada para testar a confirmação após o cadastro.
2. Na entrada com a situação **Aguardando cadastro**, clique em **Vincular**. Se o aluno já tiver ficha, selecione-a e confirme. No primeiro cadastro, use **Cadastrar novo aluno**. A visita passa para **Confirmado** quando houver presença e a simulação da operadora estiver ativa dentro do prazo.
3. Para testar a presença separadamente, simule outra visita com o mesmo identificador e desmarque a presença. A recepção pode registrar a chegada pelo painel.
4. Em **Alunos**, abra o convite em outra aba para testar o autocadastro. Pausar o cadastro também pausa o convite. Em **Integrações**, pause ou reative cada simulador por unidade.

Em **Alunos**, busque pelo nome ou pelo identificador de qualquer operadora. Clique no nome para abrir a ficha, consultar as entradas e o plano particular ou adicionar um vínculo. O professor pode selecionar a origem da visita na chegada de quem tem mais de uma forma de acesso.

## Cadastro, equipe e planos

Em **Entrar → Criar conta**, informe o responsável, o nome da conta cliente e o nome da primeira unidade. Guarde o código de recuperação exibido após o cadastro.

Em **Minha conta → Convidar equipe**, o administrador gera um link individual para professor ou recepção. Abra o convite em outra sessão do navegador para testar um segundo perfil. Professores podem cadastrar planos e registrar recebimentos. A recepção pode cadastrar alunos e confirmar a presença.

Para abrir outra unidade com a mesma conta, clique no nome da unidade no topo e selecione **＋ Adicionar unidade**, a última opção. Informe o nome e confirme. A nova unidade abre imediatamente, sem cobrança. A conta que a criou é sua administradora. Cada unidade tem seus próprios alunos, equipe, planos, agenda e integrações.

### Superadmin da plataforma

Em **Planos → Criar plano**, informe o nome, o preço total mensal, anual ou ambos e os dias de teste grátis. Zero dias inicia o vínculo sem teste. Em **Contas clientes → Plano da conta**, selecione o plano e o período para todas as unidades daquele cliente. O prazo de teste começa no primeiro vínculo. Alterar o catálogo preserva os preços já vinculados, e trocar o plano da conta preserva o término original do teste. Após esse prazo, a ficha indica **Teste encerrado**. A gestão é manual, sem cobrança ou bloqueio automático.

O superadmin entra em **Contas clientes**. Selecione uma conta para editar o nome do negócio, o nome do responsável e o e-mail de login, adicionar ou renomear unidades e gerenciar suas integrações. **Alterar senha** encerra as sessões do titular e exibe um novo código de recuperação para entregar a ele. Alterar o e-mail também encerra as sessões. Logins com privilégio de plataforma têm suas credenciais protegidas neste painel.

Dentro de cada unidade, **Vincular** e **Desvincular** atuam sobre o canal escolhido, check-in ou agenda. Para a TotalPass, informe a chave da unidade. O fithook verifica o destino cadastrado antes de solicitar a remoção do webhook correspondente. Para o Wellhub, o superadmin pode informar o Gym ID pelo painel. O valor é salvo por ambiente e tem prioridade sobre o valor padrão de `PISTA_WELLHUB_UNITS`. A desvinculação interrompe o recebimento no fithook. O encaminhamento externo é ajustado com o Wellhub. O histórico das reservas e visitas é preservado. [Webhook de check-in da TotalPass](https://dev.totalpass.com/reference/delete_partner-webhook-delete-type) · [Webhook de reservas da TotalPass](https://dev.totalpass.com/reference/delete_partner-webhook)

Para habilitar o acesso, execute o comando abaixo na **shell do backend** do ambiente desejado.

```sh
npm run superadmin -- interno admin@fithook.com.br
```

Se o e-mail for novo, o comando cria um login de plataforma sem unidades e exibe uma única vez o código para definir a senha em **Recuperar acesso**. Para um login existente, o modo `interno` preserva a senha e os dados das unidades. Para promover um titular que também deve constar na lista de clientes, use `conceder`. Para retirar o privilégio, use `revogar`. Atualize a página após a mudança.

Em **Planos → Criar plano**, informe o nome, o preço total e o tipo. Um plano mensal dá acesso até a renovação no mês seguinte. No plano por aula, informe a quantidade de créditos (um para aula avulsa). Em **Vincular aluno**, confirme o recebimento manual via Pix. Um aluno com operadora e plano próprio pode escolher a origem ao registrar a chegada. O saldo particular é consumido apenas em visitas por aula lançadas no plano próprio.

## Antes do piloto real

### Ativação das operadoras

Em **Integrações → Ver ativação**, a equipe acompanha os passos da unidade. Na JV de demonstração, **Simular chegada** permite ensaiar a recepção com um identificador fictício. Em uma unidade privada, o administrador pode conectar a operadora quando as credenciais estiverem disponíveis no servidor.

- **Recebimento.** Use `PISTA_WEBHOOK_ORIGIN` com a origem HTTPS pública, sem barra final. Ao disponibilizar somente os webhooks por proxy, encaminhe as requisições POST de `/hooks/` ao serviço local e oculte esses caminhos nos logs de acesso. No modo HTTPS nativo use a mesma origem do painel para receber esses eventos. Use uma instância do servidor por banco SQLite.
- **TotalPass.** Configure `PISTA_TOTALPASS_PARTNER_KEY` e `PISTA_WEBHOOK_SECRET` no servidor. Use pelo menos 32 caracteres aleatórios para o segredo do endereço e preserve-o entre reinícios. O administrador informa a chave da unidade na aba Integrações. O fithook autentica as chaves, consulta os webhooks e registra o endereço exclusivo da unidade. A chave da unidade e o token de gestão ficam apenas na memória durante essa operação. A validação aceita o endereço HTTPS de confirmação no domínio `gym-service-api.totalpass.com`. Confira o endereço entregue à unidade durante a homologação. [API de check-in da TotalPass](https://ajuda.totalpass.com.br/hc/pt-br/articles/48920022036635)
- **Wellhub.** Configure `PISTA_WELLHUB_TOKEN`, `PISTA_WELLHUB_SIGNING_KEY` e `PISTA_WELLHUB_UNITS`. Este último é um objeto JSON que associa o ID local de cada unidade privada ao Gym ID atribuído pelo Wellhub, por exemplo `{"4":"123456"}` com IDs fictícios. Cadastre com a operadora o endereço `/hooks/wellhub` na origem pública e habilite o vínculo em Integrações. A validação usa o sandbox por padrão. Use uma base e credenciais separadas com `PISTA_WELLHUB_ENV=production` ao iniciar a produção. O fluxo implementado é o registro presencial em aula (*Attendance Trigger*). Confirme com a equipe Wellhub o segundo modo exigido no processo de certificação. [Guia de controle de acesso](https://developers.wellhub.com/product/access-control-api/1.0/getting-started) · [Eventos de check-in](https://developers.wellhub.com/product/access-control-api/1.0/check-in-webhook)

Uma visita recebida aparece em **Hoje**. Na primeira visita, vincule o identificador à ficha. Quando o aluno chegar, use **Registrar presença** para que o fithook envie a validação à operadora. O estado **Confirmado** exige a resposta HTTP de sucesso. Um retorno inesperado ou uma interrupção após o envio gera **Conferir no portal**. A equipe deve verificar essa entrada antes de qualquer nova validação. Reenvios do mesmo evento reutilizam a visita registrada.

### Conferência do piloto

Para repetir o ensaio com dados fictícios, execute `npm run piloto`. O teste cria uma unidade temporária, usa perfis distintos de professor e recepção, registra um mensal e uma aula avulsa com Pix simulado e confere as seis entradas do turno. Depois restaura a base em outra instância, entra com a conta da recepção e verifica os cadastros, os planos, os saldos e o ranking. As duas instâncias usam bancos temporários próprios.

Na aba **Alunos**, o professor também pode abrir a ficha de quem precisa de um plano, selecionar **Vincular plano**, escolher o plano e registrar o recebimento do Pix.

### Cópia e restauração do banco

Na pasta do projeto, use `npm run backup -- .data/turno-01.sqlite` para salvar uma cópia consistente do banco em uso. O comando usa `PISTA_DATA_DIR` para localizar a base, com padrão em `.data`. A pasta de destino deve existir. Para guarda durável, escolha um destino em armazenamento protegido separado da máquina do piloto. A cópia contém os dados de todas as unidades.

Para conferir a recuperação, execute `npm run restore -- .data/turno-01.sqlite .data/turno-restaurado`. A restauração cria uma pasta nova e verifica a integridade do SQLite e os vínculos entre tabelas. Em uma sessão separada do PowerShell, rode a cópia em outra porta:

```powershell
$env:PISTA_DATA_DIR = (Resolve-Path '.data/turno-restaurado').Path
$env:PORT = '4175'
npm start
```

Para o ensaio, use uma sessão sem credenciais de operadoras e mantenha os webhooks apontados para o serviço original. Abra o painel da cópia, entre com uma conta da unidade e confira o último turno. Em uma recuperação real, confira no portal as visitas posteriores ao horário do backup antes de reativar os conectores.

Em **Ranking**, selecione o mês e clique no nome para conferir as presenças particulares que compõem a posição. O período usa o horário de São Paulo. Quem tem a mesma contagem divide a posição. Para corrigir uma presença particular, use **Estornar** no detalhe do ranking, na ficha do aluno ou nas entradas de hoje. O sistema guarda o motivo no histórico e devolve o crédito ao pacote original quando aplicável.

O [plano de lançamento do MVP](docs/plano-mvp.md) reúne as sete etapas e acompanha a definição da unidade piloto e o credenciamento do fithook.

A prévia padrão usa a interface de rede local. As unidades de demonstração ficam abertas para testes com dados fictícios. As unidades criadas por conta exigem login e vínculo de equipe. Os convites da prévia funcionam neste computador.

### HTTPS para uma futura implantação

O servidor também aceita TLS nativo. Configure `PISTA_PUBLIC_ORIGIN` com a origem HTTPS exata, inclusive a porta se for diferente de 443, sem barra final. Aponte `PISTA_TLS_CERT_FILE` para a cadeia de certificados PEM do domínio e `PISTA_TLS_KEY_FILE` para a chave PEM correspondente. Use `PORT` para escolher a porta de escuta. A interface padrão continua em `127.0.0.1`. Na hospedagem escolhida, `PISTA_LISTEN_ADDRESS` seleciona a interface do servidor TLS. Reinicie o processo após renovar os arquivos de certificado.

Nesse modo, a página inicial pede login, o painel mostra as unidades vinculadas à conta e os convites de aluno abrem somente o cadastro da unidade convidante. Os cookies de sessão usam o atributo `Secure`. O ensaio automatizado gera um certificado temporário com OpenSSL e verifica a conexão TLS local, os dois tipos de convite e o registro colaborativo das observações.

Para operar com alunos reais, disponibilizar o serviço em HTTPS, habilitar entrega e verificação de e-mail, estabelecer o tratamento dos dados pessoais e concluir a homologação dos conectores oficiais. A produção deve confirmar a visita somente após a resposta da operadora e a verificação presencial aplicável.
