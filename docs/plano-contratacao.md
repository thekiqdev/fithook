# Da landing page ao primeiro acesso no fithook

Plano de implantação · 16 de dezembro de 2026 · Etapa 6 · cadastro em produção e homologação de pagamentos

**Entrega local v22.** Em **Superadmin → Configurações → Geral**, o resumo do piloto conta a contratação a partir da criação da conta pelo novo cadastro. A confirmação do plano inclui a escolha que encaminha ao checkout. O primeiro acesso só é registrado quando o titular abre **Hoje**, uma vez por conta, inclusive com várias abas ou unidades. O resumo separa testes grátis, planos gratuitos e ativações iniciais em sandbox. Uma conta que começa em teste e paga depois continua na modalidade de entrada original.

O painel mostra contas com faturas de teste pendentes ou vencidas e as escolhas de conexão feitas durante o cadastro. Consulte **Integrações** para verificar o vínculo atual. Contas do fluxo anterior e aberturas anônimas da landing page não entram na contagem. Para cadastros do piloto anteriores à v22, o primeiro acesso vale a partir da próxima abertura e somente o histórico de testes grátis é classificado retroativamente.

**Entrega local v21.** Quem conclui a contratação chega a **Hoje** com o plano, o prazo do teste quando aplicável e as próximas ações permitidas pelos módulos da unidade. A primeira presença particular confirmada ou o primeiro check-in confirmado em produção encerra as orientações iniciais. Simulações, homologações e entradas estornadas não contam. As conexões pendentes continuam visíveis até a configuração ou a dispensa pelo titular. A preferência vale por unidade e pode ser revertida em **Minha conta → Mostrar orientações em Hoje**.

**Conferência do primeiro acesso.** Em banco temporário, o teste no navegador cobriu celular e computador, adiamento das operadoras, recarga, novo login, dispensa e reativação do guia. Com conexões simuladas, o teste percorreu o cadastro de aluno, a criação de plano particular, o registro fictício de Pix e a presença. No vencimento do teste, a área de regularização continuou disponível sem gerar cobrança.

**Entrega local v20.** A ativação do plano com o módulo Integrações abre a TotalPass e, em seguida, o Wellhub. O titular pode configurar ou adiar cada conexão da primeira unidade. Sair e entrar novamente retoma a etapa interrompida. Ao terminar, **Hoje** oferece um atalho para as conexões adiadas. O módulo ausente ou desativado leva diretamente ao painel. A migração mantém o acesso das contas existentes e não inicia uma nova ativação.

