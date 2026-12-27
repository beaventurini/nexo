# Skins do Nexo — guia completo

Este guia explica **tudo** o que o arquivo de skin aceita, dá dicas de design e traz **dois prompts prontos** para você pedir ajuda a outra IA (ChatGPT, Gemini, Claude, Copilot...).

> Começando agora? Leia antes o **TUTORIAL-SIMPLES.md**.

---

## 1. Como funciona

- Uma skin é um arquivo de texto `.json` (no máximo **4 MB** já contando a foto, codificação **UTF-8**).
- O arquivo **só descreve cores, escolhas de estilo, uma foto opcional e efeitos de uma lista fixa**. Não existe CSS livre nem código dentro dele. Isso é de propósito: assim nenhum arquivo baixado da internet consegue fazer nada perigoso no seu computador. A foto é conferida e redesenhada pelo app antes de ser usada.
- A **foto de fundo** pode ir **dentro da skin**: escolha a foto em ⚙ > Aparência > **Foto de fundo** e salve o tema em **Meus temas**. Ao exportar, a foto e os ajustes dela vão no arquivo. Sem foto na skin, vale a sua foto de fundo de sempre.
- Com uma skin que tem foto aplicada, trocar a foto ou mexer nos ajustes de **Foto de fundo** muda **só essa skin**. "Remover fundo" tira a foto da skin e a sua foto volta.
- Escolher uma skin ou tema pronto **limpa as cores feitas à mão** em ⚙ > Cores (antes elas ficavam por cima e o texto não mudava junto). Depois de escolher, dá para ajustar de novo.
- Campos que o app não conhece, ou valores errados, são **ignorados**, e o app avisa quais foram.

### Onde fica no app
⚙ > **Aparência** > seção **Meus temas**:

| Botão | O que faz |
|---|---|
| **Salvar tema atual** (com um nome) | Guarda o visual da tela agora (tema/skin escolhido + cores) |
| **⬇ Exportar** (em cada tema salvo) | Baixa o `.json` para editar ou mandar para alguém |
| **✕ Apagar** | Apaga o tema salvo (clique duas vezes para confirmar) |
| **Importar skin…** | Escolhe um `.json`; ele entra na lista e já é aplicado. Nome igual substitui o antigo |

---

## 2. O formato, campo por campo

```json
{
  "formato": "nexo-skin",
  "versao": 1,
  "nome": "Pôr do Sol",
  "autor": "Seu nome",
  "descricao": "Aparece quando passa o mouse em cima.",
  "base": "escuro",
  "cores": {
    "fundo": "#1c1224",
    "painel": "#261830",
    "painel2": "#321f3d",
    "borda": "#4a2f52",
    "texto": "#fbeee6",
    "suave": "#c9a9b8",
    "destaque": "#ff8c42",
    "destaqueTexto": "#1c1224",
    "perigo": "#ff5d6c",
    "aviso": "#ffc857",
    "azul": "#7fb8ff"
  },
  "cantos": 12,
  "sombra": "brilho",
  "letra": "arredondada",
  "degrade": { "de": "#4a2415", "para": "#1e1030", "angulo": 160 },
  "foto": "data:image/jpeg;base64,/9j/4AAQ... (o app escreve isto sozinho ao exportar)",
  "fotoAjuste": { "x": 50, "y": 50, "zoom": 100, "escurecer": 40, "desfoque": 2, "transparencia": 35 },
  "efeitos": [
    { "tipo": "brasas", "quantidade": 60 },
    { "tipo": "estrelas", "cor": "#fff3c4", "tamanho": 40 }
  ]
}
```

