# PACE

Aplicação **mobile-first** de organização pessoal, hábitos, treino, atividade
física, alimentação e performance.

Stack: **React 19 + TypeScript + Vite**, estruturada para ser empacotada com
**Capacitor** para iOS e Android sem reescrever a aplicação.

Esta fase entrega a fundação: navegação, sistema de design, onboarding, perfil,
dashboard e persistência local. Sem IA, sem pagamentos, sem autenticação.

---

## Como correr

```bash
npm install
npm run dev
```

| Comando | O que faz |
| --- | --- |
| `npm run dev` | Servidor de desenvolvimento em <http://localhost:5173> (e na rede local, para testar no telemóvel) |
| `npm run build` | Type-check + build de produção para `dist/` |
| `npm run typecheck` | Só o TypeScript, em modo estrito |
| `npm test` | Testes do domínio (Vitest) |
| `npm run preview` | Serve o build de produção |

Em Chrome/Edge, *DevTools → Toggle device toolbar* dá a vista de telemóvel.

---

## Arquitetura

Camadas com dependências num só sentido — de cima para baixo, nunca ao contrário.

```
src/
  core/              vocabulário e utilitários puros
    types.ts             o modelo de domínio inteiro, tipado
    constants.ts         enums, catálogo de objetivos, rotas, faixas de IMC
    factories.ts         construtores de registos, com defaults completos
    utils/               id · date · units · format
  domain/            lógica de negócio pura (sem DOM, sem storage, testada)
    metrics.ts           IMC, categoria, idade, intervalo de referência, TMB
    progress.ts          progresso diário, sequências, vista semanal
    nutrition.ts         totais por refeição e por dia, com o que não sabe
    coach/               o assistente: tipos, segurança, evidência, plano de corrida
  data/              persistência
    snapshot.ts          forma do documento guardado + migrações
    store.ts             snapshot em memória, escrita debounced, reatividade
    repositories.ts      uma vista tipada por coleção
    seed.ts              conteúdo de demonstração (descartável)
  platform/          ← as portas nativas
    types.ts             uma interface por capacidade
    web/                 implementações para browser
    index.ts             resolve web vs nativo em runtime
  services/          orquestração entre dados e ecrãs
    profile.ts           criar/editar o perfil, derivar métricas
    dashboard.ts         view-model do ecrã "Hoje"
    nutrition.ts         refeições, plano, água, objetivos, catálogo de alimentos
    coach.ts             contexto autorizado, conversa e aplicação das propostas
  ui/                sistema de design (Card, Chip, Ring, Row, Dialog, …)
  features/          um módulo por área
    onboarding/ today/ agenda/ workout/ activity/ nutrition/ assistant/ profile/
  app/               bootstrap, providers, router, shell
  styles/            tokens · base · layout · components · screens
```

**As línguas**

A aplicação fala português, inglês, espanhol e francês. Escolhe-se no primeiro
ecrã e em Perfil → Língua e aspeto; sem escolha vale a do telemóvel.

- Os textos escrevem-se em português, no sítio onde são usados: `t('Guardar')`,
  ou `t('{0} de {1}', feitos, total)`. O texto é a chave.
- As traduções estão em `src/i18n/{en,es,fr}.json`, e os nomes dos alimentos da
  tabela em `src/i18n/foods.{en,es,fr}.json`.
- `src/i18n/dictionaries.test.ts` lê o código e falha se faltar uma tradução, se
  sobrar uma antiga ou se um valor `{0}` se perder. Um texto novo só passa com as
  três traduções.
- O que o Worker diz por sua conta está em `worker/src/linguas.ts` e
  `worker/src/licenca.ts`. A IA recebe a língua à parte das instruções.
- Em todas as línguas, os textos servem a qualquer pessoa: sem supor o género.

**Regras que mantêm isto escalável**

- Um ecrã nunca faz contas nem toca numa coleção: pede um view-model a um serviço.
- O domínio é puro e testado — reutilizável tal como está por um backend ou por
  uma futura camada de IA.
- Armazenamento canónico é **sempre métrico e ISO**: massa em kg, comprimento em
  cm, distância em metros, dias como `YYYY-MM-DD` locais. As unidades do
  utilizador afetam apenas a apresentação.
- Nenhum componente escreve cores ou medidas — só *tokens* CSS.
- Nenhuma feature importa um plugin nativo. Importa uma porta.

---

## Agenda, hábitos e sequência

### Escalas

A agenda tem uma única peça de estado — a data âncora — e quatro escalas
derivadas dela: **dia**, **semana**, **mês** e **ano**. Mudar de escala mantém o
dia em que estavas. A navegação não tem limites: qualquer data, passada ou
futura, é alcançável.

### Três tipos de item

| | O que é | Repete | Essencial (dia perfeito) |
| --- | --- | --- | --- |
| **Evento** | Um bloco de tempo — reunião, consulta, aula | Regra de recorrência | Nunca |
| **Tarefa** | Algo para fazer num dia | Não | Só se for marcada essencial |
| **Hábito** | Algo que se repete | Frequência própria | Só se for marcado essencial |

### Recorrência

`domain/recurrence.ts` responde a uma pergunta — esta regra produz uma ocorrência
neste dia? — para `none`, `daily`, `weekly`, `monthly` e `yearly`, cada uma com
intervalo e limite opcional.

Duas decisões que valem a pena conhecer:

- **Mensal e anual saltam em vez de encolher.** Uma regra ancorada ao dia 31 não
  produz nada em fevereiro. Encolher para 28 inventaria uma ocorrência que o
  utilizador nunca pediu, e transformaria "todo o dia 31" em "no fim de cada mês".
- **O intervalo semanal conta semanas inteiras**, não a diferença bruta de dias,
  para que "de 2 em 2 semanas, à segunda e à sexta" não se desalinhe.

Os hábitos têm a sua própria frequência (diária, dias úteis, dias específicos, de
X em X dias), porque um hábito é ancorado à data de início e não a um evento.

### O que comprova uma coisa feita

"Registar o que comi" dava-se por feito com um toque, sem refeição nenhuma escrita.
Um hábito ou uma tarefa tem agora um *fica feito com* (`proof`, em
`domain/proof.ts`): um toque, ou um registo de refeição, água, treino, sono ou peso.

- Com registo, o círculo não se enche à mão: o toque leva ao registo que falta, e
  ele é que o enche. Na água, o próprio toque é um copo.
- Sem escolha, decide o título, e só quando fala de **registar**: "Registar o
  jantar" pede a refeição, "Comer fruta" continua a ser um toque.
- Nada disto se guarda. `progressDataset` junta-o ao que se lê, e por isso o dia,
  a agenda, a sequência, os pontos, a equipa e a IA dizem todos o mesmo. Apagar o
  registo volta a pôr a coisa por fazer.
- O que já estava marcado à mão fica como estava.

### O dia perfeito e a sequência

São duas coisas, e durante muito tempo foram a mesma:

- Um dia **conta para a sequência** com **um registo, seja ele qual for** — um
  treino, uma refeição, um copo de água, a noite, o peso, um hábito, uma tarefa.
  Enquanto hoje não tem nenhum, o cartão da chama traz os botões para o fazer.
- Um dia é **perfeito** quando todos os itens marcados como *essenciais* estão
  feitos. É um prémio, com conta própria, e já não decide se a sequência vive.

Pedir tudo, todos os dias, fazia da sequência uma coisa a perder em vez de uma
coisa a construir. Quatro regras mantêm-na humana:

1. Um dia **sem essenciais e sem nada feito é neutro** — não prolonga nem quebra.
2. **Hoje nunca quebra** enquanto ainda está por terminar.
3. **Folgas.** Cada sete dias mantidos dão uma, até duas guardadas. Um dia
   falhado gasta uma sozinho, e a sequência segue.
4. **Nada é guardado.** Tudo se lê dos registos: corrigir ontem corrige a
   sequência.

Avaliar um dia via `dailyProgress` é O(registos); fazê-lo para dois anos de
histórico a cada render não é aceitável, por isso `domain/streak.ts` indexa os
dados uma vez e responde a cada dia em tempo quase constante.

### Notificações locais

O planeamento é puro e testável (`domain/notifications.ts`); a entrega passa pelo
`NotificationsPort`. No browser o port declara-se indisponível e o ecrã de
definições diz isso em vez de fingir — o plano continua a ser calculado e
inspecionável.

A regra de "não criar notificações excessivas" é aplicada em dois sítios:

- **Por hábito.** Uma janela com intervalo curto gera muitas notificações. O
  formulário mostra a contagem em tempo real e, acima de 8 por dia, exige
  confirmação explícita antes de guardar. "De 30 em 30 minutos, das 08:00 às
  22:00" são 29 avisos — algo razoável de querer e péssimo de receber por acidente.
- **No total.** Um teto de 64 notificações agendadas, para que uma configuração
  má não afogue a fila do sistema operativo.

Há ainda uma janela global de silêncio no perfil, a que todas as janelas de
hábito são recortadas, e lembretes cujo instante já passou são descartados —
ambas as plataformas disparam imediatamente uma notificação agendada no passado,
o que receberia o utilizador com uma rajada de avisos velhos sempre que abrisse
a aplicação.

### Pontos, missões e conquistas

Registar um treino não dava nada em troca: escrevia-se, e o ecrã ficava igual.
`domain/rewards.ts` trata disso, puro e testado:

- **Pontos** por cada coisa feita, com o movimento a valer mais (50) e um tecto
  por dia, para registar vinte refeições não fazer um nível.
- **Três missões por semana**, com o alvo um degrau acima da semana anterior.
- **Níveis e dezoito medalhas.** O ecrã é `/conquistas`.

Nada disto é guardado — sai dos registos, como a sequência. O que se guarda, em
`settings.celebration`, é só o que já foi festejado, para não festejar duas vezes.

