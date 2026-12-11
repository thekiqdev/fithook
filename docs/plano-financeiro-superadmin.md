# Financeiro do superadmin

Memória de implantação do fithook · 10 de dezembro de 2026 · Entregas disponíveis em 11 de dezembro de 2026: faturas e fechamento mensal por extrato.

O menu **Financeiro** deve responder a três perguntas na primeira tela: quanto entrou neste mês, quem ainda deve e quanto a carteira atual pode gerar até dezembro. A unidade de cobrança é a conta cliente. Uma conta com três unidades aparece uma única vez por fatura.

O escopo são as assinaturas do fithook e os adicionais efetivamente faturados. Os Pix das aulas vendidos pelos professores pertencem ao financeiro de cada unidade.

## Experiência no painel

Adicionar **Financeiro** ao menu lateral principal do superadmin, com três destinos. A configuração de chaves e webhook continua em **Configurações → Integrações → Pagamentos**.

- **Visão geral.** Abrir no mês corrente, com quatro indicadores: recebido bruto, recebido líquido, saldo a vencer e saldo vencido. Exibir a data de corte em cada saldo. Abaixo, mostrar a evolução mensal e as faturas vencidas há mais tempo. Clicar em um valor abre os registros que o compõem.
- **Faturas.** Abrir em **Em aberto**, com abas para **A vencer**, **Vencidas**, **A liquidar**, **Recebidas** e **Todas**. A lista aberta começa pelas vencidas mais antigas, seguidas das próximas a vencer. A visão inicial inclui dívidas de meses anteriores.
- **Projeções.** Exibir o ano selecionado mês a mês, com realizado até a data de corte, previsão dos meses seguintes, total esperado até dezembro e premissas utilizadas. Permitir também a janela móvel de 12 meses.

### Área do cliente

- [x] Mostrar o nome da conta no rodapé do menu. O titular abre **Minha conta → Resumo**, com titular, unidade selecionada e plano atual.
- [x] Em **Planos**, reunir o plano contratado, periodicidade, valor, módulos e adicionais. Manter o acesso ao checkout para a conta piloto.
- [x] Em **Faturas**, listar as cobranças da assinatura da conta, inclusive as de planos anteriores. A lista é compartilhada pelas unidades da conta e o backend valida a titularidade. A equipe mantém acesso ao próprio resumo.
- [x] Entregar busca por plano ou identificador, filtros de ambiente, situação, vencimento e meio de pagamento, total em aberto dos resultados, paginação e detalhes. A data de última consulta indica quando a situação foi verificada.
- [ ] Depois da homologação de produção, disponibilizar pagamento de uma fatura específica por Pix e comprovante de recebimento conforme a confirmação financeira.

### Lista de faturas do superadmin

Cada linha traz conta cliente, plano ou adicional na data da contratação, competência, vencimento, valor original, saldo aberto, meio de pagamento, situação e dias de atraso. Mostrar quantidade e soma do saldo dos resultados **antes da paginação**. No celular, priorizar conta, saldo, vencimento e situação.

- Filtrar por ambiente, conta, plano, ciclo mensal/anual, Pix/cartão e situação. O filtro de período deve indicar a data que usa: vencimento na cobrança, crédito no recebimento. Buscar por nome, e-mail do titular ou identificador da fatura.
- Abrir o detalhe com composição do valor, histórico de eventos, pagamentos, tarifas e ajustes conciliados, vínculo com a assinatura e atalho para a conta. Voltar à lista preserva os filtros.
- Oferecer **Atualizar situação** e exportação CSV dos resultados filtrados. Registrar consultas de reconciliação. Reservar envio de lembretes, estornos e baixa manual para uma decisão posterior sobre permissões e efeitos financeiros.

## Critérios para os números