| Campo | Obrigatório? | Valores aceitos | Para que serve |
|---|---|---|---|
| `formato` | **Sim** | exatamente `"nexo-skin"` | Diz ao app que é uma skin |
| `versao` | **Sim** | `1` (número, sem aspas) | Versão do formato |
| `nome` | **Sim** | texto de 1 a 40 caracteres | Nome na lista "Meus temas" |
| `autor` | Não | texto até 40 | Quem fez |
| `descricao` | Não | texto até 140 | Aparece ao passar o mouse |
| `base` | Não (padrão `"escuro"`) | veja a seção 3 | Visual pronto usado como ponto de partida |
| `cores` | Não | objeto com as cores abaixo, todas opcionais | As cores da interface |
| `cantos` | Não | número de `0` a `24` | Arredondamento de caixas e botões, em pixels (0 = quadrado) |
| `sombra` | Não | `"nenhuma"`, `"leve"`, `"forte"`, `"brilho"` | Sombra das caixas. `brilho` = sombra colorida na cor de destaque |
| `letra` | Não | `"padrao"`, `"serifa"`, `"mono"`, `"arredondada"`, `"condensada"` | Tipo de letra |
| `degrade` | Não | `{ "de": cor, "para": cor, "angulo": 0 a 360 }` | Fundo da janela em degradê, no lugar da cor lisa |
| `foto` | Não | imagem PNG, JPG ou WebP em `data:image/...;base64,...` | Foto de fundo da skin. Não escreva à mão: salve o tema com a foto na tela e exporte |
| `fotoAjuste` | Não | veja "Sobre a foto" abaixo | Posição, zoom, escurecer, desfoque e transparência dos painéis |
| `efeitos` | Não | lista com até 3 efeitos, veja "Sobre os efeitos" | Animações atrás dos painéis (neve, chuva, vagalumes...) |

### As cores
Todas no formato **`#rrggbb`** (o `#` + 6 letras/números). `#abc` (curto), `rgb(...)` ou nomes como `red` **não** valem.

| Cor | Onde aparece |
|---|---|
| `fundo` | Fundo da janela |
| `painel` | Caixas (painéis da lateral, janelas) e os quadrinhos dos itens do **passe** e da **loja** |
| `painel2` | Caixas internas e botões comuns; caixas de elo no **perfil** |
| `borda` | Linhas em volta de caixas e botões |
| `texto` | Texto normal |
| `suave` | Texto secundário, dicas; preço antigo na **loja** |
| `destaque` | Botão principal, aba ativa, seleção; barra do **passe** e borda das recompensas prontas; borda do desconto na **loja**; vitórias no histórico |
| `destaqueTexto` | Letra em cima do destaque |
| `perigo` | Erros, recusar; derrotas no histórico |
| `aviso` | Alertas amarelos; recompensa do **passe** que você precisa escolher |
| `azul` | Links, informações |

**Telas de perfil, amigos, passe e loja:** não têm campo próprio no arquivo. Elas usam essas mesmas cores, então a sua skin já vale nelas. As letras pequenas coloridas ("Pronta", "Você já tem", o desconto, vitória e derrota) saem um pouco misturadas com a cor de `texto`, para continuarem legíveis. As imagens dos itens vêm do LoL e não mudam com a skin.

### Sobre o `degrade`
- `angulo` 0 = de baixo para cima, 90 = da esquerda para a direita, 180 = de cima para baixo.
- O degradê substitui a cor de `fundo` **só no fundo da janela**; os painéis continuam usando `painel`.

### Sobre a foto (`foto` e `fotoAjuste`)
- O jeito certo de pôr foto numa skin é pelo app: ⚙ > **Foto de fundo** > escolher a foto > ajustar > **Meus temas** > **Salvar tema atual** > **⬇**. O arquivo sai pronto.
- A foto é reduzida para no máximo 1920 pixels e conferida (tem que ser imagem de verdade). Foto inválida é ignorada e o resto da skin funciona.
- `fotoAjuste` (todos opcionais, números inteiros):

| Campo | De / até | Padrão | O que faz |
|---|---|---|---|
| `x` | 0 a 100 | 50 | Posição na horizontal (0 = esquerda) |
| `y` | 0 a 100 | 50 | Posição na vertical (0 = topo) |
| `zoom` | 100 a 250 | 100 | Aproxima a foto |
| `escurecer` | 0 a 90 | 55 | Escurece a foto para o texto ler melhor |
| `desfoque` | 0 a 20 | 4 | Deixa a foto embaçada |
| `transparencia` | 0 a 80 | 0 | **Ver a foto pelos painéis**: 0 = painéis do jeito do tema; quanto maior, mais a foto aparece por trás das caixas (até nas skins prontas, como Dourada e Classic) |

### Sobre os efeitos (`efeitos`)
Lista com até **3** efeitos ao mesmo tempo. Cada efeito:

| Campo | Obrigatório? | Valores | O que faz |
|---|---|---|---|
| `tipo` | **Sim** | um da tabela abaixo | Qual efeito |
| `cor` | Não | `#rrggbb` | Cor do efeito (sem ela, usa a cor padrão do efeito) |
| `quantidade` | Não | 1 a 100 (padrão 50) | Quantos aparecem |
| `velocidade` | Não | 1 a 100 (padrão 50) | Quão rápido se mexem |
| `tamanho` | Não | 1 a 100 (padrão 50) | Tamanho de cada um |

| `tipo` | Como é |
|---|---|
| `neve` | Flocos caindo e balançando |
| `chuva` | Pingos riscando na diagonal |
| `estrelas` | Pontinhos parados que piscam |
| `vagalumes` | Luzinhas que passeiam e acendem/apagam |
| `bolhas` | Bolhas subindo |
| `folhas` | Folhas de outono caindo e girando |
| `petalas` | Pétalas (cerejeira) caindo |
| `brasas` | Faíscas de fogo subindo |
| `confete` | Confete colorido (sem `cor` = várias cores) |
| `poeira` | Partículas bem leves flutuando |
| `meteoros` | Estrelas cadentes de vez em quando |
| `coracoes` | Corações subindo |
| `raios` | Um raio de vez em quando |
| `fogos` | Fogos de artifício |
| `codigo` | Letras descendo em colunas |
| `aurora` | Faixas de luz ondulando no alto (aurora boreal) |
| `fumaca` | Névoa subindo devagar |

- Os efeitos ficam **atrás** dos painéis: aparecem no fundo e através dos painéis transparentes, sem atrapalhar os cliques.
- Desligam junto com "Efeitos animados nas skins" e quando o Windows está com "reduzir animações". Se o PC for fraco, use menos `quantidade`.

---

## 3. Como cada `base` se comporta

**Temas (só cores)** — a skin manda em tudo; ótimos pontos de partida:

| `base` | Clima |
|---|---|
| `escuro` | Cinza-escuro neutro (recomendado para controle total) |
| `claro` | Fundo claro (use texto escuro!) |
| `noite` | Azul meia-noite |
| `nexo` | Preto com verde-limão e roxo (identidade do app) |
| `ameixa` | Roxo |
| `brasa` | Marrom com laranja |

**Skins (formas, bordas, letras e efeitos próprios)** — sua skin herda as molduras e efeitos delas:

| `base` | O que ela traz |
|---|---|
| `classic` | Cliente antigo do LoL: botão laranja, botões metálicos, letras com serifa |
| `dourada` | Molduras douradas, botões com relevo, cantos retos |
| `arcano` | Cantos cortados, brilho mágico, botão principal animado |
| `neon` | Bordas que brilham, letra de terminal |
| `fliperama` | Bordas grossas, sombra dura, estilo 8 bits |
| `vidro` | Painéis translúcidos e desfocados |
| `inverno` | Azul-gelo com neve caindo |
| `aranha` | Teia: vermelho e azul, teias nos cantos |
| `toxico` | Estilo player de música: preto com verde, botões em pílula |

⚠️ As skins pintam algumas partes com **cores fixas** (ex.: a moldura dourada da `dourada`, o botão animado da `arcano`). O seu arquivo **não troca** essas partes. Se alguma cor "não pegou", é isso: use `escuro` ou `claro` como base.

Os efeitos animados (neve, brilhos) podem ser desligados em ⚙ > "Efeitos animados nas skins".

---

## 4. Dicas de design

1. **Comece com 3 cores:** uma escura (fundo), uma clara (texto) e uma forte (destaque). O resto você deriva delas.
2. **`painel` e `painel2` perto do `fundo`:** um pouco mais claros (tema escuro) ou mais escuros (tema claro). Diferença pequena fica elegante.
3. **Contraste:** a razão entre `texto` e `fundo` precisa ser **4,5:1 ou mais** (o app avisa se ficar menor). Confira também `suave` x `fundo` e `destaqueTexto` x `destaque`. Sites como "WebAIM contrast checker" calculam para você.
4. **`destaque` x `destaqueTexto`:** destaque claro/forte → letra escura; destaque escuro → letra branca.
5. **Degradê sutil:** duas cores parecidas e escuras ficam bonitas. Cores muito diferentes cansam a vista e atrapalham a leitura.
6. **Com foto de fundo:** use `painel` mais escuro e escolha um `destaque` que exista na foto (ex.: o laranja de uma arte de campeão). Ajuste "Escurecer" e "Desfoque" da foto.
7. **`perigo`, `aviso`, `azul`:** mantenha vermelho, amarelo e azul. Todo mundo entende essas cores.