O **registo rápido** (`services/quickLog.ts`) existe para quem não quer montar um
plano: desporto, tempo, como correu. Um jogo registado à parte não esconde o
treino que estava marcado para o dia (`planForDay`).

### Partilhar

`features/share/` desenha uma imagem de 1080×1920 no telemóvel e entrega-a ao
menu de partilha do sistema (`SharePort`), onde aparecem o Instagram e o resto.
Não passa por servidor nenhum, e leva só o feito e os números dele: nunca o nome,
o peso nem o percurso. Sem menu de partilha, guarda a imagem.

### Publicar

Um treino ou uma atividade publica-se ao acabar, no histórico ou no detalhe
(`features/post/`, no ecrã `/publicar/<treino|atividade>/<id>`). O post leva os
músculos trabalhados e a carga total, ou o desenho do percurso e os km, sobre um fundo
à escolha ou sobre fotografias e vídeos. Sai para o menu de partilha do telemóvel, para
os ficheiros, ou para a equipa.

- **Uma corrida ou uma caminhada com GPS** leva também o ritmo de cada quilómetro
  (`kmSplits`, em `src/domain/activity.ts`), que se vê ainda no detalhe da atividade. O
  quilómetro em que o GPS falhou fica sem ritmo.
- **O que vai é o que se vê** (`src/domain/post.ts`). O percurso vai em desenho, sem
  mapa nem coordenadas, e dá para lhe cortar o princípio e o fim.
- **As fotografias e os vídeos são sempre feitos de novo no telemóvel**, e por isso
  perdem o sítio onde foram tirados. Um vídeo fica com 30 segundos, no máximo.
- **Nem todos os telemóveis fazem vídeos.** Quando não dá, a app diz e propõe uma
  fotografia. O vídeo é feito com a `mediabunny` (MPL 2.0) e as letras são a Barlow
  Condensed (OFL 1.1).

### A semana na aba dos treinos

`services/trainingWeek.ts` junta o que se fez, os planos com dia marcado e o plano de
corrida: cada dia mostra o treino feito, por fazer ou que ficou por fazer. Tocar num dia
deixa escolher os treinos desse dia da semana, e a escolha vale para todas.

### O teu mês

No fim de cada mês, `services/month.ts` junta o que se fez numa história de poucas
páginas (`/mes/AAAA-MM`): os treinos, os quilómetros, a melhor sequência, o dia mais
forte. O convite aparece no Hoje do dia 1 ao 7, e os meses anteriores ficam nas
Conquistas. Uma página sem nada para dizer não aparece. A imagem para partilhar
segue a regra de cima, e também não leva comida nem hábitos.

### A evolução do corpo

`/corpo`, a partir do Perfil. Cada peso registado fica em `bodyEntries`, uma vez por
dia, e desenha o gráfico. As **fotografias ficam só no telemóvel**: vivem à parte, em
IndexedDB (`platform.photos`), sem a localização, e não entram na conta, na cópia de
segurança nem no que a IA lê.

### O lembrete da sequência

Um aviso por dia, à hora escolhida no perfil (20:00 por omissão), e **só se
ainda não se fez nada hoje**. Quem já marcou uma coisa não recebe nada.

Não passa pelo planeador acima, porque na web as notificações locais só
disparam com a aplicação aberta. Este chega por **Web Push**, enviado pelo
Worker (`worker/src/push.ts`), e acorda a aplicação fechada. No iPhone isso
exige a PACE instalada no ecrã principal, em iOS 16.4 ou mais recente.

O servidor sabe o mínimo: o endereço de push que o browser dá, a hora, o fuso
horário, e "o dia de hoje fechou" — um sim ou não. O push vai **vazio**; o
texto ("basta uma coisa hoje para manteres os teus 12 dias") escreve-o o
service worker no telemóvel, com um número que nunca sai de lá.

---

### O tutorial

Quem acaba o onboarding dá uma volta pelos seis separadores, com o ecrã
verdadeiro por trás e um cartão a dizer para que serve (`src/features/tour/`).
Acaba a perguntar por onde começar. Salta-se em qualquer altura e revê-se no
perfil, em Ajuda. O que o liga é `settings.celebration.tour`: só fica verdadeiro
numa conta nova, e por isso quem já usava a PACE não o vê sem o pedir.

## Treino

### Criar

Um plano tem nome, tipo, duração estimada, descrição e exercícios. Os oito tipos
são musculação, funcional, calistenia, HIIT, mobilidade, Pilates, desportivo e
outro. Cada exercício guarda séries, repetições, carga, duração, descanso e notas.

Os exercícios são escritos por nome, não escolhidos de uma lista fixa: o catálogo
cresce do que as pessoas realmente treinam. Um nome que já exista é reutilizado
(comparação sem distinção de maiúsculas), senão "Supino" e "supino" partiriam o
gráfico de evolução em dois.

### Executar

A sessão tem rota própria (`/treino/sessao`) e esconde a navegação inferior —
a meio de uma série é o pior momento possível para tocar num separador por engano.

Mostra o exercício atual, a série atual, repetições e carga, o progresso, o tempo
decorrido e um cronómetro de descanso que arranca sozinho ao concluir uma série
(e só quando ainda falta alguma). Repetições e carga são editáveis no momento com
steppers: o que se planeia e o que se levanta divergem constantemente, e obrigar
a sair da série para o dizer é como os registos deixam de ser verdadeiros.

Um treino sem exercícios (um jogo de ténis, uma aula de dança) mostra o relógio e
quanto falta para o tempo marcado, em vez de séries.

A alteração aplica-se **à série em que estás**, não retroativamente às anteriores.

No fim: duração real medida pelo relógio, exercícios e séries concluídos, volume
(ou repetições), RPE numa escala Borg CR10, dificuldade e notas.

### Histórico e evolução

Duas vistas dos mesmos registos: **sessões** (o que fizeste) e **evolução** (como
um movimento se moveu). A segunda é indexada ao exercício e não ao plano, porque
é essa que responde a "estou a ficar mais forte" — o mesmo movimento aparece em
vários planos.

O volume (reps x kg) só é mostrado onde faz sentido — musculação, calistenia,
funcional. Numa sessão de mobilidade ou num jogo, um zero honesto seria só ruído,
por isso aparecem repetições em vez disso.

### Idade e data de nascimento

O `<input type="date">` foi substituído por três controlos explícitos: dia, mês
(lista) e ano (numérico). As regras do campo nativo variam entre browsers e
plataformas, o segmento do ano é fácil de saltar no telemóvel, e um valor meio
escrito reportava-se como vazio. Uma data que não existe (31 de fevereiro) nunca
sai do componente.

A idade aceite vai dos **10 aos 130 anos**, validada no onboarding e no perfil, e
a data de nascimento passou a ser editável no perfil — antes, corrigi-la exigia
repor a aplicação inteira.

---

## Atividade

A Atividade vive no separador Treino, ao lado dos treinos.

Seis tipos — corrida, caminhada, caminhada rápida, bicicleta, hiking e outro —
lidos pela métrica certa: quem corre pensa em minutos por quilómetro, quem
pedala pensa em quilómetros por hora. Mostrar a errada é o detalhe que denuncia
uma aplicação feita por quem não treina.

### Sessão em tempo real

Ecrã inteiro, sem barra de navegação: cronómetro grande, distância, ritmo e
subida, com pausa e terminar. A pausa exclui-se do tempo — `pausedTotalSec`
acumula, e o tempo decorrido mede-se do relógio em vez de um temporizador,
porque o telemóvel pode adormecer a meio.

A localização entra pelo `GeolocationPort`, nunca pelo `navigator` diretamente.
Na web é a API do browser; em nativo passa a ser a do sistema com permissões de
segundo plano, sem uma linha mudar no ecrã.

Dois filtros protegem o percurso: um ponto que o telemóvel admite ser impreciso
(>40 m) é descartado, e um ponto a menos de 8 m do anterior é ignorado — sem
isso, esperar num semáforo acrescenta cem metros de rabisco ao traçado.

Num browser, o iPhone para o GPS quando o ecrã se apaga. Quando ficam mais de 60
segundos e 100 metros sem pontos, o ecrã, o resumo e o detalhe dizem quanto tempo
falta, e que esse troço conta em linha reta.

### O mapa

É o traçado do percurso, não um mapa de ruas: sem fornecedor de tiles, sem chave
de API e sem chamada de rede, o que significa que funciona offline e dentro de
uma WebView com política restrita. A longitude é escalada por cos(latitude) para
o traço manter as proporções — sem isso, um percurso em Lisboa sai esticado 20%
para o lado.

### Objetivos

"Correr 20 km esta semana", "caminhar 30 minutos por dia", "bicicleta 3 vezes
por semana": tipo de atividade (ou qualquer), métrica (distância, tempo, vezes),
período (dia ou semana) e meta. O nome escreve-se sozinho a partir das escolhas.

As metas guardam-se em unidades canónicas (metros, segundos) e mostram-se nas
unidades do utilizador. O progresso aparece automaticamente no ecrã Hoje.

### Histórico

Distância, tempo e frequência por semana, mais uma linha de tendência do ritmo —
invertida, para que melhorar suba, que é o que toda a gente lê num gráfico. O
ritmo semanal é ponderado pela distância, não a média das sessões: uma corrida
longa e constante deve pesar mais do que um sprint.

### Integração com Health

Ainda não implementada, como pedido. O `HealthPort` já devolve
`ActivitySession[]` em `readWorkouts()`, e cada sessão tem `source` e
`externalId` para que uma importação repetida não duplique registos.

---

## Alimentação

### A regra que manda em tudo: nunca inventar um valor

Um alimento escrito à mão, sem rótulo à frente, tem proteína **desconhecida** —
não zero. Se uma refeição tiver um alimento desses, o total de proteína dessa
refeição também é desconhecido, e não "a soma do resto".

