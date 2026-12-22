# Nutre. Na medida certa!

PWA de diário alimentar com foco em **consciência de quantidade, densidade calórica e qualidade nutricional**, com um espaço de **perfil corporal** (peso, medidas, fotos e metas estimadas) para a Nutri ajudar também nos seus objetivos.
Funciona 100% no navegador: sem build, sem dependências, sem servidor de aplicação e sem cadastro. Os dados ficam apenas no seu dispositivo (localStorage + IndexedDB).

Visual em cartões de vidro claros, papel de parede em gradiente menta/água, tipografia com serifa itálica nos acentos, navegação por abas e gestos de folha (sheet) — mesma linguagem visual do app anterior, com paleta menta + azul-água.

---

## Como rodar

```bash
cd nutre
python3 -m http.server 8080
```

Abra `http://localhost:8080` em um navegador Chromium/Safari/Firefox recente.

- **Instalar como app (PWA):** no Chrome/Edge, ícone de instalar na barra de endereço; no Safari (macOS/iOS), *Compartilhar → Adicionar à Tela de Início*.
- **Offline:** depois de aberto uma vez com internet/servidor local, o service worker (`sw.js`) guarda o app shell e o app abre sem rede.
- Também funciona em qualquer hospedagem estática (HTTPS) — basta publicar a pasta.
- Para testar em celular na mesma rede, sirva com `python3 -m http.server 8080 --bind 0.0.0.0` e acesse pelo IP do computador (a instalação PWA e o service worker pedem HTTPS ou `localhost`).

---

## O que dá para fazer

### 1. Diário (aba Diário)
- Navegue por dia (semana domingo–sábado) e veja o total do dia contra as suas metas: calorias, proteína, carboidratos, gordura e fibras, além de micronutrientes (cálcio, ferro, magnésio, potássio, sódio, zinco, vitamina C e vitamina A).
- Indicador de **densidade calórica** (kcal/100 g do que foi comido) e legenda de peso total de comida.
- **Registrar refeição** com texto livre:
  - `2 colheres de sopa de leite em pó, 1 banana, 30 g de aveia`
  - `2 ovos mexidos e 1 pão francês com 200 ml de café com leite`
  - `meia banana prata + 1 xícara de leite`
  - `100g de arroz, 1 concha de feijão e 1 bife`
- O texto é interpretado em tempo real (após ~0,3 s) em linhas de ingredientes com quantidade e unidade. Unidades domésticas suportadas: `g`, `kg`, `ml`, `L`, unidade, porção, colher de sopa/chá/servir, xícara, copo, fatia, dente, punhado, pitada, lata, bife, filé, posta, pacote, pote, sachê, barra, tablete, quadrado, concha, garfada, ramo, cacho, rodela, espiga, gomo, pedaço, prato, caixa, garrafa, scoop, entre outras. Cada alimento tem porções padrão próprias (ex.: 1 banana = 70 g, 1 ovo = 50 g).
- **Busca online de alimentos:** no formulário de refeição, no Catálogo ou quando a Nutri não reconhece um item, use **Buscar na internet**. O app consulta Open Food Facts e USDA FoodData Central direto do navegador, valida os valores por 100 g e permite escolher um resultado. O alimento escolhido é salvo em **Meus alimentos** (no seu dispositivo) e passa a funcionar offline no parser, no seletor e no diário.
- **Meus alimentos:** alimentos personalizados (salvos pela busca online) ficam listados no topo do Catálogo, com macros por 100 g e opção de remover. Eles também vão no backup e são restaurados na importação.
- Ajuste qualquer quantidade/unidade nas linhas geradas, ou edite o texto e deixe reinterpretar.
- **Foto da refeição** (`Fotografar`): a imagem é redimensionada para até 900 px e comprimida em JPEG antes de ir para o IndexedDB. A foto aparece no cartão da refeição e no detalhe.
- Ao salvar, a refeição entra no diário; opcionalmente **Guardar no catálogo** para repetir depois.
- Toque na refeição para ver o detalhe (foto, macros, micros, densidade, ingredientes) e **editar** ou excluir.
- **Desfazer** exclusões e alterações feitas pela Nutri (e também reversões de ações no diário).