---

## 5. O fluxo mais fácil: salvar → exportar → editar → importar

1. No app, escolha a base e ajuste as cores em ⚙ > **Cores**. Se quiser, escolha a **Foto de fundo** e ajuste.
2. **Meus temas** > dê um nome > **Salvar tema atual** (a foto vai junto).
3. Clique em **⬇** para exportar. Você ganha um `.json` já certinho.
4. Abra esse arquivo no Bloco de Notas (botão direito > Abrir com > Bloco de Notas) e adicione o que o app não tem botão: `cantos`, `sombra`, `letra`, `degrade`, `efeitos`, `descricao`, `autor`. Não mexa na linha `"foto"` (é enorme mesmo).
5. Salve e use **Importar skin…**. Mesmo nome = substitui o antigo.

## 6. Compartilhar com amigos

- Mande o `.json` exportado (WhatsApp, Discord, e-mail). Sem foto ele é minúsculo; com foto fica com algumas centenas de KB.
- O amigo usa **Importar skin…**. Pronto: cores, foto e efeitos chegam juntos.
- Só vai foto se você salvou o tema com uma foto na tela. Sua foto de fundo comum não sai do seu PC.
- Recebeu uma skin? Pode importar sem medo: o arquivo nunca tem código, e a foto é conferida e redesenhada pelo app.

## 7. Checklist antes de importar

- [ ] Tem `"formato": "nexo-skin"` e `"versao": 1`
- [ ] `nome` com até 40 caracteres
- [ ] Todas as cores com `#` + 6 letras/números
- [ ] Nenhuma vírgula sobrando antes de `}`
- [ ] Aspas retas `"`, não “ ”
- [ ] `cantos` entre 0 e 24; `angulo` entre 0 e 360
- [ ] `sombra` e `letra` escritas exatamente como na tabela (sem acento: `padrao`)
- [ ] Arquivo termina em `.json` e tem menos de 4 MB
- [ ] `efeitos`: no máximo 3, `tipo` escrito exatamente como na tabela (sem acento: `coracoes`, `petalas`, `fumaca`)
- [ ] Contraste texto/fundo ≥ 4,5:1

---

## 8. Usando outra IA para te ajudar

Copie o prompt certo, cole na sua IA e converse com ela. Os dois prompts já explicam o formato inteiro, então a IA não precisa conhecer o Nexo.

### 8a. Prompt para IA que consegue abrir a pasta do jogo
Use com IAs que leem e criam arquivos no seu computador (Claude Code, Cursor, GitHub Copilot, Windsurf...). Abra a IA **na pasta do Nexo** e cole:

````text
Você vai me ajudar a criar uma skin (tema visual) para o app Nexo. Fale comigo em português simples: não sou programador.

REGRAS IMPORTANTES
- NUNCA edite, apague ou mova arquivos do jogo (pastas app/, runtime/, ui/, src/, tests/ ou qualquer outra). Você só pode CRIAR o arquivo da skin.
- A pasta dos tutoriais se chama "Skins" (no pacote do Nexo, ao lado do "nexo.exe") ou "docs/skins" (no código-fonte). Procure a que existir.
- Salve a skin dentro dessa pasta, em minhas-skins/<nome-da-skin>.json (crie a pasta se não existir), a menos que eu peça outro lugar.
- Antes de começar, leia nessa pasta os exemplos exemplo-por-do-sol.json e exemplo-floresta.json e o guia TUTORIAL-COMPLETO.md.
- Sempre entregue o arquivo INTEIRO, nunca pedaços.
- O arquivo só aceita os campos abaixo. Não existe CSS, fonte externa nem código. Não invente campos.

