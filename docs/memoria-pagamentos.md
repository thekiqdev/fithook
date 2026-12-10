# Pagamentos dos planos fithook

Memória de implantação · 9 de dezembro de 2026 · Etapa atual: planejamento.

O titular escolhe um plano da plataforma, confere o total e paga no site do fithook. O Pix apresenta QR Code e código copia e cola. O cartão permite contratar uma assinatura mensal ou anual. Uma assinatura atende todas as unidades da conta. O superadmin administra a integração em **Configurações → Integrações → Pagamentos → Asaas**.

## Ponto de partida

- [x] Conferir o catálogo existente. O Plano Base começa em R$ 19,90/mês. Cada plano pode oferecer preços mensal e anual, dias de teste e módulos incluídos.
- [x] Identificar os caminhos que hoje liberam acesso imediatamente. O cadastro atribui o plano base, o superadmin pode trocar o plano e o titular pode contratar adicionais em **Meu plano**. Esses três caminhos precisam respeitar a mesma regra financeira.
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

**Próxima atualização desta memória:** registrar as decisões da etapa 1. A cada entrega, marcar os itens concluídos e acrescentar a evidência de teste, o ambiente e a data.