- **Ganho mensal.** Adotar “recebido líquido” como indicador principal de caixa. Somar os créditos de cobrança conciliados no mês e deduzir tarifas e débitos efetivos de estorno ou contestação vinculados a essas cobranças, cada lançamento na sua própria data. Mostrar bruto, tarifas, ajustes e líquido no detalhe. Lucro exigiria também despesas e tributos da operação.
- **A vencer e vencido.** Somar o saldo exigível de cobranças emitidas e pendentes. Vencimento hoje entra em “a vencer”; o atraso começa no dia seguinte, no fuso de São Paulo. Uma cobrança cancelada sai do aberto. Uma devolução de valor já pago aparece em ajustes e só gera novo saldo se houver uma nova cobrança.
- **A liquidar.** Apresentar em separado os pagamentos confirmados que aguardam crédito. O cliente já pagou e não deve aparecer na fila de cobrança. Na transição de confirmado para recebido, contar uma única entrada de caixa. [Eventos oficiais de cobrança](https://docs.asaas.com/docs/webhook-para-cobrancas)
- **MRR e ARR.** O MRR é a soma dos valores recorrentes dos contratos pagos vigentes na data de corte, normalizados por mês. Dividir o anual por 12 e incluir adicionais recorrentes contratados uma única vez. O ARR é 12 × MRR. Exemplo fictício: uma anuidade de R$ 1.200 liquidada em janeiro entra como R$ 1.200 de caixa bruto em janeiro e contribui com R$ 100 de MRR enquanto estiver vigente. Usar o preço contratado, mesmo se o catálogo mudar.
- **Projeção de caixa até dezembro.** Somar o bruto realizado desde janeiro aos recebimentos brutos previstos após o corte. Dar prioridade à fatura emitida, depois à renovação prevista de cada contrato. Uma fatura confirmada usa a previsão de crédito. Uma pendente usa o vencimento e o prazo estimado de liquidação do meio de pagamento. Identificar estimativas cuja data de crédito ainda é desconhecida. Usar uma única entrada por assinatura, ciclo e item. Encerrar a série de renovações no cancelamento efetivo.
- **Premissa inicial.** O cenário da carteira atual considera renovação nas condições contratadas, sem novas vendas. Exibir a dívida vencida em separado até haver previsão de recuperação. Em uma segunda versão, oferecer cenários editáveis para cancelamentos, novas vendas e recuperação de atraso. Mostrar a premissa e a data do cálculo ao lado do resultado.

## Gráficos e decisões que apoiam

| Entrega | Visual | Pergunta que responde | Ação no painel |
| --- | --- | --- | --- |
| MVP | Colunas de bruto e líquido por mês, últimos 12 meses | Quanto entrou e quanto ficou depois dos ajustes? | Abrir os lançamentos do mês. |
| MVP | Barras por idade da dívida: 1–7, 8–30, 31–60 e 61+ dias | Qual faixa concentra mais dinheiro vencido? | Abrir a fila daquela faixa, com valor e número de contas. |
| MVP | Colunas semanais de recebimentos esperados nos próximos 30 dias | Em que semanas haverá maior ou menor entrada? | Ver as faturas por data prevista e destacar as que aguardam liquidação. |
| MVP | Colunas mensais de realizado e previsto até dezembro | Quanto o ano deve fechar com a carteira de hoje? | Abrir a composição do mês. No mês corrente, dividir a coluna na data de corte. |
| Evolução | Linha de MRR e barras de entradas, expansão, redução e cancelamento | A recorrência cresceu por aquisição ou por expansão das contas existentes? | Abrir as assinaturas responsáveis pela variação. |
| Evolução | Barras de recebido por plano e adicionais | Quais ofertas geram mais receita? | Ver faturas por item, rateando uma fatura composta pelos valores reais das linhas. |
| Evolução | Barras por Pix/cartão com volume, taxa efetiva e prazo médio de crédito | Qual modalidade traz caixa mais cedo e qual custa mais? | Abrir o detalhe das tarifas e datas conciliadas. |
| Evolução | Linha de inadimplência por mês de vencimento | A cobrança está melhorando entre grupos comparáveis? | Comparar o saldo ainda aberto 30 dias após vencer com o valor exigível original do grupo. Mostrar apenas grupos que atingiram essa idade. |

Usar BRL e datas brasileiras. Identificar realizado e previsão com rótulos e padrões distintos. Cada gráfico terá resumo textual, tabela acessível e filtro correspondente. Comparar o mês em andamento com o mesmo número de dias do mês anterior e indicar o intervalo usado.

## Etapas de implantação

### 1. Completar os dados financeiros

- [x] Conferir a base atual. O fithook já registra pedidos, plano e preço contratados, faturas com vencimento e situação, e eventos deduplicados. A conciliação de faturas implementada atende ao piloto em sandbox. A data de última consulta da fatura não indica a data em que o dinheiro entrou.
- [ ] Criar migração para identificar o ambiente de cada pedido e fatura. Classificar o piloto existente como sandbox. Registrar emissão, competência, pagamento, crédito previsto e efetivo, saldo aberto, itens da fatura e histórico de mudanças.
- [ ] Importar cobranças e extrato por páginas, com retomada por cursor ou intervalo, referência da conta e chaves únicas por ambiente e ID externo. Conciliar somente movimentos atribuíveis ao fithook. Manter operações sem vínculo em uma fila de revisão. O extrato pode conter vários lançamentos para uma mesma cobrança. [Extrato oficial do Asaas](https://docs.asaas.com/reference/recuperar-extrato)
- [ ] Guardar a data de cobertura inicial e a última sincronização por ambiente. Exibir “Histórico parcial” ou “Aguardando conciliação” quando faltar informação. Um mês com cobertura completa e nenhuma entrada pode mostrar R$ 0.

### 2. Entregar a fila de cobrança

- [x] Disponibilizar **Financeiro → Faturas** com visão inicial em aberto, totais antes da paginação, vencidas primeiro, detalhe e atalho para a conta. A migração v10 identifica pedidos anteriores como sandbox. A visão de produção aguarda importação e conciliação de cobranças reais.

- [ ] Criar rotas de consulta restritas ao superadmin para listar faturas, abrir o detalhe e obter totais. Aplicar no servidor filtros, paginação e ambiente. Indexar ambiente, conta, vencimento, status e data de crédito.
- [ ] Construir lista, detalhe, atalhos e estados de carregamento, vazio, erro e dados desatualizados. Validar no celular o caminho **Financeiro → Vencidas → Fatura → Conta cliente**.

### 3. Entregar o fechamento mensal

- [x] Abrir **Financeiro → Fechamento mensal**, selecionar ambiente e mês e sincronizar o extrato. Cada página concluída salva o progresso. A última consulta completa continua disponível durante a atualização.
- [x] Calcular em centavos bruto, tarifas, estornos e líquido das cobranças identificadas. Mostrar os movimentos por data de caixa e o gráfico dos últimos 12 meses consultáveis. Cada valor abre sua composição. O extrato de um mês consultado sem movimento mostra zero. Um mês sem consulta aparece como lacuna.
- [x] Mostrar os lançamentos de cobrança sem fatura correspondente e tipos desconhecidos vinculados a pagamentos em **A conferir**, fora do líquido conciliado. A vinculação passa a valer assim que a fatura estiver disponível no mesmo ambiente.
- [ ] Acrescentar exportação CSV, faixas de atraso e calendário de entradas previstas.
- [x] Registrar movimentos com sinal e data próprios. Um estorno de fevereiro sobre um pagamento de janeiro reduz o caixa de fevereiro. Deduplicar webhooks e lançamentos de extrato para que uma tarifa ou devolução seja aplicada uma única vez.

### 4. Entregar a projeção anual

- [x] Liberar **Financeiro → Projeções** por ano-calendário ou janela de 12 meses a partir do mês atual. Cada mês abre a composição por conta, plano, data e origem. MRR e ARR representam a carteira na data de corte.
- [x] Usar o crédito bruto conciliado, a fatura emitida e a renovação estimada nessa ordem. A data original de vencimento identifica a competência de uma fatura remarcada. Para cobranças pendentes sem data de crédito usar o vencimento e, no cartão, acrescentar o prazo observado quando disponível. Separar vencidas e confirmadas sem data de liquidação vigente.
- [x] Respeitar o preço contratado, o ciclo, o fim de vigência conhecido e os cancelamentos registrados. Gerar renovações apenas quando houver evidência de pagamento na assinatura. Indicar meses com cobertura parcial do extrato.
- [ ] Incorporar mudanças futuras de preço quando houver histórico de vigência contratual e homologar as datas com uma carteira em operação.
- [ ] Depois de homologar a previsão base, priorizar os gráficos de evolução conforme o uso. Liberar MRR histórico e inadimplência histórica a partir de períodos que tenham dados suficientes para reconstruir a carteira na data de corte.

### 5. Homologar e publicar

- [ ] Em sandbox, testar Pix recebido, cartão confirmado em um mês e creditado no seguinte, anuidade, renovação já faturada, mensalidade vencida, teste grátis, cancelamento, estorno parcial e total, contestação e webhook repetido.
- [ ] Homologar no piloto uma conta com várias unidades, preços antigos, filtros combinados e paginação. No menu Financeiro, autorizar somente o superadmin. Em Minha conta, validar as faturas do próprio titular e o bloqueio para equipe e visitantes.
- [ ] Confrontar um mês completo com o extrato. Critério de aceite: diferença de R$ 0,00 nos movimentos vinculados; pendências identificadas individualmente. Conferir que os totais dos gráficos coincidem com o detalhe e que a projeção não repete o realizado.
- [ ] Fazer backup, migrar e liberar primeiro a leitura em sandbox. Habilitar indicadores reais após homologar a conciliação de produção. Na visão de produção, exibir a cobertura disponível independentemente do volume de testes.

**Homologação pendente.** Na conta piloto, sincronizar um mês com movimentação conhecida e comparar bruto, tarifas, ajustes e líquido com o extrato do mesmo período. A base local consultada em 11/12/2026 tinha zero faturas e nenhum fechamento sincronizado. A comparação com um extrato e a homologação da projeção seguem pendentes.
