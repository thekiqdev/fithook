# TotalPass e Wellhub no painel da unidade

Plano de implantação do fithook · 15 de dezembro de 2026 · Etapas 1 a 7 em teste local

**Etapa 8 revisada em 15/12/2026.** Pesquisa pública concluída. A consulta de repasses por API fica fora da implantação atual. Demonstrativos orienta a consulta nos dois portais, com links oficiais. O banco permanece na versão 17.

**Entrega local v17.** Financeiro abre os [indicadores de repasses](../README.md#indicadores-de-repasses) da unidade. A aba reúne os gráficos, os valores por competência e os controles de importação por operadora. Os testes automatizados e a demonstração local usam dados fictícios. A liberação com dados reais depende da conferência descrita na etapa 7.

**Entrega local v16.** A aba **Conciliação** compara as operadoras separadamente, registra os créditos conferidos no extrato e mantém o histórico de fechamentos. [Funcionamento e limites](../README.md#conciliação-de-repasses). Conferência bancária manual e testes com dados fictícios. A validação de uma competência real de cada operadora segue pendente no piloto.

**Entrega local v15.** A aba **Demonstrativos** registra os valores informados pelas operadoras, com prévia, histórico de correções e conferência dos totais. Os testes usam arquivos fictícios. [Formatos aceitos e limites](../README.md#demonstrativos-das-operadoras).

**Entrega local v14.** Acesse **Financeiro → Repasses → Contratos** para configurar o preço por check-in. O resumo distingue o líquido acumulado da projeção, indica valores parciais e permite conferir os cálculos por aluno. A aprovação de importações é exclusiva do administrador. [Regras e limitações do cálculo](../README.md#previsão-de-repasses).

**Entrega local v13.** Hoje e Integrações abrem o histórico paginado das duas operadoras. A importação aceita o [modelo CSV do fithook](../README.md#histórico-de-check-ins) e requer confirmação do administrador. A consulta inclui registros importados, mantidos separados das entradas ao vivo e do financeiro. Validar arquivos nativos das operadoras continua pendente.

**Entrega local v12.** O painel unificado tem filtros de origem, acesso à ficha, conferência de reservas e indicadores por conexão. Financeiro → Repasses mostra a quantidade mensal de confirmações por operadora e ambiente, com acesso controlado pelo módulo. [Configuração e ativação](../README.md#painel-unificado-e-base-de-repasses). Ainda faltam a homologação externa, os arquivos reais de referência e as etapas financeiras de cálculo e conciliação.

O professor acompanha as entradas das duas operadoras no mesmo painel. O administrador da unidade confere quanto espera receber, quanto cada operadora informou e quanto entrou na conta. A operação diária continua funcionando mesmo quando ainda falta o demonstrativo do mês.

## Onde cada função aparece

| Área da unidade | O que o usuário consegue fazer |
| --- | --- |
| Hoje → Check-ins | Ver as duas operadoras juntas, selecionar uma delas e resolver entradas pendentes. |
| Alunos → Ficha | Vincular os identificadores de cada operadora à mesma ficha da unidade. |
| Agenda | Consultar reservas e cancelamentos das duas origens. Uma reserva por si só não gera presença nem repasse. |
| Integrações | Conectar cada operadora por unidade, conferir a última comunicação e abrir o histórico de check-ins. |
| **Financeiro → Repasses** | Consultar o resumo, configurar contratos, importar demonstrativos, conciliar, dar baixa e exportar relatórios. |

**Escopo recomendado.** Usar o seletor de unidade existente. Abrir com as duas operadoras selecionadas e permitir filtrar por origem e período. Manter as assinaturas do SaaS no [Financeiro do superadmin](plano-financeiro-superadmin.md) e em **Minha conta → Faturas**. Repasses pertencem à unidade e ficam fora do faturamento do fithook.

## O que já existe e o que depende das operadoras

| Recurso | TotalPass | Wellhub | Entrega no fithook |
| --- | --- | --- | --- |
| Check-in por API | Evento da unidade e confirmação | Evento da unidade e validação | Reaproveitar os conectores e homologar os fluxos reais. |
| Identificação do aluno | Código recebido no evento | Identificador recebido no evento | Vincular pela unidade, operadora e ID. Conferir a correspondência com os IDs do relatório. |
| Histórico | [Exportação de check-ins confirmados](https://ajuda.totalpass.com.br/hc/pt-br/articles/19099588524443-Como-acompanhar-valida%C3%A7%C3%B5es-j%C3%A1-feitas) em janelas de 30, 60 ou 90 dias | [Histórico e exportação no portal](https://wellhub.com/en-us/partner-academy/partner-portal/) | Histórico local paginado e importação retroativa conforme o arquivo disponível. |
| Relatório financeiro | [Detalhes mensais](https://ajuda.totalpass.com.br/hc/pt-br/articles/18969861899803-Como-visualizo-os-pagamentos-realizados) com período, quantidade, comissão, bruto, líquido e data | [Painel de pagamentos](https://wellhub.com/pt-br/partners/) e relatório [Pagamento por visitante, documentado pela Pacto](https://sistemapacto.zendesk.com/hc/pt-br/articles/57691328307219-Como-importar-a-planilha-de-pagamentos-da-Wellhub-e-emitir-as-notas-fiscais) | TotalPass por período inicialmente. Wellhub por aluno e período após validar o arquivo brasileiro. |
| Exportação pelo fithook | Histórico, resumo e diferenças | Histórico, resumo e diferenças | CSV com os filtros e permissões da tela. |
| Repasse direto por API | [APIs públicas de acesso e reservas](https://ajuda.totalpass.com.br/hc/pt-br/articles/48940081973275-O-que-s%C3%A3o-as-APIs-da-TotalPass-e-o-que-eu-consigo-fazer-com-elas) | [Catálogo público de integrações](https://developers.wellhub.com/) | Consulta financeira automática não confirmada em nenhuma das duas. Entregar importação e lançamento assistido primeiro. |

## Etapa 1 · Preparar o piloto e os acessos

- [x] Identificar os conectores em `integrations.mjs`, os vínculos em `student_links`, as entradas em `visits` e os resultados em `operator_events`. Hoje o envio da confirmação depende do registro de presença.
- [x] Ensaiar em banco temporário com duas unidades, uma ficha vinculada às duas operadoras e uma homônima. Separar simulação, homologação, produção e eventos sem classificação.
- [x] Restringir o resumo de Repasses a administradores com módulo disponível, na API e na interface. A equipe mantém o acesso operacional conforme os módulos contratados.
- [x] Cadastrar Repasses no catálogo de módulos do superadmin, configurável por plano ou adicional em `platform-modules.mjs`. Exibi-lo dentro de Financeiro. Preservar o acesso operacional a Integrações e os planos existentes, sem contratar adicionais automaticamente.
- [ ] Solicitar em paralelo às operadoras as condições de homologação, os métodos aceitos para verificar presença sem catraca e a disponibilidade de API financeira. Obter modelos anonimizados dos relatórios e regras comerciais da unidade piloto antes de validar importadores reais.

**Aceite.** A troca de unidade separa credenciais, vínculos e valores. Acesso direto à API sem permissão é bloqueado. O piloto com dados fictícios pode prosseguir enquanto aguardamos os arquivos.

## Etapa 2 · Unificar check-ins, alunos e agenda

- [x] Em Hoje, reunir as entradas por horário com operadora, aluno, situação, prazo e próxima ação. Manter os filtros **Todas**, **TotalPass** e **Wellhub** ao abrir e fechar um detalhe.
- [x] Reaproveitar a ficha existente na primeira visita ou criar uma nova. Bloquear IDs em uso e exibir número da ficha e final do WhatsApp para distinguir homônimos. Preservar histórico anonimizado quando a ficha for excluída.
- [x] Mostrar status da conexão, ambiente, último evento recebido e pendências por operadora. Preservar visitas se uma integração for desconectada.
- [x] Vincular manualmente uma reserva a uma visita confirmada após conferência da identidade. Manter cancelamentos e faltas separados de check-ins. Preservar os créditos e o ranking das aulas particulares.
- [ ] Homologar por operadora o fluxo app do aluno → evento recebido → presença verificada → confirmação à operadora. Automatizar a verificação somente quando houver método aceito para aquela unidade. Manter registro assistido e fila de revisão para respostas incertas, sem reenvio cego. Observar as [regras de presença do Wellhub, seção 4.3](https://wellhub.com/pt-br/codigo-conduta-parceiros/).

**Aceite.** Na mesma unidade, dois eventos legítimos de origens distintas aparecem na ficha correta. Repetir um evento não cria nova visita. Um erro em uma operadora não impede atender a outra.

## Etapa 3 · Histórico, importação de visitas e exportação

- [x] Criar histórico paginado com filtros por período, aluno, operadora, situação e origem do registro. Indicar a primeira data coberta e lacunas conhecidas. Expor a consulta por Hoje e Integrações.
- [x] Importar o modelo CSV do fithook. Mostrar prévia com unidade, período, novos registros, duplicatas, erros e casos ambíguos. Bloquear arquivo de outra unidade e pedir confirmação antes de gravar.
- [ ] Validar modelos nativos anonimizados da TotalPass e do Wellhub antes de oferecer leitura direta dos respectivos arquivos.
- [x] Cruzar pelo ID estável do evento quando existir. Sem ID comum, sugerir correspondências por unidade, operadora, pessoa e horário, encaminhando ambiguidades para revisão. Importações antigas nunca disparam confirmações externas.
- [x] Exportar CSV dos resultados filtrados, incluindo todas as páginas. Minimizar dados pessoais, neutralizar fórmulas de planilha e manter credenciais e URLs de validação fora dos arquivos.

**Aceite.** Reimportar o mesmo período ou sobrepor dois arquivos não duplica as visitas. O CSV corresponde à consulta. Ausência de cobertura aparece como dado incompleto.

## Etapa 4 · Financeiro → Repasses → Previsão

- [x] Criar a seção Financeiro no painel da unidade, com Repasses e as abas **Resumo** e **Contratos**. Reservar **Demonstrativos** e **Conciliação** para as etapas seguintes. Abrir no mês atual e permitir consultar períodos anteriores.
- [x] Versionar contratos por unidade, operadora e vigência. Registrar o modelo de remuneração, valor por visita ou outra base contratada, teto por aluno, comissões, descontos por volume, ajustes, ciclo de apuração e data prevista de pagamento, conforme aplicável. A primeira versão calcula por visita no mês-calendário. Outros modelos ficam registrados sem estimativa automática.
- [x] Calcular em centavos com arredondamento documentado e competência pelo horário de São Paulo. Mostrar a memória de cálculo por aluno e operadora. Preservar a regra vigente à época da visita.
- [x] Contabilizar apenas confirmações reais elegíveis e histórico validado sem duplicatas. Excluir simulações, homologações, pendências, estornos e aulas particulares. Tratar faltas ou cancelamentos remunerados como itens contratuais separados quando comprovados.
- [ ] Conferir as [condições do contrato do Wellhub](https://assets-cdn.wellhub.com/docs/legal/ptr/may_24/br_99dece2652.pdf#page=2) e os contratos específicos da unidade piloto antes de usar valores reais.
- [x] Sinalizar contrato ausente, modelo ainda sem suporte ou histórico parcial. Exibir previsão parcial identificada e nunca preencher valores desconhecidos com zero. Mostrar projeção de fim do mês separada do acumulado já apurado, com premissas visíveis.

**Aceite.** Em um contrato fictício de R$ 15 por visita com teto de 12 por aluno, 14 visitas confirmadas do mesmo aluno no mês geram 12 remuneráveis, 2 acima do limite e R$ 180 previstos antes de descontos. Alterar a tarifa futura preserva o mês anterior.

## Etapa 5 · Registrar os demonstrativos oficiais

- [x] **TotalPass.** Digitar com prévia de conferência a unidade, o período, a data, a quantidade validada, o bruto, a comissão, os ajustes e o líquido do portal. O arquivo de visitas sozinho não comprova pagamento.
- [x] **Wellhub.** Testar o formato aceito pelo fithook com planilhas fictícias por visitante. Conferir o mês e os identificadores. Preservar o total por visitante sem estimar o valor de cada visita.
- [x] Oferecer lançamento consolidado por período quando só houver totais. Indicar se a comparação disponível é por período ou por aluno. Bloquear comparações entre bruto e líquido sem conhecer os descontos.
- [x] Validar formato, tamanho, moeda, datas e soma dos itens. Registrar responsável, origem, versão, identificação do arquivo e momento da importação. Gravar lotes em transação e manter a versão anterior ao corrigir um demonstrativo.
- [ ] Validar uma cópia anonimizada do Excel brasileiro do Wellhub no piloto. Na TotalPass, habilitar importação financeira apenas quando houver um modelo confirmado.

**Aceite.** Uma segunda importação idêntica não altera o saldo. Arquivo incompatível explica o erro sem gravar dados parciais. Um demonstrativo cadastrado não altera o caixa.

## Etapa 6 · Conciliar repasses e conferir depósitos

- [x] Comparar o previsto líquido e o líquido informado na mesma unidade, operadora, competência e nível de detalhe. Mostrar diferenças de quantidade, valor, teto, comissão, cadastro e período, com atalhos para os registros de origem.
- [x] Distinguir **aguardando demonstrativo**, **em análise**, **com divergência** e **conciliado**. Controlar o depósito separadamente como **pendente**, **parcial** ou **recebido**, com data, valor e referência da conferência bancária manual.
- [x] Permitir depósitos parciais e ratear um depósito entre competências sem reutilizar o mesmo crédito. Exigir justificativa para ajustes e reaberturas. Guardar o fechamento e o histórico de alterações.
- [x] Exportar pendências, demonstrativos e fechamento em CSV. Separar competência da visita e mês de entrada no caixa. Manter diferenças de operadoras distintas visíveis mesmo quando o total agregado se anular.

| Indicador | Regra |
| --- | --- |
| Previsto líquido | Valor elegível pelas regras vigentes, descontadas as deduções previstas |
| Informado líquido | Valor líquido do demonstrativo da operadora |
| Diferença de apuração | Informado líquido menos previsto líquido. Valor negativo indica apuração inferior à previsão. |
| Recebido | Soma dos créditos bancários conferidos e atribuídos ao período |
| Saldo a conferir | Informado líquido menos recebido. Valor negativo sinaliza crédito excedente. |

**Aceite.** Com R$ 180 previstos, R$ 165 informados e R$ 100 depositados, a tela mostra diferença de −R$ 15 e saldo de R$ 65. Um segundo depósito de R$ 65 zera o saldo bancário e conserva a divergência de apuração para análise.

## Etapa 7 · Indicadores e lançamento por unidade

- [x] Mostrar cartões de previsto, informado, recebido, saldo e divergências, com filtros de período e operadora. Cada indicador abre a composição do valor. Identificar dados incompletos e a última atualização por fonte.
- [x] Criar gráficos de evolução mensal, divisão por operadora, previsto versus informado versus recebido e projeção mensal. Mostrar valor médio por visita remunerada e quantidade de alunos no teto quando houver dados suficientes. Restringir o uso dos dados das operadoras às finalidades permitidas.
- [x] Testar migração e restauração do SQLite, permissões, isolamento entre contas e unidades, virada de mês, arredondamento, duplicatas, cancelamentos, correções e depósitos parciais. Verificar celular e computador.
- [x] Manter acesso pelo catálogo do módulo Repasses e permitir pausa e retomada de arquivos por unidade e operadora, preservando o atendimento e os fechamentos.
- [ ] Validar uma competência fechada de cada operadora com a unidade piloto, comparando relatório, painel e depósito. Registrar o responsável e a data da conferência antes de ampliar a liberação.

| Operadora | Demonstração local | Conferência de uma competência real | Liberação em produção |
| --- | --- | --- | --- |
| TotalPass | Lançamento manual e depósitos testados | Aguardando o demonstrativo e os créditos correspondentes | Pendente |
| Wellhub | Excel fictício e depósitos testados | Aguardando o Excel brasileiro e os créditos correspondentes | Pendente |

**Roteiro do piloto.** Na JV, conferir o contrato vigente e os check-ins de produção da competência escolhida. Comparar o bruto, os descontos, o líquido e a quantidade com o relatório do portal. Conferir os créditos no extrato e eventuais rateios. Explicar divergências, fechar o mês, exportar os relatórios e comparar os cartões com o fechamento. Em caso de arquivo incompatível, pausar a operadora em **Indicadores → Fontes e importações**. A pausa vale para todos os meses da unidade. Retomar após validar o arquivo em uma base de teste.

**Aceite.** O administrador consegue explicar os totais a partir dos documentos, resolver ou justificar diferenças e reproduzir o fechamento. Registrar separadamente a liberação de cada operadora.

## Etapa 8 · Verificar as fontes financeiras

**Decisão.** As páginas públicas consultadas não identificam uma API de demonstrativos de repasse para academias. O fithook segue com lançamento assistido e importação de planilhas compatíveis. Uma eventual API privada depende de documentação oficial aplicável à unidade. Nenhuma chave de acesso ou reserva é usada para buscar pagamentos.

| Operadora | Recursos publicados | Como conferir repasses |
| --- | --- | --- |
| TotalPass | A [documentação de integração](https://ajuda.totalpass.com.br/hc/pt-br/articles/48940081973275-O-que-s%C3%A3o-as-APIs-da-TotalPass-e-o-que-eu-consigo-fazer-com-elas) descreve validação de check-in e agendamentos. | Em [Academias → Pagamentos → Detalhes](https://ajuda.totalpass.com.br/hc/pt-br/articles/18969861899803-Como-visualizo-os-pagamentos-realizados), conferir período, data, quantidade validada, bruto, comissão e líquido. Registrar os dados do mês no fithook. |
| Wellhub | O [catálogo de integrações](https://developers.wellhub.com/) lista acesso, agendamentos, configuração e aplicativos parceiros. | O [guia brasileiro](https://wellhub.com/pt-br/partner-academy/como-navegar-no-portal/) indica o histórico em Financeiro e arquivos XLSX em Relatórios. Conferir o pagamento do mês. Só usar a importação se a planilha trouxer os valores e as colunas exigidas pelo fithook. |

A referência da Pacto descreve um fluxo de outro sistema. O formato exato da planilha brasileira da JV continua pendente de validação. Previsões são cálculos do fithook com o contrato cadastrado. Um depósito só entra como recebido após conferência do extrato.

- [x] Consultar os catálogos e guias oficiais, incluir os links em Demonstrativos e preservar os lançamentos manuais durante a pausa de arquivos.
- [x] Testar a preservação dos detalhes quando o mesmo total é lançado novamente como resumo.
- [x] Preparar a [conferência sem gravar](../README.md#demonstrativos-das-operadoras) do cálculo da TotalPass e da compatibilidade do Excel do Wellhub. Ensaiar com dados fictícios. A unidade ainda não tem relatórios reais disponíveis para o piloto.
- [ ] Validar o relatório real anonimizado e uma competência fechada por operadora, conforme as etapas 5 e 7.

**Se houver nova documentação**, consultar os canais oficiais da [TotalPass](https://ajuda.totalpass.com.br/hc/pt-br/articles/48941417163931-Quais-s%C3%A3o-as-etapas-para-se-integrar-%C3%A0-TotalPass) e do [Wellhub](https://wellhub.com/pt-br/partners/integrate-with-wellhub/). Solicitar a especificação de leitura de demonstrativos para academias brasileiras, as permissões por unidade e um exemplo anonimizado. Reavaliar a automação separadamente para cada operadora.

## Ordem de entrega

1. **Operação unificada** com as etapas 1 a 3. Iniciar as solicitações externas em paralelo com o piloto fictício.
2. **Previsão de repasses** com a etapa 4, disponível antes da chegada de demonstrativos.
3. **Conciliação e fechamento** com as etapas 5 a 7, liberados conforme a validação de cada operadora.
4. **Fontes financeiras** verificadas na etapa 8. Retomar a integração direta somente se a operadora documentar o recurso e liberar o acesso.
