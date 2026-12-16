# fithook

Protótipo local para testar a chegada de alunos na JV Futevolei. A unidade inicia com alunos fictícios, pacotes particulares pagos por Pix simulado e vínculos de demonstração com TotalPass e Wellhub. A Arena Central e o Estúdio Norte também estão disponíveis no seletor de unidades. Os registros persistem em SQLite, em `.data/pista.sqlite`.

## Executar

Use Node.js 22.13 ou superior. Na pasta do projeto, execute `npm ci --ignore-scripts` para instalar o leitor Excel e depois `npm start` e abra [o painel local](http://127.0.0.1:4173). A variável `PORT` permite selecionar outra porta. Para rodar o teste de integração com uma base temporária, execute `npm test`.

## Publicar no Easypanel

O domínio principal é [fithook.com.br](https://fithook.com.br). O frontend Nginx atende a interface, encaminha `/api/` e `/hooks/` ao backend pela rede interna e redireciona `www.fithook.com.br` para o domínio principal.

| Serviço App | Dockerfile na raiz | Porta HTTP | Ambiente |
| --- | --- | --- | --- |
| Backend existente | [dockerfile.back](dockerfile.back) | 4173 interna | [.env.back.example](.env.back.example) |
| Frontend novo | [dockerfile.front](dockerfile.front) | 8080 | [.env.front.example](.env.front.example) |

Siga o [roteiro de implantação no Easypanel](docs/easypanel.md) para conferir o host interno, manter o volume SQLite e trocar o domínio com segurança. Se usar apenas o backend, ele também serve a interface na porta 4173 e aceita o domínio exato definido em `PISTA_PUBLIC_ORIGIN`.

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

O [plano de contratação e primeiro acesso](docs/plano-contratacao.md) acompanha o fluxo da landing page até o painel. Os botões da landing page abrem o cadastro em etapas no ambiente local e em produção. Sem ofertas, a conta fica salva na etapa Plano até o superadmin publicar uma opção. Se o plano incluir Integrações, a ativação abre a configuração dos check-ins da TotalPass e do Wellhub para a primeira unidade. O titular pode selecionar **Configurar depois** em cada tela e retomar em **Integrações**. A opção **Verificar novamente** atualiza a situação do servidor. Só uma conexão configurada permite acompanhar a chegada do primeiro evento.

**Minha conta → Resumo** · O titular pode escolher uma oferta se a conta ainda não tiver plano. Quando já há plano, o cartão mostra o valor do ciclo e a próxima cobrança registrada. O fim do teste grátis é uma informação separada da cobrança. Sem fatura aberta ou vencimento informado pela assinatura, a tela não estima uma data. O titular pode contratar por cartão recorrente ou Pix. Ligar ou desligar o Pix Automático na primeira cobrança pendente troca o QR e o código copia e cola no próprio Resumo. Veja o [roteiro de homologação e ativação](docs/memoria-pagamentos.md). **Planos** mantém a gestão dos módulos e **Faturas** mostra o histórico.

**Primeiro acesso** · Em **Hoje**, o titular vê as próximas ações para registrar a primeira presença e as conexões pendentes conforme os módulos da unidade. **Dispensar** oculta o guia nessa unidade, inclusive nos próximos acessos. Para reativá-lo, use **Minha conta → Mostrar orientações em Hoje**.

**Validade do teste grátis na contratação** · Um plano pago com dias de teste libera os módulos ao confirmar, sem cartão. O servidor calcula o prazo uma vez por conta, em dias completos de 24 horas. O mesmo fim se aplica a todas as unidades. Editar a oferta, voltar a entrar ou trocar o ciclo não renova o prazo. Consulte o fim em horário de Brasília em **Hoje** ou **Minha conta → Planos**. Ao vencer, permanecem acessíveis a conta, as faturas e a regularização. Planos de preço zero são gratuitos. O cadastro público não ativa ciclos pagos sem teste enquanto o checkout real estiver desabilitado. O sandbox de contratação é exclusivo do piloto local. Os vínculos manuais anteriores são preservados.

Execute `node --test test/onboarding.test.mjs` para simular a passagem do tempo, a ativação, o vencimento e os pagamentos em memória. O teste não usa credenciais reais.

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

O [plano de integração da TotalPass e do Wellhub](docs/plano-operadoras-repasses.md) detalha o painel unificado da unidade e a implantação de **Financeiro → Repasses**, da previsão à conciliação dos depósitos.

### Painel unificado e base de repasses

A migração v12 (`npm run migrate`) inclui **Repasses** desativado. Para um piloto, habilite o módulo em **Superadmin → Configurações → Módulos**, defina preço e disponibilidade e inclua-o no plano escolhido. Ao ativar o módulo, ele também fica disponível como adicional para os titulares de planos que não o incluam. Nenhum plano ou adicional é contratado pela migração. Apenas o administrador da unidade com acesso ao módulo vê **Financeiro → Repasses**. A versão 14 inclui contratos, previsão e projeção mensal. A versão 15 registra os demonstrativos. A versão 16 inclui a conciliação e a conferência manual do extrato.

Use `FITHOOK_TOTALPASS_ENVIRONMENTS` no backend para classificar os eventos novos por ID local da unidade. Um exemplo fictício é `{"4":"sandbox","5":"production"}`. A configuração identifica o tipo de uso e mantém os mesmos endereços da API. Sem classificação explícita, os eventos da TotalPass ficam fora da contagem de produção. A classificação do Wellhub segue `PISTA_WELLHUB_ENV`. Registros históricos sem classificação são preservados. Confira entradas pendentes no portal antes de trocar o ambiente.

Em **Hoje**, selecione a origem e abra a ficha pelo nome. Em **Agenda**, a equipe pode vincular uma reserva a um check-in já confirmado do mesmo dia, unidade, operadora e ambiente. Confira a identidade com o aluno antes de salvar. O vínculo pode ser removido e não altera a reserva na operadora, o check-in ou os créditos particulares.

A prévia padrão usa a interface de rede local. As unidades de demonstração ficam abertas para testes com dados fictícios. As unidades criadas por conta exigem login e vínculo de equipe. Os convites da prévia funcionam neste computador.

### Indicadores de repasses

O administrador com acesso ao módulo encontra o painel em **Financeiro → Indicadores** (`#financeiro/repasses/indicadores`). Escolha um mês final, um intervalo de 1, 3, 6 ou 12 meses e a operadora. O padrão usa os últimos seis meses, incluindo o atual, e as duas operadoras. Clique nos cartões ou nos meses do gráfico para conferir a composição e abrir o resumo ou a conciliação correspondente.

- O painel usa a competência das visitas e preserva os valores dos meses fechados. **Recebido** soma depósitos atribuídos à competência. O caixa por data de crédito fica na aba **Conciliação**. **A receber** soma saldos positivos com líquido informado. Excedentes permanecem separados.
- **Divergências** conta cada par de mês e operadora com diferenças de cadastro, quantidade ou valores. O painel separa diferenças positivas e negativas. O traço indica informação indisponível. A cobertura considera os meses e operadoras do filtro. Os gráficos de participação priorizam o recebido e, na ausência de créditos, mostram o informado ou o previsto conforme indicado na legenda.
- **Média por visita** divide o líquido previsto dos meses com visitas remuneráveis pela quantidade dessas visitas. **Alunos no teto** soma as contagens por operadora no mês final. Uma ficha pode atingir o teto nas duas operadoras. Fechamentos antigos sem esse dado não são recalculados. A projeção se refere apenas ao mês atual quando ele está no intervalo e aberto.
- **Fontes e importações** indica as datas dos registros locais e permite pausar o CSV de visitas da operadora e, para Wellhub, a planilha de pagamentos. A pausa afeta a unidade inteira, inclusive prévias ainda não confirmadas. A retomada exige o administrador com acesso ao módulo. Lançamentos manuais, check-ins ao vivo, consultas e fechamentos continuam disponíveis.
- No piloto local sem valores líquidos, **Ver exemplo** abre uma simulação isolada e somente para leitura. Nenhuma conta recebe lançamentos fictícios. A opção fica desabilitada com origem pública ou ambiente de produção.

### Conciliação de repasses

Em **Financeiro → Repasses → Conciliação**, selecione a unidade e a competência das visitas. Cada operadora tem sua própria apuração. A diferença é o líquido do demonstrativo menos o líquido previsto. Um valor negativo indica que a operadora informou menos que o previsto. A aba mostra também os check-ins antes do teto, os remuneráveis, as deduções e as datas de pagamento. Abra **Conferir apuração** para ver a origem dos valores. Sem líquido informado ou sem previsão, a diferença fica em aberto.

Quando o Excel detalha os visitantes, o vínculo usa a ficha identificada na importação. Valores por visitante só são comparados na mesma base. Descontos, comissões ou ajustes globais impedem comparar um líquido individual com o bruto previsto. Visitantes sem ficha continuam visíveis. A situação da apuração independe do depósito.

1. Confira o extrato e use **Registrar depósito**. Informe data, valor e uma referência única na unidade. Para um crédito parcial, digite apenas o valor recebido. É possível dividir o valor integral entre até 12 competências distintas da mesma operadora, incluindo a selecionada. A soma tem de coincidir com o crédito. Cada competência deve ser anterior ou igual ao mês do crédito.
2. O saldo é o líquido informado menos os depósitos atribuídos à competência. Um valor negativo indica excedente. O caixa do mês usa a data bancária, inclusive para pagamentos de meses anteriores. A aba aceita crédito antes do demonstrativo. Para corrigir um erro, estorne o crédito inteiro com justificativa e use uma referência de correção distinta no novo registro. A operação é interna ao painel.
3. Use **Fechar período** depois de conferir. É necessário haver previsão e líquido informado. Pendências exigem justificativa e continuam visíveis. O fechamento preserva os valores da época e bloqueia alterações financeiras que afetem a competência. Novas visitas podem chegar normalmente e o painel sinaliza mudanças na apuração. Para recalcular ou registrar um novo depósito, reabra com justificativa. Para estornar um rateio, todas as competências envolvidas devem estar abertas.
4. **Exportar CSV** oferece pendências, demonstrativos vigentes, posição do fechamento por operadora e créditos do caixa por parcela. Os arquivos usam reais, separador de ponto e vírgula e UTF-8. Os valores bancários são lançamentos manuais e não movimentam dinheiro nem alteram as assinaturas do fithook.

### Demonstrativos das operadoras

A tela indica onde consultar os [pagamentos da TotalPass](https://ajuda.totalpass.com.br/hc/pt-br/articles/18969861899803-Como-visualizo-os-pagamentos-realizados) e o [histórico financeiro do Wellhub](https://wellhub.com/pt-br/partner-academy/como-navegar-no-portal/). O fithook recebe valores digitados ou uma planilha compatível. As credenciais de check-in ficam fora desse fluxo. A [revisão da etapa 8](docs/plano-operadoras-repasses.md#etapa-8--verificar-as-fontes-financeiras) explica os limites da documentação pública.

**Conferência sem gravar**

- Em **TotalPass → Lançar valores**, digite o bruto, a comissão e os ajustes. O líquido calculado e a diferença em relação ao líquido digitado aparecem durante o preenchimento. Compare com o portal antes de confirmar.
- Em **Wellhub → Importar Excel**, escolha o arquivo, confira o ID da unidade e clique em **Verificar planilha sem salvar**. O servidor do fithook processa o arquivo em memória e devolve a unidade, o número de visitantes, os check-ins, a soma e a presença da coluna de competência. Se a coluna estiver ausente, confira o mês no portal. Para comparar, digite a quantidade e o valor do portal nos campos do formulário. A verificação pode ser encerrada fechando a janela.
- A prévia e a confirmação validam a planilha novamente. Só a confirmação grava o demonstrativo. O resultado de compatibilidade indica que o arquivo atende às regras do leitor do fithook. A autenticidade dos dados e o recebimento bancário exigem conferência independente.

Em **Financeiro → Repasses → Demonstrativos**, escolha a unidade e o mês das visitas. Registre a data indicada no portal, a quantidade validada e os valores em reais. Cada operadora tem um demonstrativo vigente por unidade e competência. Confira a prévia antes de salvar. A correção exige um motivo e substitui o período completo, mantendo as versões anteriores. Os lançamentos não registram depósitos nem alteram o caixa.

- **TotalPass** — Use os detalhes mensais do portal. O líquido deve corresponder ao bruto menos a comissão mais os ajustes com sinal. Um arquivo de visitas não serve como documento financeiro.
- **Ambas** — Se só houver o consolidado, escolha **Total do período** e identifique se o valor é bruto ou líquido. Um bruto isolado fica sem líquido para comparação.
- **Wellhub** — Selecione **Importar Excel** e confira a unidade, a data, a quantidade e o total do portal. O formato a seguir é o aceito pelo fithook. A compatibilidade com o arquivo original da unidade ainda precisa de validação. Use .xls ou .xlsx sem senha, macros ou fórmulas, com até 512 KB, uma aba e até 3.000 visitantes. A primeira linha deve conter **ID da unidade**, **Unidade**, **Visitante**, **ID do Wellhub**, **Total de check-ins** e **Pagamento total**. Aceita também **Competência** em texto MM/AAAA ou AAAA-MM. Use uma linha por ID Wellhub de 13 dígitos, preservando zeros iniciais. O pagamento é o total por visitante, sem rateio por visita.

O servidor valida o ID da unidade contra o Gym ID de produção quando configurado. Se faltar esse vínculo, o administrador informa o ID e confere o nome da unidade na prévia. Confira sempre o mês no portal. A leitura verifica a coluna opcional e referências numéricas como 2026-05 e 05-2026 no nome do arquivo ou da aba. O mesmo arquivo não pode ser reutilizado em outra competência na unidade. Visitantes sem ficha continuam no total e ficam sinalizados. O banco preserva os dados das linhas, a identificação SHA-256 e o nome do arquivo, o responsável e a data do registro. A planilha original não é armazenada.

### Previsão de repasses

Em **Financeiro → Repasses → Contratos**, selecione a unidade, escolha a operadora e cadastre as condições comerciais. O mês de início define a vigência até a próxima versão. Uma correção no mesmo mês pede confirmação e preserva a versão anterior para consulta. O ciclo é o mês-calendário de São Paulo. O pagamento previsto usa o dia indicado no mês seguinte, limitado ao último dia disponível, sem ajuste de fins de semana e feriados.

O resumo usa o preço por check-in e o teto mensal por aluno em cada operadora. Quando o volume de visitas remuneráveis atinge o mínimo configurado, o desconto incide sobre o bruto inteiro. A comissão incide sobre o saldo após o desconto. Cada dedução é arredondada ao centavo, com meio centavo para cima. Ajustes líquidos, faltas remuneradas e cancelamentos tardios documentados entram uma vez na competência escolhida. Para corrigir, lance um ajuste de sinal contrário com referência ao original.

Apenas confirmações de produção com ficha entram automaticamente. Para somar histórico importado, o administrador deve conferir os registros da operadora e da competência em **Resumo → Conferir importações**. Uma sobreposição da mesma ficha, data e operadora prioriza a API. Há opção de retirar os registros importados da previsão sem apagar o histórico. Simulações, homologações, eventos de ambiente desconhecido, estornos e planos particulares ficam fora.

A projeção do mês em curso estima as visitas de cada aluno já registrado multiplicando a quantidade observada pelos dias do mês e dividindo pelos dias corridos, incluindo hoje. Arredonda a quantidade por aluno para o inteiro mais próximo antes de aplicar o teto, as deduções e os ajustes. O painel sinaliza dados incompletos e usa um traço quando não pode calcular. Outros modelos de remuneração podem ser documentados em observações. Os valores são estimativas da unidade e não representam depósitos nem alteram o financeiro do SaaS.

### Histórico de check-ins

Com o módulo Integrações, abra **Hoje → Histórico** ou **Integrações → Histórico**. A equipe consulta os check-ins das duas operadoras, com 25 registros por página. O administrador exporta todas as páginas da consulta filtrada. A cobertura indica o primeiro e o último registro da unidade e os dias sem registro entre eles, desconsiderando simulações e homologação. Um dia sem atividade pode ter sido um dia sem aulas.

Para importar, o administrador baixa o modelo em **Importar CSV**. Substitua as linhas de exemplo e salve em UTF-8 com separador ponto e vírgula ou vírgula. Cada arquivo aceita até 512 KB e 3.000 linhas de dados. A exportação de consulta tem outras colunas e não serve como modelo de importação.

```csv
unidade;operadora;id_aluno;data_hora;situacao;id_evento
4;TotalPass;EXEMPLO01;03/11/2026 17:30;Confirmado;evento-001
4;Wellhub;0123456789012;04/11/2026 18:00;Confirmado;
```

Use o número local da unidade, o identificador do aluno já vinculado à operadora e o horário de São Paulo. Preserve os zeros iniciais dos IDs como texto. Aceitam-se visitas confirmadas de dias anteriores, com pelo menos 90 minutos de antecedência. A coluna final é opcional e recebe apenas um identificador estável do evento, nunca a URL de confirmação. Não inclua credenciais.

Confira a prévia antes de confirmar. Erros impedem a gravação do lote. Duplicatas e linhas em revisão ficam de fora. Para revisar uma linha, confira a ficha e o horário no relatório original, ajuste o arquivo ou o vínculo do aluno e gere nova prévia. Eventos com o mesmo ID e dados divergentes bloqueiam o lote. Sem ID compartilhado, a mesma ficha na mesma operadora e minuto conta como repetição. Outro horário no mesmo dia pede conferência. Importações não disparam webhooks, consomem créditos ou alimentam os repasses automaticamente.

### HTTPS para uma futura implantação

O servidor também aceita TLS nativo. Configure `PISTA_PUBLIC_ORIGIN` com a origem HTTPS exata, inclusive a porta se for diferente de 443, sem barra final. Aponte `PISTA_TLS_CERT_FILE` para a cadeia de certificados PEM do domínio e `PISTA_TLS_KEY_FILE` para a chave PEM correspondente. Use `PORT` para escolher a porta de escuta. A interface padrão continua em `127.0.0.1`. Na hospedagem escolhida, `PISTA_LISTEN_ADDRESS` seleciona a interface do servidor TLS. Reinicie o processo após renovar os arquivos de certificado.

Nesse modo, a página inicial pede login, o painel mostra as unidades vinculadas à conta e os convites de aluno abrem somente o cadastro da unidade convidante. Os cookies de sessão usam o atributo `Secure`. O ensaio automatizado gera um certificado temporário com OpenSSL e verifica a conexão TLS local, os dois tipos de convite e o registro colaborativo das observações.

Para operar com alunos reais, disponibilizar o serviço em HTTPS, habilitar entrega e verificação de e-mail, estabelecer o tratamento dos dados pessoais e concluir a homologação dos conectores oficiais. A produção deve confirmar a visita somente após a resposta da operadora e a verificação presencial aplicável.