`src/domain/nutrition.ts` existe para garantir isso. Cada total traz um número
**e** a contagem do que não conseguiu resolver:

```ts
totalsOf(items, foods) // → { values, unknown, itemCount }
```

- Um nutriente fica `null` quando nenhum item se resolveu — o ecrã escreve "—",
  nunca 0.
- Fica com número **e** asterisco quando parte se resolveu; a nota por baixo diz
  que há alimentos sem esse valor e que não entram no total.
- Um dia de comida sem rótulo aparece como desconhecido, não como um dia sem
  calorias. É essa a diferença entre registar e mentir.

### Quantidades

Cada item guarda a sua unidade (`g`, `ml`, `unidade`, `porção`) em vez de ser
convertido na entrada. Mililitros só viram gramas se o alimento tiver densidade
(`gramsPerMl`); unidades só se tiver peso por unidade (`gramsPerUnit`). 1 ml = 1 g
é verdade para a água e falso para o azeite, por isso não se assume.

Os valores guardam-se por 100 g. Num rótulo de bebida, que os dá por 100 ml,
`gramsPerMl` fica a 1 e as contas batem certo em mililitros.

### De onde vem um alimento

A folha "Adicionar alimento" (`FoodPicker.tsx`) tem uma procura só, que olha para
três sítios por esta ordem:

1. **Os alimentos da pessoa** — os mais usados primeiro, com a quantidade da
   última vez. O `+` junta-os sem mais perguntas.
2. **Alimentos comuns** — 226 alimentos que vêm com a aplicação
   (`src/domain/foodTableData.ts`) e funcionam sem rede. Os valores são os da
   tabela do USDA (SR28, domínio público), medidos em laboratório. O ficheiro é
   gerado: a lista e os nomes em português estão em `tools/foods.txt`, e
   `python3 tools/build-foods.py <pasta do SR28>` volta a criá-lo. Nos EUA os
   hidratos incluem a fibra; o gerador desconta-a, para ficarem como num rótulo
   europeu.
3. **Rótulos** — o Open Food Facts, através do Worker.

`Food.source` diz sempre de onde vieram os valores (`manual`, `table`,
`database`, `barcode`, `ai_estimate`), e corrigir um deles à mão passa-o a
`manual`. Todos entram pela mesma porta, `keepFood()` em
`src/services/nutrition.ts`: o mesmo código de barras, ou o mesmo nome e marca, é
o mesmo alimento, e os valores que a pessoa já tinha nunca são trocados.

Uma refeição que se repete aparece em "Costumas comer", e regista-se com um toque.

### Código de barras

O Safari não lê códigos de barras sozinho, por isso a leitura é feita no
telemóvel com o ZXing em WebAssembly (`zxing-wasm`, MIT; o ZXing-C++ é Apache
2.0). É quase 1 MB, vem do próprio site e só se descarrega quando alguém abre o
leitor. A imagem da câmara não sai do telemóvel; o que sai é o número.

- O leitor é um port (`platform.scanner`), como o GPS e a voz: uma aplicação
  nativa troca-o sem mexer nos ecrãs.
- Um código só conta quando duas leituras seguidas concordam e o algarismo de
  controlo bate certo.
- Sem câmara, há a fotografia do código e o número escrito à mão.
- "Não existe" e "não consegui procurar" são respostas diferentes. Um produto que
  não exista cria-se com o código já posto, e da vez seguinte é encontrado sem
  rede.

### Diário, plano e histórico

Três vistas, porque são três perguntas diferentes:

- **Diário** — o dia que se está a viver: energia e nutrientes contra as metas,
  água com adição rápida e anulação, refeições registadas e as do plano ainda por
  marcar. A navegação de datas é ilimitada, como na agenda.
- **Plano** — a semana decidida com antecedência: dia → refeição → alimentos →
  quantidades. Escolher vários dias de uma vez cria uma entrada por dia, porque
  "almoço igual de segunda a sexta" é o caso normal. Marcar como feita copia os
  itens para uma refeição real, e o plano fica intacto.
- **Histórico** — consistência do registo (dias registados, seguidos, %), a média
  por dia, energia dos últimos 14 dias e as últimas refeições. A média conta só
  dias com registo: um dia por registar não é um dia sem comer. A consistência mede **o
  hábito de registar, não a qualidade da alimentação** — a app não classifica o
  que se come.

### Objetivos

Calorias, proteína, hidratos, gordura, fibra, água, número de refeições ou um
objetivo próprio, por dia ou por semana. As metas do dia preenchem-se todas na
mesma folha, e um campo vazio é "sem meta". A app **não sugere números**: uma meta
é uma decisão de quem a define, e nada aqui é uma recomendação médica. O que faz é
a conta das calorias que os macros escritos dão. Num objetivo
"outro", a PACE assume que não sabe medir e diz "acompanhado por ti" em vez de
inventar progresso.

### O que a IA lê

Com a categoria autorizada, o pedido leva os últimos sete dias já somados
(`nutritionDigest()`), com o que não se sabe contado à parte. As contas fazem-se na
aplicação, e não no modelo.

Vai também o que se comeu em cada refeição dessa semana: nome, marca,
quantidade e valores, com a última refeição registada à cabeça. É o que deixa
perguntar "este snack é saudável?" sem o descrever outra vez.

### Uma refeição por fotografia

A IA diz o que vê no prato, estima as quantidades e pergunta se estão certas e o que
não se vê (azeite, molhos). A proposta abre numa folha (`MealPlanSheet`) com cada
alimento e a sua quantidade, para emendar ou tirar, e as calorias acompanham. Emendar
ali não gasta perguntas à IA, e só o botão "Registar" escreve no diário.

---

## A camada de IA

### Quem responde é a IA, sempre

Todas as respostas vêm do Claude, através de um Cloudflare Worker (ver a secção
do backend, mais abaixo). **Não há respostas escritas de antemão.** Já houve um
motor de regras no telemóvel que respondia quando o servidor falhava, e uma frase
feita passava por uma resposta pensada. Saiu.

Quando a IA não responde, o ecrã diz porquê — sem internet, demorou de mais, o
limite do dia, o servidor com problemas — e guarda a pergunta com os anexos para
"Tentar outra vez". A única exceção é a segurança: perante sinais de urgência, a
falha vem com a indicação de ligar 112.

A chave da Anthropic nunca está no bundle: vive no Worker, o browser conhece só o
endereço dele, e a resposta do modelo é validada antes de chegar ao ecrã.

### Nunca inventar evidência

`domain/coach/references.ts` é um catálogo de referências reais, escritas por
extenso e com ligação: OMS 2020, posições da ACSM, as meta-análises de volume e
frequência de Schoenfeld, Morton 2018 para proteína, Foster 2001 para carga
interna, Buist 2008 para a regra dos 10%, o consenso da AASM sobre sono, a EFSA
sobre água.

A regra é simples e não tem meio-termo: **cada afirmação sobre treino,
recuperação, alimentação ou performance aponta para uma referência, ou é marcada
como convenção prática sem evidência forte.** O bloco `caveat` existe para isso,
e é usado — o plano de corrida diz, na cara do utilizador, que a regra dos 10%
não reduziu lesões no ensaio que a testou.

Uma citação partida não aparece: `referencesByIds` deixa cair ids que não
existem, para uma fonte inventada nunca chegar ao ecrã.

### O que a IA pode ler

Nada, por omissão. `settings.ai` guarda um interruptor geral e oito categorias
— perfil, objetivos, treinos, atividade, alimentação, hábitos, sono e feedback —
e `buildContext` monta o retrato **categoria a categoria**, de forma
deliberadamente repetitiva, para se ver o que cada autorização abre. Uma
categoria desligada não chega ao motor vazia por acaso: chega vazia por
construção, e é por isso que a resposta consegue dizer honestamente que não sabe.

O resumo da semana segue a mesma regra: `domain/week.ts` faz as contas da semana
que acabou só com as categorias autorizadas, e a IA recebe-as já feitas e escreve
o texto. O que a pessoa não autorizou vai dito como tal, e não como "sem registos".

### O que faz

Conversa, lê fotografias, vídeos e ficheiros, e **propõe ações**: treinos, planos
de corrida, hábitos, refeições, alimentos, eventos, horários e playlists. Cada
proposta traz um cartão com o que exatamente vai acontecer, e um botão. Nada é
escrito na aplicação sem esse toque, e uma proposta de semana nunca mexe em
compromissos que não mostrou: abre uma folha onde cada linha muda de dia, muda de
hora ou sai.

Com cada pergunta seguem as últimas mensagens da conversa, **com um resumo do que
a IA propôs** — é o que deixa "mas só de superiores" corrigir o treino anterior.

### Montar a semana

`/plano-inicial` faz cinco perguntas (dias, sítio, tempo, experiência, comida), mostra
o pedido por extenso e só então o envia. A resposta vem em propostas, até dois treinos
e um plano alimentar (`create_meal_plan`), que se guardam juntas ou uma a uma. Quem
ainda não tinha a IA ligada liga-a ali, sem abrir categoria nenhuma. Se a IA falhar,
diz-se porquê e as respostas ficam para tentar outra vez.

Um alimento que está na tabela da aplicação fica com os valores medidos; os outros
ficam com os da IA, marcados como estimativa. Guardar um plano alimentar não apaga o
que havia: volta-se a ele em Alimentação → Plano.

### Segurança

`domain/coach/safety.ts` lê a pergunta no telemóvel. Se ela tiver sinais de
urgência (dor no peito, falta de ar, desmaio) e a IA não responder, a pessoa vê a
indicação de ligar 112, e não uma mensagem de erro. O resto da triagem está nas
instruções do modelo: sintomas, lesões, medicação, gravidez ou perturbações
alimentares encaminham para um profissional.

