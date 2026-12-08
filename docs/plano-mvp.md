# Lançamento do fithook

## Etapas e entregas

1. **Usabilidade na quadra — em teste.** Ensaiar a primeira visita e a presença recorrente na JV Futevolei com alunos, pacotes e check-ins fictícios. Retomar o levantamento real e os pedidos às operadoras ao preparar a homologação.
2. **Cadastro e login — disponível no protótipo local.** O responsável cria a unidade e convida professores ou recepcionistas. O acesso usa e-mail e senha, com código individual de recuperação. A verificação por e-mail fica para a implantação com serviço de envio.
3. **Alunos — disponível no protótipo local.** A recepção localiza a ficha pelo nome ou identificador, reúne TotalPass e Wellhub no cadastro da unidade e consulta plano e histórico. Ao resolver uma primeira visita, pode escolher uma ficha existente ou cadastrar um aluno. A pausa de cadastros preserva os vínculos de quem já tem ficha.
4. **Planos próprios — catálogo e vinculação disponíveis no protótipo local.** Administradores e professores cadastram mensalidades e planos por aula, incluindo aula avulsa e pacotes. A vinculação registra o Pix conferido manualmente e inicia a validade ou o saldo de aulas. Uma entrada pela operadora preserva o saldo particular. A integração com o Asaas fica para uma versão futura.
5. **Check-ins e ranking mensal — disponível no protótipo local.** O ranking da equipe conta as presenças particulares confirmadas por unidade e mês e atribui a mesma posição aos empates. Cada contagem abre a lista de presenças. O estorno registra o motivo na ficha, corrige o mês da entrada e recompõe o crédito no pacote original. Os vínculos de operadora seguem o fluxo de controle de acesso. [Código do Wellhub, seção 4.3](https://wellhub.com/pt-br/codigo-conduta-parceiros/)
6. **Integrações — conectores implementados, homologação externa pendente.** A aba Integrações orienta a ativação por unidade. TotalPass usa autenticação e cadastro de webhook pela API. Wellhub recebe eventos assinados e envia a validação de presença com o Gym ID da unidade. O teste local cobre reenvio, isolamento e resposta incerta. Para concluir a etapa, é preciso obter as credenciais, disponibilizar o receptor HTTPS, confirmar o método de presença aceito para as aulas e conferir uma visita em cada portal.
7. **Operação piloto e lançamento — ensaio técnico local concluído.** O turno fictício e a restauração do banco passaram na verificação automatizada. Faltam a observação de um turno com a equipe da JV, a publicação em HTTPS e a homologação das operadoras.

## Etapa 7 · Turno da JV

O ensaio usou duas fichas fictícias, um mensal de R$ 180 e uma aula avulsa de R$ 30, com Pix simulado. A recepção confirmou duas presenças particulares e resolveu uma primeira visita e um retorno por operadora. O reenvio de cada retorno conservou as seis entradas. Os dois alunos empataram em primeiro no ranking particular e a aula avulsa ficou com saldo zero.

Uma segunda instância abriu a cópia restaurada, aceitou o login da recepção e apresentou os mesmos alunos, planos, saldos, visitas e ranking. O ensaio pode ser repetido com `npm run piloto`.

### Observação com a equipe da JV

O piloto continua local por decisão da unidade. Em **Hoje → Roteiro do turno**, o professor e a recepção registram se concluíram cada atividade sem ajuda, com ajuda ou se ficaram impedidos de concluí-la. As observações ficam salvas por unidade e dia e podem ser consultadas depois no próprio roteiro. O teste automatizado de HTTPS, login e convites foi executado em uma instância temporária.

1. Peça ao professor para criar um plano mensal e uma aula avulsa, abrir a ficha de cada aluno fictício e registrar o Pix correspondente. Observe onde ele precisou de orientação.
2. Peça à recepção para registrar as duas aulas e resolver uma primeira chegada simulada por operadora. Repita com os mesmos alunos e confira se a equipe encontra as fichas existentes.
3. No encerramento, peça que confiram o saldo da aula avulsa e expliquem quais visitas entraram no ranking. Anote divergências e dúvidas antes de iniciar o turno com alunos reais.

## Etapa 1 em andamento

### Unidade piloto

- [x] Unidade escolhida: JV Futevolei, com aulas de futevôlei.
- [x] Recebimento atual: Pix direto na conta, com conferência manual.

O painel usa um pacote fictício de oito aulas por R$ 160, com Pix simulado. O professor pode buscar um aluno pelo nome, verificar o saldo e confirmar a presença. Os valores e as presenças de exemplo servem ao teste de usabilidade.

### Levantamento adiado para a implantação real

- [ ] Identificar a cidade/UF e o responsável por acompanhar o teste.
- [ ] Confirmar se a JV já atende por TotalPass, Wellhub ou ambas.
- [ ] Descrever uma primeira visita e uma visita recorrente. Anotar quem verifica a chegada, qual dispositivo utiliza e quem resolve um check-in pendente.
- [ ] Registrar um exemplo de plano próprio vendido, sua validade e como a equipe controla o saldo hoje.

### TotalPass

O responsável concluiu o cadastro no portal de desenvolvedores em 8 de dezembro de 2026, quando o app ainda se chamava Pista. O nome exibido pela operadora precisa ser conferido durante a homologação. A autenticação da unidade de teste e a homologação externa seguem pendentes.

O próximo passo é localizar a `place_api_key` da unidade de teste e configurar a chave do integrador no servidor. A primeira autenticação usa as duas chaves. Para testar a chegada em quadra, a equipe também precisa do usuário de teste liberado pela TotalPass e de um endereço HTTPS onde o fithook receba o check-in. Depois da homologação, a unidade poderá selecionar o sistema pelo nome homologado no portal de parceiros e gerar sua própria chave de ativação. [Portal de desenvolvedores](https://developers.totalpass.com/) · [Etapas oficiais](https://ajuda.totalpass.com.br/hc/pt-br/articles/48941417163931-Quais-s%C3%A3o-as-etapas-para-se-integrar-%C3%A0-TotalPass)

**Descrição preparada para o cadastro:** O fithook é um sistema de gestão para professores, estúdios e academias. Nossa unidade piloto é a JV Futevolei, que oferece aulas de futevôlei. Queremos integrar a validação presencial de check-ins da TotalPass por unidade. Quais métodos de registro de presença em quadra são aceitos para essa modalidade?

### Wellhub

**Situação:** canal identificado, solicitação de integração pendente.

O responsável pelo fithook apresenta o sistema pelo canal brasileiro de integração. A resposta da equipe deverá esclarecer a elegibilidade da unidade, o fluxo de controle de acesso e a forma de ativação disponível. [Cadastro de sistema de gestão](https://wellhub.com/pt-br/partners/integrate-with-wellhub/)

**Descrição preparada para a solicitação:** Desenvolvemos o fithook para gerir alunos e presenças por unidade. Nossa unidade piloto é a JV Futevolei, que oferece aulas de futevôlei. Como credenciar o fithook para controle de acesso? Após a aprovação, a unidade poderá ativá-lo pelo portal? Quais métodos de confirmação presencial em quadra são aceitos para essa modalidade?

### Critério de conclusão

A etapa de usabilidade termina quando o professor testar uma chegada particular e uma chegada de operadora simulada e conseguir identificar a situação de cada aluno. O envio dos pedidos e o acompanhamento da homologação passam para a etapa 6.
