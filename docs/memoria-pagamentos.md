# Pagamentos dos planos fithook

## Assinaturas e Pix Automático · v23

O checkout real começa desligado. A migração preserva pedidos e acessos existentes e não inicia cobranças. O titular usa **Minha conta → Resumo** ou o fluxo de cadastro. O teste grátis continua sem exigir cartão. Quando o período termina, o titular escolhe como pagar.

- [x] [Assinatura no cartão](https://docs.asaas.com/docs/criando-assinatura-com-cartao-de-credito) via `POST /v3/subscriptions` com ciclo mensal ou anual. O servidor envia o IP do pagador e os dados do titular. O fithook não grava número do cartão nem CVV no banco. Quando o IP está indisponível, o cartão fica desabilitado.
- [x] [Pix comum e Pix Automático opcional](https://docs.asaas.com/docs/oferta-autom%C3%A1tica-de-pix-autom%C3%A1tico-em-assinaturas-via-api) usam `DISABLED` e `OPTIONAL`, respectivamente. O cliente autoriza os débitos futuros no banco. O pagamento inicial vale mesmo se o cliente recusar a autorização.
- [x] A API ignora a mudança de modalidade após criar a assinatura. A troca fica disponível apenas na primeira fatura pendente, dentro do prazo e sem autorização ativa. O servidor confere a fatura, [remove a assinatura anterior](https://docs.asaas.com/reference/remover-assinatura), confirma a exclusão da cobrança e só então solicita outra assinatura e outro QR. Em caso de dúvida, use **Atualizar situação**. Se houver recusa definitiva, faça nova escolha. Nunca reutilize o código anterior.
- [x] A liberação depende de uma fatura verificada no ambiente correspondente. Os [eventos de autorização](https://docs.asaas.com/docs/eventos-para-pix-autom%C3%A1tico) acompanham o consentimento em separado. Cancelar a renovação encerra a assinatura e as cobranças abertas. Acesso já pago continua até o fim do ciclo.
- [x] Ensaios locais com HTTP simulado para troca nos dois sentidos, recusa, pagamento durante a troca, duas abas, webhook duplicado, autorização revogada e cartão anual. Migração v22 → v23 e restauração verificadas em cópia local.
- [ ] Salvar e sincronizar novamente o webhook no sandbox. Validar com o provedor o QR composto, a permissão de leitura das autorizações, o cartão, a confirmação do banco e uma renovação. Conferir a [elegibilidade da conta](https://docs.asaas.com/docs/faq-2) e o escopo PCI DSS da captura no próprio site. Impedir registros de corpos de requisição em proxies e ferramentas de monitoramento.
- [ ] Após homologação, revisar HTTPS, o encaminhamento de IP e a chave de produção. No superadmin, abrir **Configurações → Integrações → Pagamentos → Asaas → Produção**, conferir o indicador de IP do cartão, marcar **Liberar novas assinaturas com cobranças reais** e salvar para sincronizar o webhook. Desmarcar e salvar pausa novas adesões e trocas de QR. As renovações existentes permanecem no provedor.

## Histórico do piloto

**Atualização local v19.** A [etapa 2 da contratação](plano-contratacao.md) aplica o prazo cadastrado no catálogo aos novos cadastros do piloto. O teste inicia no aceite e expira após o número configurado de dias completos. A ativação paga por Pix e cartão foi ensaiada com respostas simuladas, inclusive após o fim do teste. A validação externa e a liberação comercial permanecem pendentes.

O titular escolhe um plano da plataforma, confere o total e paga no site do fithook. O Pix apresenta QR Code e código copia e cola. O cartão permite contratar uma assinatura mensal ou anual. Uma assinatura atende todas as unidades da conta. O superadmin administra a integração em **Configurações → Integrações → Pagamentos → Asaas**.

## Ponto de partida

- [x] Conferir o catálogo existente. O superadmin cria os planos e define os preços mensal e anual, dias de teste e módulos incluídos.
- [x] Identificar os caminhos de acesso. Novas contas começam sem plano. O superadmin vincula um plano e o titular pode contratar adicionais em **Meu plano**.
- [x] Conferir a viabilidade na documentação. A API oferece assinatura com cartão, cobrança Pix com QR dinâmico e provisionamento de webhook. O checkout será desenvolvido no fithook. [Cartão recorrente](https://docs.asaas.com/docs/criando-assinatura-com-cartao-de-credito) · [Pix](https://docs.asaas.com/docs/cobrancas-via-pix) · [Webhooks por API](https://docs.asaas.com/reference/webhook)

**Escopo comercial proposto:** o fithook recebe das contas clientes pela assinatura do software. Os planos de aula vendidos pelos professores aos alunos continuam no fluxo de Pix manual da unidade. As credenciais de pagamentos pertencem à plataforma.

## 1. Fechar as regras comerciais

- [ ] Definir a renovação por Pix. Proposta para o MVP: gerar um QR por vencimento e o titular autorizar cada pagamento no banco. Para débito recorrente autorizado uma vez, prever Pix Automático, elegibilidade da conta, consentimento, revogação e eventos próprios. [Autorização de Pix Automático](https://docs.asaas.com/reference/criar-uma-autorizacao-pix-automatico)
- [ ] Definir o teste grátis. Sugestão: conceder os dias configurados uma única vez por conta e solicitar pagamento ao terminar. Mostrar a data do primeiro vencimento antes da contratação. Com zero dias, exigir confirmação do pagamento para ativar o plano.
- [ ] Decidir quando cobrar adicionais e trocas de plano. Sugestão inicial: exibir o preço atual e o novo total, efetivar mudanças pagas no próximo ciclo e preservar o período já pago. Para o anual, mostrar explicitamente se um adicional mensal terá cobrança própria. Aprovar a regra antes de habilitar essa combinação.
- [ ] Definir carência após vencimento, política de cancelamento e tratamento de estornos. O titular precisa conseguir abrir **Meu plano**, atualizar o cartão ou pagar um Pix mesmo com o acesso operacional suspenso.
- [ ] Definir a entrada das contas existentes. Sugestão: identificar contratos legados, preservar o acesso e convidar os titulares a aderir ao checkout. Registrar adesão e primeira data de cobrança. A migração do banco por si só jamais deve iniciar um débito.

## 2. Preparar o banco e o controle de acesso

- [ ] Criar migração SQLite repetível para configuração por ambiente, cliente financeiro por conta, pedido de checkout, assinatura, cobranças por ciclo e eventos recebidos. Manter referências externas únicas por ambiente e o histórico financeiro mesmo se um plano sair do catálogo.
- [ ] Guardar no pedido o titular, o plano, o ciclo, os módulos, os valores em centavos, a data de vigência e a versão dos termos aceitos. Calcular o total no servidor e pedir nova confirmação se o preço mudar durante o checkout.
- [ ] Separar o estado da assinatura (teste, ativa, inadimplente, cancelada) do estado de cada cobrança (pendente, paga, vencida, estornada). Aplicar acesso pago uma vez por período confirmado, para todas as unidades da conta.
- [ ] Autorizar a contratação, consulta de cobranças e alterações de pagamento pelo titular da conta. Conceder ao superadmin a gestão da integração e a consulta operacional. Validar a conta no backend em cada operação, inclusive no acesso por link direto.

## 3. Configurar o Asaas no superadmin

- [ ] Criar o menu solicitado com seletor **Sandbox / Produção**, campo de chave da API, e-mail para alertas e ação **Salvar e testar conexão**. Exibir chave mascarada, ambiente, status do webhook, último evento e última falha com orientação de correção.
- [ ] Proteger a chave e o segredo do webhook separadamente. Guardá-los cifrados no servidor com chave mestra no Easypanel. Permitir substituição, restringir leitura e registrar quem alterou a configuração. Remover segredos das respostas ao navegador, dos logs e do histórico administrativo.
- [ ] Gerar a URL a partir da origem pública HTTPS do fithook e um segredo forte por ambiente. O backend deve listar os webhooks, localizar o registro próprio e criá-lo ou atualizá-lo ao salvar. Persistir ID remoto e configuração desejada. Após timeout, conferir o que já existe antes de repetir. Preservar outros webhooks da conta. [Criar webhook](https://docs.asaas.com/reference/create-new-webhook)
- [ ] Mostrar separadamente **credencial válida**, **webhook configurado** e **evento recebido**. Oferecer **Sincronizar webhook** para recuperar configuração desatualizada. Validar rotação de chave, troca da URL pública e recuperação de fila interrompida. [Recebimento de eventos](https://docs.asaas.com/docs/receba-eventos-do-asaas-no-seu-endpoint-de-webhook)

## 4. Oferecer seleção de planos e checkout próprio

- [ ] Levar novas contas à seleção de planos e disponibilizar **Escolher ou alterar plano** em **Meu plano**. Mostrar somente ciclos oferecidos, preço total do período, módulos incluídos, adicionais disponíveis, dias de teste e primeira cobrança.
- [ ] Criar o resumo da compra com plano, ciclo, adicionais, total em reais, vencimento e regra de renovação. Permitir voltar à seleção. Identificar o pagador uma vez por conta e ambiente e pedir apenas os dados exigidos pela modalidade escolhida.
- [ ] Manter formulário, QR, confirmação, erros e recibo da contratação no domínio fithook. Usar a marca fithook nos textos ao cliente e dispensar links de fatura ou checkout hospedado. Homologar notificações, comprovantes bancários, identificação do recebedor, descritor da fatura e eventual autenticação do emissor. Alguns desses elementos dependem do banco e do contrato com o provedor.
- [ ] Criar um identificador por tentativa. Proteger o fluxo contra clique duplo, duas abas e falha de rede depois da criação da cobrança. Após resposta incerta, localizar a operação pela referência interna antes de permitir outra tentativa.

## 5. Implementar os dois meios de pagamento

**Pix**

- [ ] Criar a cobrança do período com tipo `PIX` e recuperar `GET /v3/payments/{id}/pixQrCode`. Renderizar a imagem, o copia e cola e a validade retornada. Ao reabrir o checkout em outro dispositivo, retomar a cobrança vigente. [QR Code dinâmico](https://docs.asaas.com/docs/cobrancas-via-pix)
- [ ] Exibir **Aguardando pagamento** e atualizar a tela após confirmação pelo backend. Testar pagamento depois de fechar a página, expiração, substituição do QR, transferência em duplicidade e chegada tardia de confirmação da cobrança anterior.

**Cartão de crédito recorrente**

- [ ] Validar com o Asaas a habilitação de recorrência e tokenização na conta de produção e com o responsável técnico o escopo PCI DSS da captura escolhida. O formulário próprio pode fazer os dados passarem pelo servidor. Usar HTTPS, eliminar coleta de campos pelo monitoramento, impedir armazenamento de número completo e CVV e reter apenas referências necessárias. O token é específico do cliente. [Captura e tokenização](https://docs.asaas.com/docs/cobrancas-via-cartao-de-credito)
- [ ] Criar a assinatura com o cliente financeiro, valor contratado, próximo vencimento, ciclo mensal ou anual e IP do pagador obtido pela cadeia confiável de proxies. Testar regras de antifraude e desafios do emissor, quando aplicáveis, em navegador móvel e desktop. [Assinatura com cartão](https://docs.asaas.com/docs/criando-assinatura-com-cartao-de-credito)
- [ ] Tratar aprovação, análise, recusa e timeout com mensagens do fithook. Permitir atualizar cartão e cancelar renovação em **Meu plano**. Exibir próximo vencimento e data final de acesso. O ID de assinatura criada sozinho não comprova que a primeira parcela foi paga.

## 6. Confirmar pagamentos e reconciliar divergências

- [ ] Receber eventos em rota pública dedicada sob `/hooks/`. Verificar o segredo do ambiente no cabeçalho `asaas-access-token`, persistir o evento com chave única e responder sucesso após gravação. Processar em segundo plano, com repetição segura e estado recuperável após reinício. [Entrega e autenticação de webhooks](https://docs.asaas.com/docs/webhooks-2)
- [ ] Vincular a cobrança à conta, pedido, ciclo e valor esperados. Para Pix, confirmar recebimento. Para cartão, aplicar a política de liberação em confirmação financeira e tratar a liquidação posterior sem conceder um segundo período. Tratar atraso, recusa, estorno parcial ou total, contestação e cancelamento de renovação. [Eventos de cobranças](https://docs.asaas.com/docs/webhook-para-cobrancas)
- [ ] Consultar o estado atual da cobrança quando os eventos chegarem fora de ordem. Agendar reconciliação de cobranças pendentes e permitir ao superadmin reprocessar uma divergência. Mostrar identificadores e situação financeira com dados sensíveis ocultos.

## 7. Homologar e liberar no Easypanel

- [ ] Usar chaves, clientes e cobranças de sandbox separados de produção. Validar migração com cópia do banco atual e conferir backup, restauração, volume persistente e chave de cifragem.
- [ ] Executar ponta a ponta: mensal e anual, com e sem teste, Pix pago e expirado, cartão aprovado e recusado, renovação seguinte, cancelamento, estorno e adicional. Repetir com duas unidades da mesma conta e com uma conta sem relação.
- [ ] Simular falha após enviar a cobrança, timeout do webhook, evento repetido, fora de ordem ou com segredo incorreto e reinício do backend. Conferir que preço, acesso e número de cobranças são os esperados.
- [ ] Publicar backend, frontend e migração com a contratação inicialmente restrita ao piloto. Verificar HTTPS, IP de origem sob proxy, entrega em `/hooks/` e alerta de cobranças sem conciliação. Configurar credenciais de produção exclusivamente pelo painel administrativo.
- [ ] Com autorização do titular, realizar uma contratação real de baixo valor por modalidade, conferir o extrato, a experiência de marca e o estado do plano. Abrir a contratação geral após o aceite. Se houver falha, pausar novas compras e continuar recebendo e conciliando cobranças já emitidas.

**Critério de lançamento:** o titular consegue contratar e acompanhar o pagamento no fithook, a conta recebe exatamente o período pago em todas as unidades e o suporte consegue explicar cada mudança de acesso a partir de uma cobrança identificada.

## Entrega do piloto

- [x] Migração SQLite v8 para configuração por ambiente, pedidos, cobranças consultadas e eventos. A migração não cria cobranças nem altera os planos das contas existentes.
- [x] Superadmin com credencial cifrada, e-mail de alertas, configuração automática do webhook e seleção de uma conta piloto. Sandbox e produção possuem segredos independentes.
- [x] O titular piloto abre **Meu plano → Escolher plano · teste**, seleciona um preço mensal ou anual e simula a contratação no checkout próprio. Em sandbox, cada vencimento Pix gera uma cobrança da assinatura. O cartão aceita somente dados fictícios de homologação. A tela permite consultar a situação e cancelar a renovação de teste.
- [x] Teste automatizado com API simulada cobre resposta perdida, reconsulta pela referência do pedido, QR Code, confirmação repetida, conciliação da cobrança, assinatura anual e cancelamento. A suíte HTTP também verifica as permissões da equipe, do titular e do superadmin.
- [x] Ensaio em navegador com HTTPS local, banco temporário e API simulada. O superadmin percorreu o menu e configurou o piloto. No layout de celular, o titular visualizou o QR, cancelou a recorrência de teste e concluiu o checkout de cartão.
- [x] Ensaio local da v22 com respostas simuladas. Duas abas preservaram um único pedido Pix. Sair e entrar recuperou o código do pedido. A recusa definitiva permitiu nova tentativa com o cartão fictício. O código vencido com data, hora e fuso explícito ficou indisponível na interface. Sem fuso explícito, a interface exibe a validade recebida e não deduz o instante exato.
- [ ] Validar a primeira configuração, o pagamento e uma notificação efetivamente entregue pelo sandbox externo. Conferir o IP do pagador encaminhado pelo proxy antes de testar cartão.
- [ ] Homologar dados reais do pagador, cartão de produção, adicionais, trocas de plano, carência e regras de acesso. A v23 cobra somente o preço do plano.

### Ativar o piloto no Easypanel

1. No backend, configurar `PISTA_PUBLIC_ORIGIN` com a origem HTTPS pública, sem barra final. Gerar uma chave de 32 bytes no gerenciador de segredos ou com `openssl rand -base64 32` em um terminal privado e salvar em `FITHOOK_BILLING_MASTER_KEY`. Manter essa chave junto ao backup protegido do volume. Substituí-la sem recifrar os registros impede a leitura dos segredos já salvos.
2. Para cartão atrás de proxy, configurar `FITHOOK_BILLING_PROXY_IP` com o IP do último proxy que se conecta diretamente ao backend. Restringir o acesso ao backend à rede do proxy e configurar a borda para substituir `X-Real-IP` pelo IP verificado do visitante. Se houver frontend Nginx separado, ele deve receber esse cabeçalho apenas do proxy de borda confiável. O Pix independe dessa configuração.
3. Após backup do volume, fazer o deploy do backend e do frontend que atende o domínio. O backend executa a migração ao iniciar. A configuração local sem domínio permite conferir a tela. A entrega externa precisa de HTTPS e da rota pública `POST /hooks/payments/sandbox`.
4. Em **Configurações → Integrações → Pagamentos → Asaas**, selecionar **Sandbox**, preencher a chave de sandbox e o e-mail de alertas, escolher a conta piloto e clicar em **Salvar e testar conexão**. Inserir a chave apenas no painel. Conferir a URL e a indicação de webhook configurado.
5. Entrar como titular da conta piloto e concluir um teste Pix e outro de cartão. Cancelar a primeira renovação simulada antes de iniciar a segunda. Após o evento, conferir **Último evento** no superadmin e **Atualizar situação** no checkout. Registrar data e resultado aqui. [Cartões de teste oficiais](https://docs.asaas.com/docs/faq-sandbox)