### 2. Resumos (aba Resumos)
- Alternância **Semana / Mês** com navegação para períodos anteriores e retorno para o atual.
- Média por dia registrado, dias registrados, dias dentro da meta (90%–110%), comparação com o período anterior.
- Gráfico de barras por dia com linha da meta.
- Heatmap do mês (intensidade = aderência à meta).
- Aderência de macros e fibras, micronutrientes, densidade média, alimentos que mais contribuíram para as calorias do período.
- **Insights** em texto (pontos fortes, lacunas, comparação com o período anterior).
- **Copiar resumo em texto** para colar onde quiser.

### 3. Corpo (aba Corpo)
- **Perfil corporal:** sexo biológico (para as fórmulas), idade, altura, objetivo principal (reduzir gordura, manter peso, ganhar massa), rotina de atividade, ritmo desejado (0,25 / 0,5 / 0,75 kg por semana) e meta opcional de % de gordura.
- **Check-ins** com data: peso, cintura, pescoço, quadril, peito, braço, coxa, panturrilha (cm), observação e **fotos corporais** de frente, lado e costas (opcionais). Campos em branco continuam usando o último valor informado; cada check-in é editável e excluível.
- **Estimativas (aproximadas, por fórmulas):**
  - % de gordura pela **fórmula US Navy** (fita métrica: cintura + pescoço para homens; cintura + quadril + pescoço para mulheres), com faixa de erro e conferência por **Deurenberg** (IMC, idade e sexo).
  - **IMC** com faixa de referência, relação **cintura/altura**, massa gorda e massa magra estimadas.
  - **TMB** (Katch-McArdle quando há % de gordura; senão Mifflin-St Jeor), **gasto diário (TDEE)** pela rotina de atividade.
  - **Plano de calorias e macros** para o objetivo: déficit limitado a 25% do gasto e piso de segurança (1.500 kcal homens / 1.200 kcal mulheres), superávit limitado; proteína por kg, gordura mínima, carboidratos restantes e fibras.
  - **Projeção até a meta de % de gordura** (kg de gordura a perder, ritmo e data aproximada), com avisos para metas abaixo da faixa essencial ou prazos muito longos.
  - **O que falta** para cada estimativa, quando algum dado ainda não foi informado.
- O botão **Aplicar como meta diária** leva a sugestão de calorias/macros/fibras para `state.goals` (com confirmação); também pela Nutri (`aplica a meta sugerida`).
- **Fotos corporais** ficam no IndexedDB local; fotos de check-in usam `b_…` e anexos da conversa usam `a_…`. Ficam no aparelho e só saem dele se você anexar uma foto na conversa com a IA na nuvem ativada.

### 4. Catálogo (aba Catálogo)
- Refeições salvas com foto aparecem em cartões.
- **Repetir hoje** lança a refeição no diário com um toque.
- Abra o detalhe para ver porções, macros e densidade; exclua com confirmação (a foto só é removida se não estiver em uso).
- Também é possível salvar uma refeição já lançada no catálogo a partir do detalhe dela.

### 5. Nutri — assistente (aba Nutri)
A Nutri funciona **localmente** (regras e o banco de alimentos do app), sem enviar nada para a internet. Exemplos do que ela entende:

| Você diz | Ela faz |
| --- | --- |
| `Resumo de hoje` / `Como está minha semana?` / `Resumo do mês` | Mostra totais, aderência e destaques do período |
| `O que falta para bater a meta?` | Aponta lacunas de calorias, proteína, fibras e micros |
| `Sugestões com fibras` / `lanche leve com proteína` / `opções doces` / `sugestões para o jantar` | Sugere alimentos do banco, com porção e impacto aproximado |
| `Adiciona 2 ovos e 1 banana` / `remove o pão` | Lança ou remove itens do diário (com desfazer) |
| `Troca o arroz por batata` / `meia porção de arroz` / `dobra o frango` | Substitui ou ajusta porções de refeições de hoje |
| `Ajusta o dia para 1800 kcal` / `deixa o jantar com 500 kcal` | Recalcula proporcionalmente as porções do dia ou da refeição |
| `Quanto de ferro tem o feijão?` / `me fale sobre a aveia` | Mostra valores por 100 g e na porção padrão, com destaque para o nutriente perguntado |
| `E se eu adicionar 100 g de feijão?` / `e se eu tirar o frango?` / `e se eu trocar o arroz por batata?` | **Simula** sem alterar o diário; o botão de ação aplica a mudança |
| `Repete o café da manhã do catálogo` | Lança uma refeição salva no catálogo |
| `Desfazer` / `desfaz` | Desfaz a última ação da Nutri |
| `Qual meu percentual de gordura?` / `qual é a estimativa de porcentagem corporal de acordo com minhas medidas e minhas fotos corporais?` | Estima % de gordura pelas medidas (faixa de erro), IMC, massa magra/gorda e cintura/altura; explica que fotos só são analisadas pela IA na nuvem quando anexadas |
| `Quantas calorias diárias eu preciso alcançar para meu objetivo de diminuir minha porcentagem de gordura?` / `quantas calorias para reduzir gordura?` | Mostra TMB, gasto diário, meta sugerida, macros, déficit, ritmo e projeção até a meta de % de gordura, com botão **Aplicar como meta** |
| `Como está meu peso?` / `qual meu IMC?` | Peso mais recente, IMC, % de gordura estimado, variação desde o primeiro check-in e nº de check-ins |
| `O que falta para calcular meu percentual de gordura?` | Lista dados ausentes (sexo, altura, peso, pescoço, cintura, quadril…) ou confirma que já dá para estimar |
| `aplica a meta sugerida` | Aplica calorias, proteína, carboidratos, gordura e fibras sugeridos em `state.goals` |

- As respostas frequentemente trazem **botões de ação** (adicionar, remover, simular, desfazer, aplicar meta, abrir Corpo).
- Ela é honesta quando não entende: responde com um resumo do que sabe fazer.
- **Simulações nunca alteram o diário** até você tocar em um botão de ação.
- **Fotos na conversa:** o botão de câmera do formulário abre um painel para **enviar uma nova foto** ou escolher uma das fotos corporais salvas. A foto fica visível na prévia da mensagem e é anexada só quando você envia.
  - **Modo local (IA desligada ou sem chave):** a Nutri avisa que **não analisa imagens**; ainda responde com base no diário e nas medidas do perfil.
  - **Modo nuvem (IA ativada com chave):** a pergunta + a foto seguem para o endpoint configurado como `image_url` (data URL base64), junto do contexto do diário e do perfil corporal; a resposta volta renderizada no chat com selo de nuvem.
  - A Nutri na nuvem é instruída a: dar estimativas em faixa, lembrar que fórmulas por fita métrica são mais confiáveis que “olhar a foto”, não fazer diagnóstico, não envergonhar o corpo e orientar profissional em casos sensíveis.

### 6. Ajustes (aba Ajustes)
- **Metas diárias** de calorias, proteína, carboidratos, gordura e fibras (com validação). As metas alimentam resumos, sugestões, densidade e alertas. As referências de micronutrientes seguem valores diários aproximados para adultos (ex.: sódio 2.300 mg como limite).
- **IA na nuvem (opcional):** chave sua, endpoint compatível com OpenAI Chat Completions, modelo e botão **Testar conexão**.
  - Desligada por padrão. Sem chave válida, a Nutri continua respondendo localmente.
  - **Roteamento:** comandos e consultas de dados (diário, resumos, metas, simulações, info de alimentos, corpo) ficam no modo local. **Perguntas abertas, pedidos de opinião e conselhos** (“como perder gordura mantendo massa?”, “o que você acha da minha rotina?”, “posso comer macarrão hoje?”) vão para a IA na nuvem quando ela está ativada com chave. Se a nuvem falhar, o app tenta o modo local e avisa o motivo.
  - **Só é acionada** quando a pergunta foge das regras locais — **exceto** quando há uma foto anexada: aí a nuvem é usada para a análise visual (se ativada com chave). O contexto enviado é um resumo compacto (metas, totais e refeições de hoje, média da semana, nomes do catálogo e resumo do perfil corporal: peso, altura, idade, sexo, IMC, % de gordura estimado, medidas, gasto diário e meta sugerida). **Sem foto anexada, nenhuma imagem é enviada.** Sua chave fica só neste navegador e vai apenas ao endpoint configurado.
  - **Atenção a CORS:** o provedor precisa permitir requisições do endereço onde o app está aberto. Chaves ficam salvas apenas neste navegador.
  - **Sugestão testada (Google Gemini):** endpoint `https://generativelanguage.googleapis.com/v1beta/openai/chat/completions` com modelo `gemini-3.5-flash-lite` (compatível com visão). Evite modelos que retornam erro de alta demanda (`gemini-helium`) ou que gastam o limite de tokens “pensando” e devolvem texto vazio. Respostas vazias agora mostram o motivo (ex.: limite de tamanho atingido ou bloqueio de conteúdo).