FORMATO DO ARQUIVO (JSON, UTF-8, no máximo 4 MB com foto)
- "formato": "nexo-skin" (obrigatório, exatamente isso)
- "versao": 1 (obrigatório, número)
- "nome": texto de 1 a 40 caracteres (obrigatório)
- "autor": texto até 40 (opcional)
- "descricao": texto até 140 (opcional)
- "base": opcional, padrão "escuro". Temas só de cores: nexo, escuro, claro, noite, ameixa, brasa. Skins com formas/bordas/efeitos próprios: classic, dourada, arcano, neon, fliperama, vidro, inverno, aranha, toxico. Skins como base têm partes com cores fixas que o arquivo não troca; para controle total de cores use "escuro" ou "claro".
- "cores": objeto, tudo opcional, sempre "#rrggbb" (6 dígitos hexadecimais, sem formato curto, sem rgb(), sem nomes):
  fundo (fundo da janela), painel (caixas), painel2 (caixas internas e botões), borda, texto, suave (texto secundário/dicas), destaque (botão principal, aba ativa, seleção), destaqueTexto (texto em cima do destaque), perigo (erros), aviso (alertas amarelos), azul (links/info).
- "cantos": número inteiro de 0 a 24 (arredondamento em pixels).
- "sombra": "nenhuma" | "leve" | "forte" | "brilho" (brilho = sombra na cor de destaque).
- "letra": "padrao" | "serifa" | "mono" | "arredondada" | "condensada".
- "degrade": { "de": "#rrggbb", "para": "#rrggbb", "angulo": 0 a 360 } — fundo da janela em degradê (opcional).
- "efeitos": lista com até 3 itens { "tipo": ..., "cor": "#rrggbb" opcional, "quantidade"/"velocidade"/"tamanho": inteiros 1 a 100, padrão 50 }. Tipos: neve, chuva, estrelas, vagalumes, bolhas, folhas, petalas, brasas, confete, poeira, meteoros, coracoes, aurora, fumaca, raios, fogos, codigo. Ficam atrás dos painéis.
- "foto" e "fotoAjuste": NÃO crie nem altere. A foto entra pelo app (Foto de fundo > Salvar tema atual > exportar). Se o arquivo já tiver "foto", mantenha a linha exatamente como está.
Campos desconhecidos ou valores fora disso são ignorados pelo app.

COMO TRABALHAR
1. Me faça perguntas curtas (no máximo 4 de uma vez): que clima eu quero (ex.: sombrio, fofo, retrô, de um campeão), cores favoritas, se prefiro fundo escuro ou claro, se quero uma base com efeitos (arcano, neon, vidro, inverno...), e se vou usar foto de fundo.
2. Proponha uma paleta em palavras (qual cor vai onde) e espere meu ok.
3. Gere o .json e, ANTES de me entregar, valide:
   - que é um JSON válido (rode um parser, ex.: node -e "JSON.parse(require('fs').readFileSync('arquivo','utf8'))");
   - todos os limites acima (tamanhos de texto, números, valores permitidos, formato das cores);
   - contraste WCAG calculado de verdade (luminância relativa): texto/fundo, texto/painel, suave/fundo e destaqueTexto/destaque devem ser 4,5:1 ou mais. Se usar degrade, texto contra as duas cores do degradê também. Mostre os números.
   Se algo falhar, corrija sozinho e valide de novo.
4. Salve o arquivo e me diga o caminho.
5. Explique como importar: no Nexo, clicar em ⚙ > Aparência > Meus temas > Importar skin… e escolher o arquivo. Mesmo nome substitui o antigo.
6. Se eu pedir mudanças, altere o mesmo arquivo e valide tudo de novo.
````

### 8b. Prompt para IA que só vê prints
Use com IAs de conversa (ChatGPT, Gemini, Claude no site, Copilot...). Cole o prompt e depois mande os prints:

````text
Você vai me ajudar a criar uma skin (tema visual) para o app Nexo, um programa para jogar League of Legends. Fale comigo em português simples: não sou programador. Você não tem acesso aos arquivos do jogo: vai trabalhar com prints e imagens que eu mandar, e me entregar o texto do arquivo para eu salvar.