**Conferência do piloto.** Os testes cobriram as quatro combinações de conexão e adiamento, chave inválida, vínculo já existente, ausência de configuração e preservação do período de teste. As respostas das operadoras foram simuladas. A homologação de check-ins reais continua pendente. A [orientação da TotalPass sobre credenciais](https://ajuda.totalpass.com.br/hc/pt-br/articles/48941731530139-Autentica%C3%A7%C3%A3o-e-Credenciais-Como-gerar-o-seu-Token) distingue a chave da unidade da chave técnica do fithook.

**Entrega local v19.** A seleção passou a exigir a confirmação do titular. Novas contratações do piloto usam o número de dias cadastrado no superadmin. O instante da confirmação no servidor inicia o teste, com 24 horas por dia e vencimento exibido no horário de Brasília. Em **Hoje** e **Minha conta → Planos**, conferir a validade. O acesso vale para todas as unidades da mesma conta. A preferência gravada na v18 precisa de nova confirmação. Os vínculos anteriores e as contas administradas manualmente continuam no fluxo anterior.

No vencimento, o servidor restringe os recursos operacionais e mantém a área da conta e das faturas. O cliente precisa concluir o pagamento para reativar o acesso. O checkout de homologação depende de uma conta piloto habilitada. Não há captura automática no fim do teste.

**Entrega local v18.** A [landing page](http://127.0.0.1:4174/) abre o cadastro com a escolha opcional de plano e período. A primeira unidade recebe o nome do negócio como sugestão. Após criar a conta, guardar o código de recuperação e continuar, a tela de planos exibe os preços e os módulos do superadmin. Sair antes de salvar retoma a etapa 2 no próximo acesso. A escolha da landing page fica preservada. A seleção feita na etapa 2 é gravada ao confirmar.

**Histórico da v18.** Salvar a preferência abria o painel com a conta sem plano ativo. Naquela versão, a produção mantinha o cadastro anterior.

**Landing page → Cadastro → Plano e contratação → TotalPass → Wellhub → Dashboard (Hoje)**

O titular cria a conta e a primeira unidade, confirma o plano, configura as operadoras que utiliza e começa a atender. O professor convidado entra direto na unidade da equipe. Um aluno que abre o formulário da academia continua no cadastro de aluno.

## Experiência proposta

Na landing page, **Criar minha conta** começa o cadastro. Nos cartões de preço, **Escolher este plano** guarda a preferência para a etapa 2. O visitante pode mudar de ideia antes de confirmar. **Entrar** recupera o progresso de quem já começou.

| Tela | O que aparece | Ação principal |
| --- | --- | --- |
| 1 de 4 · Cadastro | Responsável, e-mail, senha e nome do negócio. Usar esse nome como sugestão editável para a primeira unidade. | Criar conta e continuar |
| 2 de 4 · Plano | Mensal ou anual, valor total do ciclo, módulos, dias de teste, primeiro vencimento e renovação. Resumo e pagamento ficam nesta etapa. | Iniciar teste grátis ou continuar para pagamento |
| 3 de 4 · TotalPass | Nome da unidade, campo protegido para a chave da unidade e ajuda para encontrá-la. | Conectar TotalPass |
| 4 de 4 · Wellhub | Nome da unidade, situação da configuração e ação disponível para o vínculo. | Conectar Wellhub |
| Hoje | Resumo da unidade, situação de cada conexão e atalhos para concluir pendências. | Acompanhar check-ins |

Usar uma tela por vez, indicador de progresso, um botão principal e ações secundárias **Voltar** e **Sair e continuar depois**. Na última etapa, **Acessar painel** encerra o fluxo. Em celular, manter os botões acessíveis com o teclado aberto e os erros junto ao campo.

## Decisões propostas para o MVP

- Exigir um plano válido para o primeiro acesso operacional das novas contas. O vínculo vale para todas as unidades. Criar outra unidade mantém o plano e inicia apenas as configurações daquela unidade.
- Oferecer **Configurar depois** em cada operadora. Assim, quem atende só uma delas ou trabalha com planos próprios consegue entrar. Exibir as duas telas na ordem solicitada quando o módulo Integrações estiver disponível. Sem esse módulo, seguir do plano para Hoje.
- Usar os dias de teste definidos pelo superadmin uma única vez por conta, sem pedir cartão. Começar a contagem na confirmação do plano. Ao terminar, pedir pagamento e manter acesso à conta, faturas e contratação. Validar essa regra comercial antes da publicação.
- Para plano pago sem teste, aguardar pagamento confirmado. Para ciclo de preço zero oferecido pelo superadmin, pedir confirmação e dispensar cobrança. Ciclo sem preço fica indisponível. Adicionais e troca de plano ficam em **Minha conta** após a entrada.
- Preservar o acesso das contas existentes, inclusive as sem plano. A migração não inicia teste, assinatura ou cobrança para elas.

## Execução por etapas

### 1 · Landing page e cadastro

- [x] Mapear o ponto de partida. A página já consulta `GET /api/public/plans`. Os botões abrem o mesmo cadastro, sem levar a escolha. Após criar a conta, o app atual abre o painel e apresenta o código de recuperação.
- [x] Incluir identificador público estável em cada oferta. Manter os preços, ciclos, dias de teste e módulos do catálogo do superadmin. Não criar plano padrão.
- [x] Unificar os botões de cadastro. Preservar plano e ciclo como preferência, sem confiar no preço enviado pelo navegador. Com catálogo vazio, informar a indisponibilidade e preservar o login. Se houver erro, oferecer nova tentativa.
- [x] Reutilizar `POST /api/auth/signup` para criar titular, conta e primeira unidade uma vez. Tratar envio duplicado, e-mail já cadastrado e recuperação de senha. Apresentar o código de recuperação antes de seguir, sem incluí-lo em URLs ou no progresso salvo.
- [x] Registrar no servidor quais contas novas entram no fluxo. Salvar o progresso da escolha por conta e retomar após login ou recarga. Separar convites, matrícula de alunos, demonstração e superadmin.

**Aceite** — Quem começa no cartão anual chega à seleção com a mesma oferta destacada. Reabrir o site após o cadastro retoma a etapa 2 e preserva uma única conta e unidade.

### 2 · Escolha e contratação do plano

- [x] Usar o mesmo catálogo na landing page e na seleção. Mostrar o total anual em destaque. Se a oferta mudar ou for excluída, exibir as opções atuais e pedir nova confirmação.
- [x] Confirmar plano e ciclo pelo titular. Revalidar a oferta no servidor e registrar a vigência. Separar preferência, pedido pendente e plano liberado.
- [x] Implementar teste e preço zero. Encaminhar o plano pago sem teste ao checkout de homologação do titular habilitado, com Pix ou cartão fictício.
- [x] Verificar em banco temporário a liberação por confirmação válida, a repetição do pedido e do evento, o estorno e a cobrança após o teste. Bloquear os módulos na API e na interface no vencimento.
- [ ] Homologar com o sandbox externo o QR, a expiração, o pagamento atrasado, a recusa de cartão, a entrega dos eventos e a retomada de um pedido pendente.
- [ ] Manter o checkout real fechado até concluir a [memória de pagamentos](memoria-pagamentos.md). Hoje o checkout atende exclusivamente à conta piloto em sandbox. A configuração de produção existente ainda não habilita vendas reais.

**Aceite** — Teste elegível segue sem cobrança. Pix pendente retorna ao mesmo pedido. Uma confirmação válida libera a conta uma única vez. Cartão recusado permite corrigir e tentar de novo.

### 3 · TotalPass

- [x] Reutilizar o conector de check-in de `POST /api/connect-operator`. Solicitar somente a chave da unidade. A chave de parceiro permanece no servidor. Limpar o campo após a tentativa e manter segredos fora do progresso, das métricas e dos registros de erro.
- [x] Exibir o estado da conexão e orientar a revisão da chave conforme a resposta do servidor. Em falha, permitir corrigir, tentar novamente ou configurar depois. Ao retornar, consultar o vínculo existente antes de repetir a conexão.

**Aceite** — Um erro de autenticação preserva a contratação. Uma conexão já concluída permite seguir para o Wellhub sem informar a chave novamente.

### 4 · Wellhub

- [x] Consultar o vínculo da unidade. Hoje o Gym ID é configurado pelo superadmin. Com configuração disponível, reutilizar a ação de conexão. Sem ela, orientar o titular sobre a pendência e permitir continuar.
- [x] Mostrar o ambiente, a configuração do vínculo e a presença ou ausência de eventos de check-in. Não solicitar token técnico ao cliente. Manter o check-in separado da configuração de reservas e de repasses.
- [x] Validar o isolamento das unidades com dados fictícios e preservar o estado de cada operadora de forma independente.

**Aceite** — Testar as quatro combinações de operadoras conectadas ou adiadas. Uma unidade sem liberação do Wellhub consegue concluir o cadastro e retomar a configuração em Integrações.

### 5 · Primeiro acesso e retomada

- [x] Abrir **Hoje** na primeira unidade com os módulos disponíveis, o plano e, quando aplicável, a data final do teste. Sem entradas reais, exibir um estado vazio com orientação.
- [x] Mostrar uma lista compacta de configurações pendentes com atalhos para **Integrações**. Permitir dispensar o lembrete. Concluir uma pendência atualiza a lista sem repetir a contratação.
- [x] No próximo login, abrir diretamente o painel para quem terminou. Reservar a retomada para etapas interrompidas. Se o teste expirar sem pagamento, abrir a regularização da assinatura sem refazer as integrações.

**Aceite** — Recarregar a página em qualquer etapa preserva o progresso válido. Entrar como funcionário, titular antigo ou superadmin mantém o destino correto.

### 6 · Piloto e publicação

- [x] Testar migração e restauração em uma cópia do banco, permissões, navegação por link direto, duas abas abertas, celular e computador.
- [x] Ensaiar o fluxo com dados fictícios. Testar a retomada do Pix após novo login, a tentativa após recusa do cartão, o bloqueio da escolha desatualizada em outra aba e a ativação única. Confirmar a atualização dos indicadores após o primeiro acesso.
- [x] Registrar os totais do piloto local e permitir pausar novas contratações. Manter login, consulta dos pedidos existentes, faturas e processamento de confirmações pendentes.
- [ ] Validar o checkout externo em sandbox e a ativação real de cada operadora por unidade autorizada. Conferir o primeiro evento no portal conforme o [plano das operadoras](plano-operadoras-repasses.md).
- [ ] Antes de vender, aprovar as regras de teste, vencimento, renovação e cancelamento. Homologar pagamento, confirmação e liberação de acesso em produção com controle de piloto.
- [ ] Liberar gradualmente para novos cadastros em produção e separar vendas reais dos indicadores de homologação.

**Ensaio de banco.** Executar `npm run ensaio:contratacao -- <backup.sqlite>` sobre uma cópia de confiança. O comando restaura em pasta temporária, migra duas vezes, cria outro backup e restaura novamente. Compara conteúdo sem imprimir dados de clientes. Os ensaios v20 → v21 e v21 → v22 passaram, com 59 tabelas verificadas em cada restauração.

**Pausa operacional.** Definir `FITHOOK_PAUSE_SIGNUPS=1` no servidor e reiniciar. A API impede novas contas de titulares, confirmações de plano e pedidos de novas contas. Convites de equipe, consultas, regularização de assinaturas existentes e notificações continuam disponíveis. Remover a variável e reiniciar para reabrir. O cadastro em etapas fica aberto por padrão nos dois ambientes. Sem ofertas, a nova conta aguarda na escolha de plano. O teste só começa ao confirmar uma oferta válida.

**Próxima entrega** — Homologar o [checkout em sandbox](memoria-pagamentos.md) com conta piloto e webhook HTTPS acessível externamente. Testar QR, confirmação, recusa, reenvio e expiração com o formato real de data. Em seguida, conferir os eventos reais de TotalPass e Wellhub.