- **Backup:** exportar um arquivo JSON com estado (metas, diário, perfil corporal e check-ins, catálogo, **Meus alimentos**, conversa, ajustes de IA) e fotos; importar depois em qualquer navegador. **Exporte antes de limpar os dados do navegador.**
- **Limpar tudo:** apaga estado (inclusive perfil corporal e check-ins) e todas as fotos após confirmação.

### 7. Sobre / privacidade
Na aba Ajustes há um cartão "Sobre" com o aviso de limites e privacidade.

---

## Estrutura dos arquivos

| Arquivo | Papel |
| --- | --- |
| `index.html` | Shell do app, sprite SVG de ícones e ordem dos scripts |
| `styles.css` | Design system completo (claro/escuro, responsivo desktop) |
| `foods.js` | Banco com 145 alimentos (valores aproximados por 100 g/100 ml, base TACO/IBGE e USDA) + registro de alimentos personalizados |
| `engine-core.js` | `NUTRE_ENGINE`: parser de texto, unidades, cálculo de macros/micros, resumos, insights e textos |
| `body.js` | `NUTRE_BODY`: fórmulas aproximadas (US Navy, Deurenberg, Katch-McArdle, Mifflin-St Jeor), IMC, gasto diário, plano calórico e projeção até a meta |
| `online.js` | `NUTRE.online`: busca de alimentos no Open Food Facts e USDA, validação e salvamento em **Meus alimentos** |
| `app.js` | `NUTRE`: estado persistido, renderização das 6 abas (inclui Corpo), fotos (IndexedDB), chat com anexos |
| `ops.js` | Mutações do diário com pilha de desfazer |
| `assistant.js` | Orquestração da Nutri: regras locais, comandos, contexto corporal, anexos de foto (`image_url`) e IA na nuvem |
| `intents.js` | Intenções e respostas locais da Nutri (resumos, sugestões, simulações, ajustes e corpo) |
| `sheets.js` | Folhas: refeição, detalhe, catálogo, corpo (perfil/check-in), fotos, anexo, sobre, confirmação |
| `actions.js` | Eventos, formulários, fotos, metas, IA, backup, registro do service worker |
| `sw.js` | Service worker (app shell offline; rede primeiro com cache como reserva) |
| `manifest.webmanifest` | Manifesto PWA (pt-BR, tema `#EAF9F3`) |
| `assets/` | Ícones e ilustração; `favicon.png` / `apple-touch-icon.png` |

Estado no navegador:
- `localStorage` → `nutre.diet.v1` (`{version, goals, meals, catalog, customFoods, chat, settings:{ai}, body:{profile, entries}}`)
- IndexedDB → banco `nutre-photos-v1`, store `photos` (fotos comprimidas: refeições `p_…`, catálogo `c_…`, check-ins corporais `b_…`, anexos de conversa `a_…`)
- Cache Storage → `nutre-shell-v7` (arquivos do app para uso offline)

---

## Privacidade e limites (importante)