Os termos são propositadamente amplos: um falso positivo custa uma frase a mais
a mandar procurar ajuda, um falso negativo custa muito mais.

---

## Voz, anexos, horários e música

### A voz nas sessões

Uma corrida do plano é guiada por voz. No aquecimento, a voz diz quantas séries
vêm e de que são feitas ("8 séries, cada uma 1 minuto a correr e 1 minuto e meio
a caminhar"), e repete-o um minuto antes de acabar; depois anuncia cada série,
cada recuperação, os últimos 10 segundos, o arrefecimento e o fim. Nas corridas
por distância, anuncia cada quilómetro, a metade e a chegada — **só com
distância medida pelo GPS**. No treino de força, diz o exercício, a série e o
alvo, o descanso, e o que vem a seguir.

As frases e o momento de as dizer estão em `src/domain/guidance.ts`, puros e
testados. A voz é a síntese do próprio telemóvel, sem rede. O iPhone só deixa
uma página falar depois de um toque, por isso é o toque em "Começar" que a
desbloqueia. O ecrã fica aceso durante a sessão — com ele apagado, a página
suspende-se e a voz com ela. Liga-se e desliga-se no ecrã da sessão e no perfil.

### Anexos para a IA

O "+" ao lado do campo abre três caminhos: fotos e vídeos, ficheiros, ou um link.
São dois seletores à parte porque o iPhone só abre logo a aplicação Ficheiros
quando a lista não tem imagens. Cabem até 6 coisas por mensagem, 12 partes.

No ecrã, uma foto aparece como "Foto" e um vídeo como "Vídeo"; o nome do
ficheiro nem sai do telemóvel. Um documento mostra o nome.

O modelo não lê vídeo: de cada vídeo tiram-se 4 fotogramas espalhados pela
duração, enviados como imagens marcadas como tal. Aceitam-se também PDFs (até
4 MB), ficheiros de texto e CSV, e fotografias em formatos que o modelo não lê
(HEIC), convertidas para JPEG. O servidor aceita também o formato antigo, de um
anexo só, porque uma app instalada só se atualiza quando é aberta.

**Word, Excel e PowerPoint** (`src/features/assistant/office.ts`) leem-se no
telemóvel, sem bibliotecas: por dentro são um ZIP com XML. Segue só o texto, com
as tabelas em colunas, as horas e as datas escritas como tal e as células unidas
repetidas. O ficheiro e as imagens que traga não saem do telemóvel. Os formatos
antigos (`.doc`, `.xls`) não se leem, e a aplicação pede um PDF.

**Nas perguntas seguintes** (`src/services/chatFiles.ts`) o ficheiro volta a
seguir, porque o modelo não se lembra de nada de um pedido para o outro.
Documentos e links voltam enquanto a mensagem deles for uma das últimas 10; das
fotografias, só as últimas, e só se não vierem outras. Ficam guardados no
telemóvel, em IndexedDB, fora da conta e da cópia de segurança, e apagam-se com
a conversa.

Uma leitura repetida custa pouco: o Worker põe os documentos à frente de tudo e
sempre pela mesma ordem, e a Anthropic guarda uns 5 minutos o que já leu. Quem
pergunta outra vez dentro desse tempo paga cerca de um décimo pelo ficheiro. As
fotografias vão junto da pergunta e não se guardam.

### Links para a IA

Um link junta-se pelo "+" ou cola-se na mensagem, até 3 de cada vez. Quem o abre é
o servidor (`worker/src/links.ts`), porque um browser não deixa uma página ler
outra; o modelo não vai à internet. De uma página vai o texto da parte principal
(até 30 000 caracteres) e, se for uma receita, os ingredientes e os passos
primeiro. Também se abrem PDFs, imagens, e documentos do Google e do Dropbox
partilhados com toda a gente. De um vídeo só chegam o título e a descrição.

Só se abrem endereços públicos, e cada salto é verificado antes de se dar. O que
lá está segue marcado como dados de terceiros, nunca como instruções, e as
propostas continuam a precisar de um toque. Quando uma página não abre, é a
aplicação que o diz, com o motivo, por cima da resposta. Com um servidor por
atualizar, diz que a resposta foi escrita sem ver a página.

### Treinos nos seus dias

Um treino proposto pela IA traz os seus dias e, se o plano só começa mais à frente,
a data em que começa (`startDate`): antes dela não aparece no dia nem na semana. Ao
organizar a semana (`apply_schedule`), cada linha vai para o treino com o mesmo
nome. Se o nome não existir, ou servir a mais do que um treino, fica como hábito
com hora, e nenhum treino muda de dia.

### Tirar o que já lá está

A IA também pode propor tirar treinos, hábitos e o plano de corrida (`remove`),
quando a pessoa o pede. O botão é vermelho, diz o nome de cada coisa que sai, e só
faz alguma coisa depois de confirmado. Tirar é arquivar: o histórico do que já foi
feito fica.

A IA só escreve títulos. Quem os procura é a aplicação, no momento em que a
resposta chega, e guarda os registos encontrados: aceitar primeiro um treino novo
com o nome do antigo não faz perder o novo. Um título que não existe não vira botão.

Uma resposta pode trazer até 6 propostas, e "Confirmar as N propostas" aceita-as de
uma vez, a começar pelo que sai. Ficam de fora as que se reveem numa folha própria
(horários, semana, refeições). Uma proposta aceite fica marcada na conversa, para
não se repetir depois de fechar a aplicação.

A data de hoje segue com o dia da semana, e com as duas semanas seguintes
escritas da mesma maneira: só com a data, o modelo trocava os dias.

### Horários na agenda

Um horário escolar ou de trabalho — fotografia, PDF, CSV ou escrito — vira uma
proposta `create_events`: uma linha por aula ou turno, e uma aula em vários dias
é **um só evento semanal**. Nada entra sem uma revisão onde cada aula pode sair,
as sobreposições com o que já está na agenda aparecem à vista, e o que a IA não
conseguiu ler é dito em vez de inventado. **Só acrescenta**: o que já estava na
agenda nunca é alterado. A lógica está em `src/domain/timetable.ts`.

Depois de entrar, a folha fica a dizer o que ficou marcado, com um botão que
abre a agenda na semana da primeira aula (`/agenda?dia=…&vista=semana`) — um
horário que desaparecesse no instante em que se confirma deixava quem o mandou
sem saber onde ele foi parar.

### Música

Cada treino pode ter uma playlist, e as corridas e caminhadas têm uma própria.
Na sessão, um botão abre-a na app de música, e a música continua a tocar quando
se volta à PACE. A IA faz playlists à medida (`create_playlist`); a lista fica
guardada, e cada música abre na app de quem ouve.

**Playlists privadas.** O leitor do Spotify só toca playlists públicas, e às
outras responde "Page not found" dentro da moldura, onde a PACE não consegue
ler. Por isso pergunta-se antes ao endereço público de oEmbed
(`src/platform/web/playlistCheck.ts`), do browser e só quando se junta ou se
toca numa playlist: se for recusada, o ecrã explica porquê e o botão passa a
abrir a app do Spotify. A mesma pergunta traz o nome da playlist.

**Os nomes.** Um link não diz como se chama a playlist. O Spotify e o YouTube
dizem-no nesse endereço de oEmbed, e a Apple Music e o SoundCloud escrevem-no no
próprio link. As que ficam sem nome mostram-se pela app e por um número
("Playlist do Spotify 2"), e volta a perguntar-se por elas quando se abre a lista.
O nome muda-se em "Editar", e é lá que se apagam.

**Porque não uma ligação à conta do Spotify.** Desde 2026, uma app nova no
Spotify só se pode ligar à conta de 5 pessoas, e o acesso alargado é só para
empresas registadas com 250 000 utilizadores por mês. Um botão "ligar ao
Spotify" funcionaria para 5 pessoas e falharia para todos os clientes. Um link
funciona para toda a gente. O modelo nunca escreve links (o servidor deita-os
fora), e os links colados só são aceites de apps de música conhecidas.

---

## Os ícones

Quase todos são **desenhos em vetor**, em `src/ui/art.tsx`, feitos de peças: as
pernas andam, a tampa do caixote abre, o ponteiro do relógio roda. O movimento
está todo em `src/styles/art.css`. Os grandes repetem o gesto; os pequenos
fazem-no duas vezes ao aparecer; na barra de baixo só mexe o separador onde se
está; e quem pediu menos movimento ao sistema não vê nenhum.

**A chama tem uma cor por marco** — laranja, vermelha, rosa, roxa, azul, verde e
dourada — ou a cor que se escolher no Perfil (`preferences.flame`).

Os do IMC, a frequência cardíaca, o relaxamento e a saúde continuam a ser imagens
em `public/icons/`, geradas por `tools/build-brand-icons.cjs`. As imagens antigas
dos outros ficam lá para as versões já instaladas que ainda as pedem.

**Cada treino tem a figura do seu desporto.** O desporto lê-se do título —
"Basquetebol — Técnica + Físico" é basquetebol para quem o lê — em
`src/domain/sport.ts`, puro e testado, com o tipo do treino como rede por
baixo. A figura vem de `src/ui/sportGlyph.tsx`: a arte da casa onde ela existe
(o haltere, a corrida, a bicicleta, a caminhada, as bolas) e um emoji do sistema
onde não existe — 🕺, 🏊, 🥊. O emoji é desenhado pelo telemóvel, por
isso é o do iPhone no iPhone, e não pesa um byte de transferência.

---

## Marca, cor e som

### O logo

O mark é desenhado em SVG por traços (`src/ui/Logo.tsx`), não importado como
imagem. Herda `currentColor`, mantém-se nítido em qualquer tamanho e sabe
desenhar-se a si próprio — o arranque e o ecrã de boas-vindas constroem-no traço
a traço com `stroke-dashoffset`, coisa que um PNG nunca faria.

A seta é traçada mais fina (14) do que a letra (21), como no original.

O ícone da aplicação vive em `public/`: `icon.svg` para tudo, e
`apple-touch-icon.png` a 180 px porque o ecrã principal do iPhone não aceita SVG.
Se quiseres o teu ficheiro original em vez da reconstrução vetorial, substitui
esses dois ficheiros — mais nada precisa de mudar.

### Os ícones ilustrados

São duas folhas originais — uma sobre preto, outra sobre branco — e cada ícone
sai delas como **um ficheiro próprio** em `public/icons/`, com transparência
verdadeira. Nada de folha recortada em runtime, nada de fundo por baixo.

`tools/build-brand-icons.cjs` faz o trabalho:

- **Tira o fundo** por preenchimento a partir das margens, só onde a cor é a do
  fundo. O disco escuro do "perfil" e os corpos brancos dos ícones da segunda
  folha sobrevivem porque não estão ligados à margem.
- **Mede cada ícone ao pixel** e junta os pedaços soltos (as riscas da corrida,
  as estrelas do sono, as faíscas das chamas) ao desenho a que pertencem.
- **Limpa o ringing do JPEG e as sombras suaves** com uma rampa de opacidade
  nos pixéis encostados ao fundo — é isso que evita o halo em tema claro.
- **Normaliza**: todos ficam centrados numa tela de 192 px com a mesma área de
  segurança, por isso aparecem do mesmo tamanho visual venham de onde vierem.
- **Acerta cores onde é preciso**: a bicicleta tinha pneus pretos que
  desapareciam no escuro; os escuros são levantados para cinzento e o quadro
  azul fica como está.

- **Recupera a cor das arestas.** Um pixel meio transparente da folha original
  não tem a cor do desenho: tem a cor do desenho *misturada com o fundo*. Guardar
  essa mistura deixava um rebordo escuro nos ícones da folha preta e um rebordo
  claro nos da folha branca — invisíveis sobre o fundo de origem, óbvios sobre o
  oposto. A conta da composição, ao contrário, devolve a cor verdadeira.
- **Tira o halo, quando dá.** Alguns desenhos trazem um brilho à volta — a lua
  tem dezoito pixéis de azul quase preto — que o preenchimento não apanha e que
  ficava opaco. `stripHalo` remove o que não é claramente desenho e consegue
  chegar ao exterior; o que está fechado por arte fica (é assim que o disco preto
  do "perfil" e o corpo branco do calendário sobrevivem).
- **Desfaz a limpeza se ela estragar.** A regra do halo funciona mal em desenhos
  com partes tão escuras como o fundo: parte-os em bocados. Por isso mede-se o
  antes e o depois e, se o ícone se partiu, a limpeza é revertida — o
  `build` diz quais. Uma lista afinada à mão envelheceria em silêncio; esta
  guarda não.

Verificar o resultado:

```bash
npm run icons:check
```

Procura três coisas que só se veem tarde demais: arte encostada à margem
(recorte a cortar o desenho), migalhas soltas (limpeza a levar arte com ela) e
franja (pixéis quase transparentes que aparecem como sujidade no tema oposto).

Correr outra vez, se as folhas mudarem:

```bash
npm install --no-save jpeg-js pngjs && npm run icons:build
```

### Cor

Os fundos e o texto são neutros, a preto ou a branco, e **cada área tem a sua
cor**: Hoje laranja, Agenda azul, Treino coral, Atividade verde-água, Alimentação
verde, Sono violeta, Conquistas ouro, IA púrpura e Perfil ciano. É a cor do ícone
da área, e é ela o acento do ecrã inteiro — a luz do topo, o botão principal, os
anéis, as barras e o separador ativo. Antes era tudo a preto e branco, e o treino,
a comida e o sono pareciam o mesmo ecrã com outro título.

`app/area.ts` diz em que área se está, a moldura escreve-a em `data-area` na raiz,
e `styles/areas.css` troca o acento. Uma peça que não é da cor do ecrã leva
`data-tone`: a água é azul em todo o lado. No tema claro as cores são fundas e
levam texto branco; no escuro são claras e levam texto preto, sempre com contraste
de 4,5:1 ou mais.

Tudo isto vive em tokens (`tokens.css` define a base, `polish.css` afina-a,
`areas.css` dá-lhe cor); nenhum componente escreve uma cor.

### O dia em blocos

O Hoje abre com a sequência e, logo a seguir, cinco blocos (`DayTiles.tsx`):
treino, refeições, água, movimento e sono, com os números de hoje. Tocar no bloco
abre a área; o botão regista logo ali. O que não foi registado diz-se por
palavras, nunca com um zero, e a barra — ou a água a subir — só aparece quando há
uma meta. No primeiro dia não há nada para mostrar, e ficam só os atalhos.

### Cor com significado

Uma segunda camada acima do acento: cada categoria tem a sua cor, e a mesma cor
significa sempre a mesma coisa. Trabalho é azul, escola violeta, consulta rosa,
reunião âmbar, compromisso ciano, pessoal menta; os tipos de treino têm o seu
próprio mapa. Vive em `styles/hues.css`, num único sítio que decide o que cada
cor quer dizer.

A paleta é dessaturada no tema claro (cor sobre branco fica berrante depressa) e
avivada no escuro (cor sobre quase-preto fica lamacenta). Sem isto, uma lista de
seis coisas diferentes parecia uma lista de seis coisas iguais.

### Som

`services/feedback.ts` sintetiza cada aviso com WebAudio — sem ficheiros, sem
rede, nada que possa falhar dentro de uma WebView.

Os sons são modelados como uma **barra percutida** (uma marimba, um bloco de
madeira) e não como um gerador de tons. Um seno puro é exatamente aquilo a que
chamamos "bip"; um instrumento são três coisas ao mesmo tempo:

1. um transiente de maço — poucos milissegundos de ruído filtrado,
2. uma fundamental que decai exponencialmente enquanto desce ligeiramente de
   altura, como um corpo físico a perder energia,
3. um parcial inarmónico bem acima (rácio 2,76 — o modo clássico de barra), a
   decair mais depressa, que é o que o ouvido lê como "madeira".

Um passa-baixo fecha ao longo da cauda, para que o som escureça enquanto se
apaga. É esse detalhe que separa barato de caro.

**Há exatamente dois sons**, e ambos só disparam quando algo *termina*: uma
quinta ascendente quando um item fica concluído, e uma tríade maior quando um
treino ou um dia perfeito fecha. Tudo o resto — navegar, incrementar um hábito
contado, desfazer — é só vibração.

Um som que toca a cada toque deixa de ser informação e passa a ser ruído, que é
a forma mais rápida de a aplicação acabar silenciada para sempre. Som e vibração
desligam-se em **Perfil → Som e vibração**.

---

## O backend: Claude através de um Cloudflare Worker

O GitHub Pages serve só o frontend. Quando o assistente responde com o Claude,
o pedido vai a um **Cloudflare Worker** publicado à parte, em `worker/`:

```
PWA (GitHub Pages) → Worker /api/coach → Anthropic Messages API → Worker → PWA
```

O Worker é a única peça que conhece a `ANTHROPIC_API_KEY`. Ela nunca está no
bundle, nunca é uma variável `VITE_*`, nunca entra num commit. O browser só
conhece `VITE_PACE_API_URL` — o endereço público do Worker.

**Sem `VITE_PACE_API_URL`** a aplicação funciona, mas sem IA e sem contas. Uma
falha rápida de rede ou do servidor é tentada outra vez, uma só. O limite de
espera é de 150 s: um plano de dez semanas leva perto de um minuto.

### O que o modelo pode e não pode fazer

O Claude responde **apenas** através de uma ferramenta obrigatória,
`submit_coach_turn`, e o resultado é validado com Zod no Worker antes de sair.
O schema da ferramenta orienta o modelo; quem garante o formato é a validação,
não o schema.
Uma resposta quase certa **aproveita-se** (`worker/src/repair.ts`): um bloco com um
defeito sai sozinho, um texto comprido demais encurta-se, e o resto chega ao
ecrã. Um valor nutricional impossível é retirado, nunca corrigido. Se uma
proposta se perder, o pedido repete-se uma vez, e se se perder outra vez a
resposta diz que ela falta.

As ações são **propostas**. A lista das que o modelo pode fazer sai do próprio
schema (`ACTION_KINDS`) — escrita à mão em dois sítios, faltavam-lhe duas, e a IA
dizia "aqui está a playlist" sem playlist nenhuma. Nada se escreve na aplicação
sem confirmação explícita.

Respostas demoradas mantêm a ligação viva (`worker/src/slow.ts`): passados oito
segundos o Worker vai enviando espaços em branco, que um JSON ignora.

Os blocos de fontes são filtrados contra o catálogo real
(`src/domain/coach/references.ts`): um identificador inventado é removido antes
de chegar ao ecrã. Um teste do Worker falha se as duas listas se afastarem.

### Privacidade

O pedido leva apenas o contexto que o utilizador autorizou, categoria a
categoria, no ecrã "O que posso ler" — é o mesmo `buildContext()` de sempre.
O Worker resume esse contexto antes de o enviar ao modelo (planos, sessões
recentes, atividades, hábitos, contagens de alimentação) em vez de despejar o
snapshot. Vão também as últimas 8 mensagens da conversa, cortadas. Nada mais.

O Worker não regista mensagens, perfil, contexto nem a chave: os erros que
devolve são códigos curtos (`invalid_request`, `rate_limited`, `upstream_error`)
sem detalhes internos.

### Configurar, do zero

```bash
# 1. Dependências do frontend e do Worker
npm install
npm run worker:install

# 2. Criar o Worker na Cloudflare (uma vez; abre o browser para autenticar)
npm run worker:login

# 3. A chave da Anthropic, como secret do Worker — nunca num ficheiro
npm run worker:secret        # pede a chave e guarda-a na Cloudflare

# 4. O lembrete da sequência (uma vez): chaves VAPID e o KV das subscrições
npm run worker:push-setup

# 5. O email (opcional, uma vez): recuperar contas e receber mensagens
npm run worker:email-setup

# 6. Publicar
npm run worker:deploy        # imprime o URL: https://pace-coach.<conta>.workers.dev
```

**Lembrete da sequência.** `worker:push-setup` gera o par de chaves VAPID: a
pública fica no `wrangler.toml` (o browser recebe-a de qualquer maneira); a
privada vai direta para os secrets do Worker, pelo stdin do wrangler — nunca é
escrita num ficheiro nem aparece no ecrã. Cria também o KV onde ficam as
subscrições e liga-o ao Worker. Corre-o outra vez sem medo: salta o que já
estiver feito, e nunca troca as chaves, porque isso invalidava todas as
subscrições. Sem este passo o resto do Worker funciona na mesma; o lembrete
diz, no perfil, que o servidor ainda não está configurado.

**Modelo.** `ANTHROPIC_MODEL` está em `worker/wrangler.toml` e arranca em
`claude-sonnet-5`. Podes trocá-lo por outro (por exemplo `claude-opus-5`, mais
capaz e mais caro) sem tocar em código. Os modelos 5.5 e 5.6 já não servem assim:
recusam a ferramenta obrigatória e o `thinking` desligado que `worker/src/anthropic.ts`
usa, e pedem mudanças lá.

`ANTHROPIC_MODEL_SIMPLE` é a IA mais simples, `claude-haiku-5-5`, que só responde na
Max depois de gastas as perguntas do mês. Para comparar as duas com uma pergunta
verdadeira, com a chave em `worker/.dev.vars`:

```bash
npm run worker:comparar -- prato.jpg
npm run worker:comparar -- "Faz-me um treino de pernas de 30 minutos"
```

Mostra as duas respostas, o tempo e o custo de cada uma. Gasta a tua chave.

**Chaves ligadas a uma identidade.** Se a chave da Anthropic estiver ligada à
tua conta e não a um espaço de trabalho, a API responde `400` a dizer que falta
o `anthropic-workspace-id`. Duas saídas: criar a chave já dentro de um workspace
(no ecrã *Create Key* há um campo para isso), ou dar o identificador ao Worker:

```bash
cd worker && echo "wrkspc_o-teu-id" | npx wrangler secret put ANTHROPIC_WORKSPACE_ID
```

Encontra-lo em *console.anthropic.com* → *Settings* → *Workspaces* → clica no
workspace: fica no endereço, a seguir a `/workspaces/`.

**Diagnóstico.** Os erros trazem sempre o código HTTP de quem recusou
(`upstreamStatus`) — um número, nunca conteúdo. Para ver também a mensagem da
Anthropic durante uma investigação, publica com `--var DEBUG_UPSTREAM:1` e
volta a publicar sem essa opção quando acabares. Fica desligado por omissão
porque uma mensagem de erro pode devolver pedaços do pedido.

**Origens.** `ALLOWED_ORIGINS`, no mesmo ficheiro, é a lista separada por
vírgulas das origens autorizadas — o teu domínio do GitHub Pages e o
`http://localhost:5173` do desenvolvimento. Nunca `*`: um backend que aceita
qualquer origem é um backend que qualquer página usa à custa da tua chave.

**Frontend.** No GitHub, em *Settings → Secrets and variables → Actions →
Variables*, cria `VITE_PACE_API_URL` com o URL do Worker. É uma **variável**,
não um secret: entra no bundle de propósito.

### Correr localmente

Dois terminais:

```bash
npm run worker:dev     # Worker em http://localhost:8787
npm run dev            # frontend em http://localhost:5173
```

Para o Worker local ter chave, copia `worker/.dev.vars.example` para
`worker/.dev.vars` (ignorado pelo Git) e preenche a tua. Para o frontend falar
com ele, cria um `.env.local` na raiz:

```
VITE_PACE_API_URL=http://localhost:8787
```

### Confirmar que nenhuma chave chega ao browser

```bash
npm run build
grep -ri "sk-ant" dist/ ; echo "saída vazia = nada de chaves"
grep -ri "anthropic" dist/assets/*.js | head
```

O segundo comando não devia encontrar nada além, quando muito, de texto da
interface: o frontend não importa o SDK da Anthropic nem conhece o endereço da
API — conhece o do teu Worker. Nas DevTools, o separador *Network* mostra um só
pedido, para `…workers.dev/api/coach`, sem cabeçalho de autenticação.

### Verificações

`src/app/screens.test.tsx` monta a aplicação inteira e abre todos os ecrãs com
dados: um ecrã que rebente falha ali.

```bash
npm run typecheck && npm test && npm run build   # frontend
npm run worker:typecheck && npm run worker:test  # Worker
```

### Limites de uso

Por minuto, 20 pedidos por IP, na memória de cada isolate: trava um script. Os
outros estão em `worker/src/uso.ts`, em contadores partilhados no KV:

| Quem | Perguntas à IA |
| --- | --- |
| Premium | 100 por mês, por assinatura (`PREMIUM_PER_MONTH`) |
| Max | 150 por mês com a IA mais forte (`MAX_PER_MONTH`), e depois 30 por dia com a mais simples (`MAX_SIMPLE_PER_DAY`) |
| Max, resumo da semana | 2 por semana (`SUMMARIES_PER_WEEK`), que não gastam perguntas |
| Experiência | 20 ao todo, por telemóvel (`TRIAL_QUESTIONS`), e 150 por dia por rede |
| Sem pagamentos configurados | 60 por dia por conta, ou 150 por rede sem conta |

Uma pergunta que a IA não chegou a responder não se gasta. O KV não soma de forma
atómica, portanto são tetos aproximados, e não uma fatura. O IP nunca é guardado,
só um resumo dele com a data.

---

## A conta

Uma conta é um **código** (`PACE-XXXXX-XXXXX-XXXXX-XXXXX`), sem palavra-passe, e
sem email para quem não o quiser. O telemóvel gera-o, e dele saem três coisas: o
nome da conta, a senha que a abre, e a chave que cifra os dados (HKDF e AES-GCM).
O servidor guarda um bloco que não sabe ler.

**Sem o código e sem um email ligado, ninguém recupera a conta.** O ecrã diz isso
antes de a criar, e só avança depois de "Já guardei o código".

- Guarda-se sozinha pouco depois de cada mudança, e ao voltar à aplicação.
- Se dois telemóveis mudaram, juntam-se os registos de ambos (`data/merge.ts`).
  De um registo que exista nos dois fica a versão mais recente. O preço: algo
  apagado num volta, se o outro também tiver mudado entretanto.
- Não viajam a licença, os avisos nem o código, que são de cada telemóvel. O
  código também não vai no ficheiro de cópia de segurança.
- O Worker (`worker/src/conta.ts`) usa o KV do lembrete. Cada gravação tem uma
  marca única, e uma gravação atrasada é recusada em vez de escrever por cima.

Quem não tem conta vê um lembrete no Hoje quando já tem registos que custe perder
e não faz uma cópia há 30 dias.

### Recuperar pelo email

É opcional, e oferece-se logo depois de criar a conta. Liga-se um email com um
código de meia hora que lá chega, e quem perder o da conta pede outro em "Já tenho
uma conta", "Perdi o código".

O preço diz-se no ecrã: só assim é que o código da conta sai do telemóvel. O Worker
(`worker/src/recuperar.ts`) guarda-o cifrado, com uma chave que sai do segredo
`RECOVERY_SECRET` e do próprio email. Do email fica um resumo e o princípio dele
(`r•••@exemplo.pt`). Um pedido para um email que não conhece tem a mesma resposta
dos outros, para não se poder perguntar quem tem conta.

**Não se muda o `RECOVERY_SECRET`**: mudá-lo deixa sem recuperação quem já a ligou.
Sem o email configurado, `/health` diz `recovery: false` e a aplicação não a oferece.

---

## Ajuda, problemas e páginas legais

**Um ecrã que rebenta** mostra "Algo correu mal" em vez de uma página em branco
(`src/app/ErrorBoundary.tsx`). A barra de baixo continua a funcionar. "Enviar o
problema" só envia depois de se tocar, e mostra antes tudo o que vai.

**As mensagens** (Perfil, Ajuda, Escrever à PACE), os problemas e as denúncias ficam 90
dias no KV, e chegam também por email se estiver configurado. Leem-se e apagam-se com:

```bash
npm run worker:mensagens
```

**A privacidade, os termos e como apagar a conta** estão em `src/legal/`, um
ficheiro por língua. Veem-se dentro da aplicação, mesmo sem perfil, e saem em cada
build como páginas soltas, que é o que as lojas pedem:

- `legal/pt/privacidade.html`, `legal/en/privacy.html`, `legal/es/privacidad.html`,
  `legal/fr/confidentialite.html`
- `legal/pt/termos.html`, `legal/en/terms.html`, `legal/es/terminos.html`,
  `legal/fr/conditions.html`
- `legal/pt/apagar-conta.html`, `legal/en/delete-account.html`,
  `legal/es/borrar-cuenta.html`, `legal/fr/supprimer-compte.html`

O nome e o email de quem responde pela PACE escrevem-se em `src/legal/owner.ts`.
Falta o nome: enquanto não houver, falta também a frase que o diz. São uma primeira
versão, por rever por quem perceba de leis. **Quando a PACE passar a guardar ou a
enviar mais alguma coisa, estes textos mudam no mesmo dia.**

---

## A equipa

Duas a seis pessoas com uma chama em comum e uma meta que se faz com os km de
todas. É grátis para toda a gente: um convite que pedisse cartão a quem o recebe
não era um convite. O ecrã é `/equipa`, e `/equipa/<código>` é um convite.

**O que sai do telemóvel** (`src/domain/team.ts`, `teamDays`): a alcunha, os dias
em que se fez alguma coisa e os metros de cada um. O peso, a comida e os percursos
não saem. **O que os outros veem** é menos ainda (`view`, em `worker/src/equipa.ts`):
a alcunha, os km ao todo e se já se fez alguma coisa hoje.

**A chama** sobe nos dias em que todas as pessoas que contam fizeram alguma coisa,
e foram pelo menos duas. No dia em que se entra ajuda-se e não se trava. Ao fim de
três dias sem nada fica-se em pausa, e a chama segue com as outras. Tem a mesma
folga da chama de cada um: uma por cada sete dias, até duas.

**A meta** é o total dos km de caminhada, corrida e bicicleta de toda a gente, medido
com um país: quantos já se fizeram, e quanto falta para o percorrer de ponta a ponta.
Do Worker só vem o total. O país é o de cada pessoa (`preferences.country`, ou um
palpite pelo fuso horário), e por isso quem vive noutro vê o seu. Quando se chega ao
fim, recomeça e conta-se mais uma vez. O comprimento é a linha reta entre os dois
pontos mais afastados, sem as ilhas que ficam longe, e o ecrã diz que é em linha reta.
Os comprimentos e os contornos estão em `src/domain/countries/`, gerados por
`tools/build-countries.mjs` (Natural Earth, domínio público); os nomes dá-os o browser.

**Um toque** vai a quem ainda não fez nada hoje, um por dia de cada pessoa. O push
chega vazio, como o do lembrete: é o service worker que pergunta ao Worker quem o
deu. Sem os avisos ligados, o toque vê-se ao abrir a PACE.

**Com conta em dois telemóveis**, os dias só se entregam depois de os dois se
juntarem (`src/services/team.ts`): entregar antes apagava da equipa o treino feito
no outro. Da cópia de segurança a senha da equipa fica de fora.

**As publicações** (`worker/src/publicacoes.ts`) só as vê quem está na equipa, e
apagam-se sozinhas ao fim de 30 dias, ou quando se sai. São até 10 por dia e 4
ficheiros em cada uma. Qualquer pessoa as pode denunciar: deixa de as ver, e a denúncia
aparece em `npm run worker:mensagens`, que pergunta se é para apagar a publicação.

As equipas vivem no KV `PUSH`, com as contas e as subscrições. Cada pessoa tem a
sua chave e só ela a escreve; de resto só se escreve quando alguma coisa muda.

## Pagamentos e assinatura

Há três versões:

- **Normal**, grátis: a PACE inteira menos a IA. Não se fecha nunca, e a conta e a
  cópia de segurança fazem parte dela.
- **Premium**, **5,99 € por mês** com IVA incluído: a IA, que é o que custa
  dinheiro a cada utilização. São 100 perguntas por mês.
- **Max**, **11,99 € por mês** com IVA incluído: 150 perguntas por mês com a IA mais
  forte, depois 30 por dia com uma mais simples, e o resumo da semana. Não se chama
  "sem limites" porque não é: uma só pessoa a perguntar sem parar custava mais do
  que paga.

Quem instala tem a premium durante uma semana, sem cartão nenhum e com 20
perguntas. No fim fica com a normal.

Quem vende é o **Stripe**, no modo *Managed Payments*: trata do IVA de cada país
e das facturas, e é na página dele que o cartão é escrito. Nem a aplicação nem o
Worker vêem um número de cartão.

### Quem tem a premium

O Worker emite um **cartão de licença** — um JWT curto, assinado com um segredo
que só ele conhece (`worker/src/token.ts`). A aplicação guarda-o e mostra-o a cada
pergunta à IA.

- **Na aplicação** (`hasPremium`) decide-se só o que se mostra: a conversa, ou um
  convite no lugar dela. Quem perceber do assunto contorna isto mexendo no que está
  guardado no telemóvel.
- **No Worker** decide-se a sério. A IA exige um cartão válido, e um cartão não se
  fabrica sem o segredo. A procura de alimentos, os avisos e a conta não pedem
  cartão nenhum.

A semana de experiência é contada **no servidor**, por aparelho, e não no
telemóvel — uma data guardada no telemóvel muda-se num instante.

O cartão vale alguns dias de cada vez, e renova-se sozinho. Uma assinatura
cancelada vale até ao fim do que já foi pago, e nenhum cartão dura mais do que isso.

### Saber quem pagou

Não há webhooks. O Worker lembra-se do pagamento que abriu, e quando a pessoa
volta à aplicação pergunta ao Stripe em que ficou. Depois pergunta pela
assinatura de doze em doze horas, no máximo, e só quando a aplicação é aberta.
Se o Stripe não responder, fica o que já se sabia: ninguém perde a premium por isso.

Um telemóvel nunca tem dois pagamentos abertos, e quem já paga não consegue pagar
outra vez. Quem paga a premium e quer a Max muda a assinatura que já tem, numa página
do Stripe que diz quanto paga nesse momento.

A versão de cada um vem do **preço** que está na assinatura. Se mudares o preço da
Max, deixa o antigo no fim da lista de `STRIPE_PRICE_ID_MAX` (o
`worker:pagamentos-setup` faz isso): quem o paga continua com a Max.

### Noutro telemóvel

A assinatura fica ligada à **conta PACE**. Quem entra com o código da conta noutro
telemóvel leva-a consigo. O servidor passa a saber que conta tem que assinatura,
e nada mais: os dados continuam cifrados.

Quem assinar sem conta tem a assinatura só naquele telemóvel, e o ecrã diz isso e
oferece criar uma. Apagar a conta não cancela a assinatura; isso faz-se em
Perfil » Assinatura.

### Códigos

Nenhum código está escrito na aplicação. Quem abrir o JavaScript não encontra
nenhum:

- **Descontos** criam-se no painel do Stripe e escrevem-se na página do Stripe.
- **Códigos de acesso** — os que dão uma versão para sempre, sem pagar — vivem em
  secrets do Worker: `ACCESS_CODE` dá a premium e `ACCESS_CODE_MAX` dá a Max. São
  comparados em tempo constante, para não se poderem adivinhar letra a letra.

Os códigos de acesso só funcionam com os pagamentos ligados. Quem souber um usa-o:
não os partilhes em público. Para os trocar, `npm run worker:codigo` e
`npm run worker:codigo-max`; quem já usou o antigo fica com o que tem.

**Um desconto para partilhar**, por exemplo 20%: no painel, em *Products →
Coupons*, cria um cupão de 20% e diz quantos meses dura; depois liga *Use
customer-facing promotion codes* e escolhe o código que as pessoas escrevem. Dá para
limitar quantas vezes se usa e até quando. Um desconto para sempre numa conta que
usa tudo pode custar mais do que rende.

### Configurar

No painel do Stripe:

1. Ativa o **Managed Payments**. O Stripe avalia o negócio antes de o aceitar.
2. Cria **dois produtos**, PACE Premium e PACE Max, com a categoria fiscal *Software
   as a service (SaaS) - personal use* (`txcd_10103000`). Em cada um, um preço
   **mensal**, de **5,99 €** e de **11,99 €**, com o imposto **incluído**
   (*inclusive*). Sem isto, o Stripe soma o IVA por cima.
3. Nas definições do **portal do cliente**, deixa cancelar, e deixa mudar de plano
   entre os dois produtos, com a diferença cobrada logo.
4. Cria uma **chave restrita** com escrita em *Checkout Sessions* e em *Customer
   portal*, e leitura em *Subscriptions*.

Depois:

```bash
npm run worker:pagamentos-setup   # pede a chave, os códigos e os preços, e cria o KV
npm run worker:deploy
```

Os preços que a aplicação mostra estão em `src/services/subscription.ts` (`PRICE` e
`MAX_PRICE`). Quem cobra é o Stripe: mudar um obriga a mudar o outro. Sem o preço da
Max, a aplicação só vende a premium e não fala dela.

Enquanto o preço não estiver no `wrangler.toml`, a aplicação não cobra nada a
ninguém: o Worker responde `unmanaged` e toda a gente tem a IA. É o estado em que o
repositório vive.

### Experimentar

Com o modo de teste do Stripe, e só neste computador. Corre primeiro o
`worker:pagamentos-setup` e carrega em Enter no que pedir: cria o armazenamento e
não liga nada. Depois acrescenta a `worker/.dev.vars` as linhas do Stripe que estão
no `.dev.vars.example`, com a chave e o preço **de teste**, e, com o `.env.local`
de *Correr localmente*, corre em dois terminais:

```bash
npm run worker:dev
npm run build && npm run preview
```

Em `http://localhost:4173`, paga com o cartão `4242 4242 4242 4242`, uma data
futura e três números quaisquer.

---

## Correção e polimento

### Tema: claro ou escuro, escolhido uma vez

A opção "sistema" saiu. A PACE tem duas caras desenhadas à mão e a escolha é
feita no **sexto passo do onboarding**, com dois cartões que mostram o que vão
fazer e aplicam o tema ao vivo. Depois disso vive no perfil, e mais nada a
pergunta. Trocar de tema faz um fundido de 280 ms — só durante a troca, porque
animar cores permanentemente custa quadros em todo o lado.

### A sequência

Deixou de ser quatro números numa grelha. Agora é uma chama que **cresce e muda de
cor com os dias** (oito degraus, de 1 a 365), os últimos sete dias à vista, e uma
frase que diz sempre a coisa mais útil que há para dizer: quanto falta para o
recorde, para o próximo marco, ou o que basta fazer hoje. Um dia coberto por uma
folga aparece a meia-luz, e um dia sem nada marcado com um traço.

O aviso é discreto e tem um limite: *"Um registo hoje, qualquer um, e chegas aos 13 dias."* Não
há contagens decrescentes nem vermelho.

### O dia perfeito

Continua a ser **calculado**, nunca declarado: não há botão nenhum que o ligue.
`createDayEvaluator` conta os essenciais do dia — hábitos, tarefas e treinos
marcados como essenciais — e o dia só fecha quando todos estão feitos. Itens
normais da agenda não impedem nada.

Quando fecha, aparece um cartão com o troféu, a lista do que foi cumprido item a
item, a sequência e o recorde. Toca uma vez: `settings.celebration` guarda o dia
já celebrado, porque uma celebração que se repete a cada abertura deixa de ser
uma celebração.

### Som

Seis sinais, todos por acabar alguma coisa: hábito ou tarefa, treino fechado,
objetivo cumprido, sequência a subir, dia perfeito, e o fim do onboarding. São
sintetizados em WebAudio como barras percutidas — não há ficheiros para
carregar. O áudio é preparado no primeiro toque do utilizador (`unlock()`),
porque os browsers recusam iniciar som fora de um gesto e o primeiro som da
aplicação é justamente um que aparece sozinho. Se o browser recusar, não há erro
— só silêncio.

### Avatar

Iniciais, um dos oito avatares desenhados em SVG na própria aplicação, ou uma
fotografia — da câmara ou da galeria. A fotografia é cortada ao centro e
reduzida a 320 px antes de ser guardada: uma foto de telemóvel são vários
megabytes e o snapshot não é sítio para isso. Aparece no perfil e no canto do
ecrã inicial.

### Campos de hora

Escreves dois dígitos e os dois pontos aparecem sozinhos; a partir daí só entram
mais dois. "930" é lido como 09:30, porque é o que as pessoas escrevem quando
têm pressa. Está em todos os sítios onde se escreve uma hora: eventos, hábitos,
refeições, plano alimentar e a janela de silêncio das notificações.

---

## A camada de portas nativas

É a peça que deixa o mesmo código ser site, app de iPhone e app de Android.
`src/platform/types.ts` declara uma interface por capacidade:

| Porta | No site | Nas apps |
| --- | --- | --- |
| `StoragePort` | `localStorage` | ficheiros da app, dois por chave |
| `DevicePort` | visibilidade, vibração, ecrã aceso | também o botão de voltar, a barra de cima e a abertura |
| `NotificationsPort` | só com a página aberta | agendadas no telemóvel |
| `PushPort` | push enviado pelo Worker | lembrete da sequência agendado no telemóvel |
| `GeolocationPort` | `navigator.geolocation` | GPS do sistema |
| `VoicePort` | voz do browser | voz do telemóvel |
| `SharePort` | menu do browser, ou transferência | menu do sistema; no Android, imagens na galeria |
| `PhotoPort` | IndexedDB | ficheiros da app |
| `LicencePort` | estado, compra e códigos | só o estado |
| `BackgroundPort` | indisponível | por fazer |
| `HealthPort` | indisponível | por fazer: HealthKit e Health Connect |
| `SensorPort` | indisponível | por fazer |
| `NetworkPort` | `navigator.onLine` | igual |

Cada porta responde `isAvailable()`, por isso uma feature **pergunta antes de
agir** e degrada em vez de rebentar. Um ecrã faz
`usePlatform().notifications`, nunca `import { LocalNotifications } from …`.

Adicionar uma capacidade nativa é escrever uma implementação em
`platform/capacitor/` e registá-la no resolver. Nenhum ecrã muda.

---

## Persistência

O `Store` carrega **um** snapshot no arranque, serve uma cópia síncrona em
memória e escreve de volta com *debounce*. Expõe um contador de versão que os
ecrãs subscrevem via `useSyncExternalStore` — sem biblioteca de estado.

O snapshot é forçado para disco quando a aplicação vai para segundo plano
(`DevicePort.onAppStateChange`). Num telemóvel isto não é opcional: o SO pode
suspender a app sem aviso e a escrita adiada perder-se-ia.

Mudanças de forma dos dados passam por `APP.schemaVersion` e pelo mapa
`MIGRATIONS` em `snapshot.ts`. Um snapshot de uma versão mais recente do que a
instalada é descartado em vez de adivinhado.

A migração para a v6 (alimentação) converte `quantityG` em `quantity` + `unit` e
acrescenta plano, objetivos e registos de água. Os zeros nutricionais antigos são
**mantidos**: um 0 que nunca foi escrito não se distingue de um que foi, e manter
é o que a versão anterior já mostrava. Só os alimentos novos nascem com valores
honestamente vazios.

Nas apps os dados não ficam no `localStorage`: o iPhone apaga-o quando lhe falta
espaço. Ficam em ficheiros, e um ficheiro que existe e não se deixa ler dá um erro
no arranque, em vez de uma aplicação vazia que escreveria por cima de tudo.

---

## IMC

Calculado em `domain/metrics.ts` a partir de peso (kg) e altura (cm), com as
faixas da OMS para adultos. É apresentado **sempre** como métrica estimada, com
aviso explícito de que não é um diagnóstico médico e não considera composição
corporal.

---

## Publicar no GitHub Pages

O `.github/workflows/deploy.yml` compila e publica a cada push para `main`.
Corre `tsc`, `vite build` e os testes: um commit partido nunca chega ao
telemóvel.

**Passo manual, uma vez:** no repositório, *Settings → Pages → Build and
deployment → Source: **GitHub Actions***.

O Pages em contas gratuitas só serve repositórios **públicos**. O código fica
visível; os dados não — cada pessoa guarda os seus no próprio telemóvel, e não
há servidor nem base de dados.

### Instalar no telemóvel

Com o site publicado, no Safari do iPhone: **Partilhar → Adicionar ao Ecrã
Principal**. Fica com o ícone, sem barra de browser, e o `public/sw.js` mantém
a aplicação em cache — abre offline, sem depender de nenhum computador ligado.

Cada telemóvel tem os seus próprios dados. Não há contas nem sincronização
nesta fase.

### Trocar o ícone

`public/apple-touch-icon.png` (180×180) é o ícone do ecrã principal do iPhone,
neste momento gerado a partir da reconstrução vetorial do mark. Para usares o
ficheiro original, recorta-o num quadrado à volta do P e substitui esse
ficheiro — mais nada precisa de mudar. O original está em `PACE logo.jpeg`.

---

## As apps de iPhone e de Android

O mesmo código do site, dentro de uma app nativa feita com o Capacitor. Os
projetos estão em `ios/` e `android/`; o que cada telemóvel sabe fazer está em
`src/platform/capacitor/`, uma implementação por porta. O site não descarrega
nada dessa pasta.

O que muda dentro das apps:

- **Dados e fotografias** ficam em ficheiros da app, e não no `localStorage`, que
  o iPhone pode apagar. Cada chave tem dois ficheiros e escreve-se no mais antigo:
  uma escrita interrompida perde só a última alteração.
- **Lembretes** agendados no telemóvel para os próximos sete dias, incluindo o da
  sequência. Não passam pelo servidor.
- **Toques da equipa** só se veem ao abrir a PACE. Para chegarem com ela fechada é
  preciso ligar o Worker aos avisos da Apple e da Google.
- **Compras e códigos** não aparecem: as lojas só deixam vender pelas compras
  delas. Ver `src/platform/capacitor/licence.ts`.
- **YouTube no iPhone** abre na app dele. O leitor recusa páginas sem um endereço
  da web.

### Fazer as apps

O GitHub faz as duas a cada envio para um ramo `claude/lojas-*`, ou à mão no
separador Actions (`.github/workflows/apps.yml`), e deixa lá o ficheiro de Android
pronto a instalar. Num computador é preciso Node 24, e depois:

```bash
npm install
npm run build
npx cap sync
npx cap open android   # Android Studio, JDK 21
npx cap open ios       # só num Mac, com o Xcode 27
```

`npx cap sync` copia o site feito para dentro das apps: sem ele, abrem com a
versão anterior.

- **Versão**: `package.json`, `APP.version` e `MARKETING_VERSION` no projeto do
  iPhone. Um teste confirma que são iguais. O número da build vem do GitHub.
- **Ícone e abertura**: saem de `resources/simbolo.svg`, com
  `node tools/build-app-icons.cjs` (precisa do Playwright).
- **`appId`** (`io.github.zezadas9.pace`): identifica a app nas lojas e, depois da
  primeira publicação, não se muda.
- **Servidor**: as apps falam com o Worker a partir de `https://localhost` e de
  `capacitor://localhost`, que têm de estar em `ALLOWED_ORIGINS`.

### As páginas das lojas

Tudo em `tools/lojas/`, nas quatro línguas:

- **Imagens**: `NODE_PATH=$(npm root -g) node tools/lojas/imagens.cjs <pasta>`.
  Faz a PACE, enche-a de dados inventados (`demo.ts`) e fotografa os ecrãs
  verdadeiros. Sai a pasta da Apple (1320 × 2868) e a da Google (1080 × 1920, o
  ícone e a imagem de destaque). Precisa do Playwright e da porta 4173 livre.
- **Títulos** de cada imagem em `titulos.cjs`.
- **Textos** em `textos.cjs`: `node tools/lojas/textos.cjs <pasta>` confirma os
  limites das lojas e escreve um ficheiro por língua.
- A IA não aparece nas imagens: uma resposta teria de ser inventada. O parágrafo
  dela só pode ir para as lojas com as compras da Apple e da Google ligadas.

---

## O que falta (fases seguintes)

- GPS com o ecrã bloqueado e Apple Health. Até lá, o percurso diz quando lhe falta
  um bocado.
- Compras pelas lojas, e os toques da equipa com a app fechada.