O QUE O ARQUIVO ACEITA (JSON, UTF-8). Não existe CSS, fonte externa nem código. Não invente campos.
- "formato": "nexo-skin" (obrigatório, exatamente isso)
- "versao": 1 (obrigatório, número)
- "nome": texto de 1 a 40 caracteres (obrigatório)
- "autor": texto até 40 (opcional)
- "descricao": texto até 140 (opcional)
- "base": opcional, padrão "escuro". Temas só de cores: nexo, escuro, claro, noite, ameixa, brasa. Skins com formas/bordas/efeitos próprios: classic, dourada, arcano, neon, fliperama, vidro, inverno, aranha, toxico. Skins como base têm partes com cores fixas que o arquivo não troca; para controle total de cores use "escuro" ou "claro".
- "cores": objeto, tudo opcional, sempre "#rrggbb" (6 dígitos hexadecimais, sem formato curto, sem rgb(), sem nomes):
  fundo (fundo da janela), painel (caixas), painel2 (caixas internas e botões), borda, texto, suave (texto secundário/dicas), destaque (botão principal, aba ativa, seleção), destaqueTexto (texto em cima do destaque), perigo (erros), aviso (alertas amarelos), azul (links/info).
- "cantos": número inteiro de 0 a 24 (arredondamento em pixels).
- "sombra": "nenhuma" | "leve" | "forte" | "brilho" (brilho = sombra na cor de destaque).
- "letra": "padrao" | "serifa" | "mono" | "arredondada" | "condensada".
- "degrade": { "de": "#rrggbb", "para": "#rrggbb", "angulo": 0 a 360 } — fundo da janela em degradê (opcional).
- "efeitos": lista com até 3 itens { "tipo": ..., "cor": "#rrggbb" opcional, "quantidade"/"velocidade"/"tamanho": inteiros 1 a 100, padrão 50 }. Tipos: neve, chuva, estrelas, vagalumes, bolhas, folhas, petalas, brasas, confete, poeira, meteoros, coracoes, aurora, fumaca, raios, fogos, codigo. Ficam atrás dos painéis.
Foto: NÃO escreva "foto" nem "fotoAjuste". Eu coloco a foto pelo app (⚙ > Aparência > Foto de fundo, depois Salvar tema atual e exportar). Se eu colar um arquivo que já tem "foto", não me devolva essa linha: me diga para editar só as outras partes no Bloco de Notas.

COMO TRABALHAR
1. Peça que eu mande: um print da tela do Nexo como está agora e, se eu quiser, imagens de referência (ex.: arte de um campeão, uma paleta, uma foto). Pergunte também que clima eu quero e se prefiro fundo escuro ou claro.
2. Olhe as imagens e extraia uma paleta (códigos #rrggbb). Descreva em palavras qual cor vai onde (ex.: "o roxo da capa vira o fundo, o dourado da espada vira o botão principal").
3. Confira o contraste WCAG (calcule pela luminância relativa): texto/fundo, texto/painel, suave/fundo e destaqueTexto/destaque precisam ser 4,5:1 ou mais. Se usar degrade, texto contra as duas cores também. Ajuste as cores se não passar.
4. Entregue SEMPRE o arquivo INTEIRO num único bloco de código, com aspas retas, sem comentários dentro do JSON e sem vírgula sobrando.
5. Depois do bloco, explique como salvar:
   a) abrir o Bloco de Notas e colar;
   b) Arquivo > Salvar como; em Tipo escolher "Todos os arquivos (*.*)"; nome terminando em .json (ex.: minha-skin.json); Codificação UTF-8;
   c) no Nexo: ⚙ > Aparência > Meus temas > Importar skin… e escolher o arquivo. Mesmo nome substitui o antigo.
6. Peça que eu mande um print de como ficou. Olhe o print, diga o que melhorar (cor apagada, texto difícil de ler, combinação estranha) e entregue o arquivo inteiro corrigido. Repita até eu gostar.
7. Se eu disser que o app avisou que algo foi ignorado ou que o arquivo é inválido, procure o erro (vírgula, aspas, # faltando, valor fora da lista) e entregue o arquivo inteiro corrigido.
````

---

## 9. Exemplos nesta pasta

- `exemplo-por-do-sol.json` — usa quase todos os campos (base `escuro`, degradê laranja/roxo, letra arredondada, sombra brilho, efeitos de brasas e estrelas). Só não tem foto: para isso, salve um tema com foto no app e exporte.
- `exemplo-floresta.json` — base `vidro` e só 5 cores: mostra que quase tudo é opcional.

- `toxico.json` — base `escuro` com todas as cores, degradê e efeitos de bolhas e vagalumes.

Importe para ver funcionando e use como ponto de partida.