- **Valores aproximados:** calorias, macros, micros e fibras vêm de tabelas de composição (TACO/IBGE, USDA) arredondadas e porções domésticas estimadas. Não são rótulos de marcas, nem substituem avaliação nutricional individual.
- **Estimativas corporais:** % de gordura, IMC, massa magra/gorda, TMB, gasto diário, meta calórica e projeção usam fórmulas populares (US Navy, Deurenberg, Katch-McArdle, Mifflin-St Jeor, 1 kg de gordura ≈ 7.700 kcal) com margem típica de ±3–5 pontos percentuais no % de gordura. **Não são diagnóstico, avaliação física nem prescrição** — bioimpedância, dobras cutâneas ou DEXA são mais precisos. Metas abaixo da faixa essencial, gestação, transtornos alimentares, condições de saúde ou medicamentos pedem acompanhamento profissional; o app limita déficits e exibe avisos, mas não substitui orientação individual.
- **Não é orientação médica ou dietética:** o app é uma ferramenta de consciência de hábitos. Procure profissional habilitado para prescrição ou ajustes clínicos.
- **Dados locais:** diário, metas, perfil corporal, check-ins, catálogo, fotos, conversa e chave de IA ficam neste navegador/dispositivo. Limpar dados do site ou trocar de aparelho apaga tudo — use **Exportar backup**.
- **IA na nuvem:** opcional, com sua chave; a qualidade e a disponibilidade dependem do provedor escolhido e da liberação de CORS. O contexto enviado é resumido, mas inclui nomes de refeições/alimentos, totais e dados corporais (peso, medidas, idade, sexo, estimativas); evite ativar em dispositivos compartilhados se isso for sensível. Chat com IA pode conter erros; vale checar as informações.
- **Fotos:** ficam só no IndexedDB local (e no arquivo de backup quando você exporta). Com a IA na nuvem ativada, **uma foto só é enviada quando você a anexa na conversa e envia a mensagem** — aí a imagem comprimida em base64 segue para o provedor que você configurou. Fotos corporais são dados sensíveis: confira a política de privacidade do provedor antes. No modo local, nenhuma imagem é analisada.
- **Busca online:** consulta APIs públicas de terceiros (Open Food Facts e USDA FoodData Central) só quando você digita e busca; os valores vêm de rótulos/consumidores ou bases públicas, podem estar incompletos ou divergentes e são aproximados por 100 g. Confira o rótulo do produto e ajuste quantidade/unidade. O alimento salvo fica apenas no seu dispositivo. Sem internet, a busca avisa e o restante do app continua local.
- **Offline:** o app shell abre sem rede e todas as funções locais (diário, corpo, cálculos, fotos, **Meus alimentos** e Nutri local) continuam; a IA na nuvem e a busca online de novos alimentos, naturalmente, precisam de conexão.

---

## Dicas de teste rápido

1. Diário → **Registrar refeição** → digite `2 ovos mexidos, 1 pão francês e 200 ml de café com leite` → espere as linhas aparecerem → adicione uma foto → **Guardar no catálogo** → **Salvar refeição**.
2. Nutri → `Sugestões com fibras`; depois `E se eu adicionar 100 g de feijão?` e toque em **Adicionar ao dia**; depois `desfazer`.
3. Resumos → alterne Semana/Mês e navegue com as setas; use **Copiar resumo**.
4. Corpo → **Perfil e objetivo** (sexo, idade, altura, objetivo, atividade, ritmo, meta de % de gordura) → **Novo check-in** com peso, cintura, pescoço (e quadril, se feminino) e fotos de frente/lado/costas → veja a estimativa, o plano de calorias e **Aplicar como meta diária**.
5. Nutri → `Qual meu percentual de gordura?`; `Quantas calorias diárias eu preciso alcançar para meu objetivo de diminuir minha porcentagem de gordura?`; toque em **Aplicar como meta**. Depois use o botão de câmera para anexar uma foto: sem IA na nuvem ela avisa que não analisa imagens; com IA configurada e chave, envia a imagem ao provedor e mostra a resposta.
6. Ajustes → `Exportar backup` → `Limpar tudo` → `Importar backup` e confira se diário, catálogo, **Meus alimentos**, fotos, perfil corporal, check-ins e metas voltaram.
7. Diário → `Registrar refeição` → `Buscar alimento na internet` → busque `chocolate em pó` → `Salvar e usar` → confira o item na refeição e depois em Catálogo → **Meus alimentos**. Recarregue a página e teste `2 colheres de sopa de chocolate em pó com 33% de cacau` no texto livre.

---

*Nutre. Na medida certa! — feito em HTML, CSS e JavaScript puros, sem build e sem dependências.*
