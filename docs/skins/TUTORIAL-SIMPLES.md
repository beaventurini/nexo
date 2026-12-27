# Como fazer sua própria skin do Nexo (versão simples)

Uma **skin** do Nexo é só um arquivinho de texto com cores. Você não precisa saber programar.
Em 10 minutos dá para ter o seu visual.

> Quer mais opções (letras, cantos, degradê, ajuda de outra IA)? Veja o **TUTORIAL-COMPLETO.md**, nesta mesma pasta.

---

## O jeito mais fácil (sem arquivo nenhum)

1. Abra o Nexo e clique em **⚙** e depois em **Aparência**.
2. Escolha um tema ou skin pronto que você goste.
3. Em **Cores**, mude *Destaque*, *Fundo* e *Texto* até ficar do seu jeito.
4. Se quiser, em **Foto de fundo**, escolha uma imagem e ajuste. "Ver a foto pelos painéis" deixa os quadros transparentes para a foto aparecer mais.
5. Em **Meus temas**, escreva um nome e clique em **Salvar tema atual**.

Pronto: seu tema aparece na lista **Meus temas**, **com a foto junto**. Para mandar para um amigo, clique no **⬇** ao lado dele: o app baixa um arquivo `.json` que já leva a foto.

## Efeitos animados (neve, chuva, vagalumes...)

Abra o arquivo exportado no Bloco de Notas e acrescente, antes da última `}`, uma linha assim (lembre da vírgula no fim da linha de cima):

```json
  "efeitos": [ { "tipo": "neve" }, { "tipo": "vagalumes", "cor": "#ffe066" } ]
```

Efeitos que existem: `neve`, `chuva`, `estrelas`, `vagalumes`, `bolhas`, `folhas`, `petalas`, `brasas`, `confete`, `poeira`, `meteoros`, `coracoes`, `aurora`, `fumaca`, `raios`, `fogos`, `codigo`. Até 3 ao mesmo tempo. Cada um aceita também `quantidade`, `velocidade` e `tamanho` (de 1 a 100; o normal é 50). Veja mais no guia completo.

---

## O que dá para mudar

Cada cor tem um nome. Veja onde ela aparece na tela:

| Nome no arquivo | Onde aparece |
|---|---|
| `fundo` | O fundo da janela inteira |
| `painel` | As caixas (painéis da lateral, janelas) e os quadrinhos do passe e da loja |
| `painel2` | Caixas de dentro das caixas, botões comuns e as caixas de elo do perfil |
| `borda` | As linhas em volta das caixas e botões |
| `texto` | O texto normal |
| `suave` | Textos secundários e dicas (mais apagados) |
| `destaque` | Botão principal (ex.: "Jogar"), aba escolhida, seleção, recompensas prontas do passe, descontos da loja e vitórias |
| `destaqueTexto` | A letra que fica **em cima** do botão de destaque |
| `perigo` | Erros, botões de recusar e derrotas |
| `aviso` | Alertas amarelos e recompensa do passe que você precisa escolher |
| `azul` | Links e informações |

As telas de **perfil, amigos, passe e loja** usam essas mesmas cores: não precisa colocar nada a mais no arquivo.

Você **não precisa** colocar todas. As que ficarem de fora continuam como estão.

---

## Passo a passo com arquivo

### 1. Abra o Bloco de Notas
Aperte a tecla **Windows**, digite `bloco de notas` e abra.

### 2. Copie este modelo e cole lá

```json
{
  "formato": "nexo-skin",
  "versao": 1,
  "nome": "Minha Skin",
  "base": "escuro",
  "cores": {
    "fundo": "#1c1224",
    "texto": "#fbeee6",
    "destaque": "#ff8c42",
    "destaqueTexto": "#1c1224"
  }
}
```

### 3. Troque o que quiser
- Em `"nome"`, coloque o nome da sua skin (até 40 letras).
- Troque os códigos de cor (o `#` com 6 letras/números) pelas cores que você quer.
- Não apague as aspas `" "` nem os dois-pontos `:`.

### 4. Salve do jeito certo
1. Clique em **Arquivo > Salvar como**.
2. Em **Tipo**, escolha **Todos os arquivos (\*.\*)**.
3. No nome, escreva algo como `minha-skin.json` (tem que terminar em **.json**).
4. Em **Codificação**, deixe **UTF-8**.
5. Salve.

### 5. Coloque no Nexo
1. Clique em **⚙** e depois em **Aparência**.
2. Em **Meus temas**, clique em **Importar skin…**.
3. Escolha o seu arquivo `.json`.

A skin já aparece aplicada e fica guardada na lista. Se você importar de novo com o **mesmo nome**, ela substitui a antiga.

---

## Onde pegar os códigos de cor

- Pesquise **color picker** no Google. Aparece um seletor de cor: arraste até achar a cor e copie o código que começa com `#` (ex.: `#ff8c42`).
- O código precisa ter **6** letras/números depois do `#`. `#f80` (curto) não vale: use `#ff8800`.

**Dica:** texto claro em fundo escuro (ou o contrário). Se ficar difícil de ler, o Nexo avisa.

---

## Deu erro? Veja os problemas mais comuns

| O que aconteceu | Como resolver |
|---|---|
| O app diz que o arquivo é inválido | Quase sempre é uma **vírgula**. Toda linha dentro de `{ }` tem vírgula no fim, **menos a última**. |
| Vírgula sobrando | Apague a vírgula da última linha antes de um `}`. |
| Faltou aspas | Nomes e cores vão entre aspas: `"fundo": "#1c1224"`. |
| Aspas "bonitas" (“ ”) | Se copiou do Word ou do celular, as aspas podem ter virado “ ”. Troque por aspas retas `"`. |
| Cor ignorada | Faltou o `#`, ou o código não tem 6 letras/números. |
| O arquivo não aparece para escolher | Ele foi salvo como `.txt`. Salve de novo escolhendo **Todos os arquivos** e terminando o nome em `.json`. |
| Algumas cores não mudaram | Se a `base` for uma skin (ex.: `arcano`), algumas partes dela têm cor fixa. Use `"base": "escuro"` para mandar em tudo. |

Ainda não deu? Pegue um dos exemplos desta pasta (`exemplo-por-do-sol.json`), importe para ver funcionando e vá trocando uma cor de cada vez.
