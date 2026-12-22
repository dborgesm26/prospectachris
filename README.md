# PROSPECTA CHRIS

Painel pessoal de prospecção e criação para venda de sites a negócios
locais, feito para rodar pelo celular. O personagem **Chris** apresenta
cada seção com voz gravada e comanda a busca por voz: tocar nele toca a
abertura, ele escuta o nicho e a cidade e captura os leads sozinho.

## As 3 seções

- **Prospectar** — um botão só, **PROSPECTAR AGORA** (ou tocar no Chris
  e falar nicho e cidade): grava o pedido na fila com os filtros
  marcados (só sem site próprio / só celular) e o Chris prospecta até
  20 leads normais do nicho/cidade, conferindo WhatsApp e Instagram. A
  lista aparece nos cards com o selo **PROSPECTADO PELO CHRIS**, com
  WhatsApp em destaque, ou Instagram quando não há celular, e controle
  de já abordados. Ao abrir, atualizar ou sair e voltar ao painel, os
  leads já entregues somem para uma nova prospecção; um pedido ainda
  pendente ou em andamento continua na fila e a lista aparece quando
  ficar pronta. Trocar de seção não limpa nada. Abrir, atualizar ou
  entrar de novo no painel sempre cai nesta seção.
- **Prompts** — gerador de prompt profissional para o Claude: 22 nichos
  + Outro, dados opcionais da empresa tecidos no prompt, botão
  **CRIAR PROMPT**, copiar/baixar `.txt` e biblioteca de prompts salvos
  (sobrevive a atualizar a página). Ao entrar, o Chris voa, pousa
  centralizado e maior, e fala a apresentação gravada inteira.
- **Criação** — imagens grátis sem chave nem cadastro, por cadeia de
  fontes com reserva automática (dá para gerar várias seguidas): campo
  livre "O que você quer na imagem?", nicho/tipo/estilo/formato,
  contador diário, galeria salva no próprio banco do painel e
  **Remover fundo** virando PNG transparente, inclusive de foto
  enviada. Para vídeo, monta o prompt profissional e o botão copia e
  abre o Google Flow.

Totalmente responsivo: celular pequeno/grande, celular deitado, tablet
e desktop, sem rolagem lateral.

## Estrutura

```
client/          React + TypeScript + Tailwind (interface, voz, assets)
  src/App.tsx    as 3 seções e a navegação
  src/assets/    personagem do Chris (PNG) e as vozes gravadas (MP3)
  src/promptGenerator.ts   gerador de prompts por nicho
  src/creationStudio.ts    cadeia de fontes de imagem
  src/backgroundRemoval.ts remoção de fundo no navegador
  src/voiceCommand.ts      comando de voz (nicho/cidade)
server/src/      ações do servidor (fila de prospecção, leads, prompts
                 salvos, galeria de imagens)
  actions.ts
  schema.ts      tabelas (leads, pedidos da fila, prompts, criações,
                 limite diário)
drizzle/         migrações SQL do banco (SQLite), 0001 a 0010
space.json       metadados do painel
```

## Como rodar

Pré-requisito: [Bun](https://bun.sh) 1.3+ (o projeto usa Bun como
gerenciador e runtime; os scripts do `package.json` são reais):

```bash
bun install     # instala as dependências
bun run typecheck   # confere os tipos (client + server)
bun run build       # build completo (server + client)
bun run build:client  # só o client
bun run build:server  # só o server
```

> **Atenção:** este código nasceu como um *Space* da plataforma Muse e
> depende do pacote interno `@hatch/space-sdk` (no `package.json` ele
> aponta para um arquivo local da plataforma). Fora da plataforma,
> `bun install`/`npm install` não resolve essa dependência: para rodar
> em outro lugar é preciso substituir o SDK (cliente de ações, build do
> client e runtime do servidor com banco/blobs) por equivalentes
> próprios. O restante — React, Drizzle, Zod, Tailwind — é público.

## Dados e privacidade

Este pacote contém **só o código-fonte**: sem banco de dados, sem leads
coletados, sem pedidos da fila, sem imagens geradas e sem nenhuma chave
ou segredo. A geração de imagens usa fontes gratuitas sem chave nem
cadastro.
