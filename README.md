<div align="center">

<img src="ui/icone.png" width="110" alt="Ícone do Nexo">

# Nexo + Nexora

**Uma janela leve no lugar da janela pesada do League of Legends.**

**Nexo** cuida de jogar: sala, fila, seleção, voz, chat e perfil.
**Nexora** cuida de jogar melhor: runas, itens, jogadores da partida, cartinhas e gravações.

### [⬇️ Baixar o Nexo.zip](https://github.com/beaventurini/nexo/raw/main/download/Nexo.zip)

Windows 10 ou 11 · de graça · não oficial

<img src="docs/imagens/selecao.png" width="900" alt="Seleção de campeões no Nexo">

<sub>Os nomes e as partidas nas imagens são inventados. No seu PC, os campeões aparecem com as artes do próprio jogo.</sub>

</div>

---

## Como usar

1. Baixe o **[Nexo.zip](https://github.com/beaventurini/nexo/raw/main/download/Nexo.zip)**. Baixe só por esta página.
2. Descompacte a pasta inteira (por exemplo, em Documentos).
3. Dê dois cliques em **nexo.exe**. Não precisa instalar nada.
4. Se o Riot Client pedir login, faça **nele**. O Nexo nunca pede sua senha.

Na primeira vez o Windows pode avisar que o programa não é assinado: **Mais informações → Executar assim mesmo**. Antes disso, confira o arquivo (abaixo).

### Conferir o que você baixou

No PowerShell, na pasta do download:

```powershell
Get-FileHash .\Nexo.zip -Algorithm SHA256
```

O código tem que ser igual ao do arquivo [Nexo.zip.sha256](download/Nexo.zip.sha256). Se for diferente, não abra.

---

## Nexo

- Fecha a janela do LoL e deixa só o essencial. Ela volta com um clique.
- Sala, convites, rotas, fila e aceitar partida.
- Seleção de campeões com feitiços, runas e itens.
- Voz e chat do próprio LoL, amigos e perfis.
- Se você quiser: aceitar, escolher, banir e honrar sozinho, pela sua lista.
- Temas e skins para mudar o visual.

<img src="docs/imagens/inicio.png" width="900" alt="Tela inicial do Nexo">

Num teste em um PC (dezembro de 2026), o LoL parado gastou cerca de **800 MB a menos** com a janela dele fechada. O Nexo usa cerca de 300 MB, que não entram nessa conta.

## Nexora

- Runas, feitiços e itens importados para o campeão, também no ARAM e na Arena.
- **Ctrl+Z** na tela de carregamento: os jogadores da partida.
- Tier e taxa de vitória nas cartinhas do ARAM e da Arena.
- Gravação das partidas ou só dos destaques (desligada até você ligar). Os vídeos ficam no seu PC.

<img src="docs/imagens/nexora.png" width="900" alt="Jogadores da partida na Nexora">

---

## Privacidade e segurança

- Fala com o LoL pela API local do próprio client. A tela do Nexo só abre no seu computador (`127.0.0.1`) e pede uma chave criada na hora.
- Busca dados de campeões em fontes públicas, como o OP.GG.
- Não mexe nos arquivos do jogo nem na memória dele.
- Suas configurações ficam em `%APPDATA%\Nexo`.

Achou um problema de segurança? Veja [SECURITY.md](SECURITY.md).

**O Nexo não vende nada, não pede senha, código, pagamento nem RP.** Se alguém pedir em nome dele, é golpe.

## Aviso

Programa não oficial, usado por sua conta e risco. Uma atualização do LoL pode quebrar alguma coisa; nesse caso, use **Abrir janela do LoL**.

Nexo isn't endorsed by Riot Games and doesn't reflect the views or opinions of Riot Games or anyone officially involved in producing or managing Riot Games properties. Riot Games, and all associated properties are trademarks or registered trademarks of Riot Games, Inc.

## Créditos

Nasceu a partir do [lol-lite](https://github.com/SalgadoMofado/lol-lite), de SalgadoMofado e colaboradores. Fontes Inter, Poppins e Patua One (licença OFL), biblioteca `ws` (MIT) e Node.js.
