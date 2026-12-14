# MicroBRSoil Soja PR

Acompanhamento das coletas de solo do projeto MicroBRSoil Soja (FAPEMIG APQ-08335-25) no oeste do Paraná: lotes, pontos georreferenciados, etiquetas para imprimir e status do envio para cada laboratório.

Site: https://tassid.github.io/microbrsoil-pr/

## Páginas

1. `protocolo.html` (aba Coleta e envio) mostra o esquema de coleta, a separação de cada ponto, o mapa do envio, as regras e os endereços. Os textos dos passos ficam em `config.json`, em `campo`.
1. `index.html` mostra os lotes, quantos pontos já têm coordenada e o status de cada envio.
2. `lote.html?id=CAZ001-001` mostra o mapa, a tabela de pontos (editável) e o envio por destino, com o prazo ideal de 7 dias para enzimas e respiração.
3. `etiquetas.html?lote=CAZ001-001` gera as folhas A4 de etiquetas, uma cor por destino, com número grande, código completo e QR que abre o ponto no site.
5. `planejar.html?lote=CAZ001-001` (aba Transectos) calcula os pontos em zigue-zague ao longo do transecto, alternando direita e esquerda da linha (afastamento lateral ajustável, 10 m por padrão): lavoura com 10 pontos em 200 m (um a cada 20 m) e mata com 10 pontos em 250 m (um a cada 25 m, após 10 m de borda), conforme o Direcionamento Operacional de Coletas. É só um guia de campo, salvo em `plano` no JSON do lote; as coordenadas dos pontos (`pontos[].lat/lon`) são sempre as do GPS de cada ponto coletado, vindas das fotos ou do GPS do celular.
4. `coordenadas.html?lote=CAZ001-001` preenche latitude e longitude pelas fotos do celular (lê o GPS gravado na foto e, se a etiqueta aparecer na foto, o QR dela para saber o ponto), pelo GPS no campo ou colando uma lista.

## Gastos

`gastos.html` lê `data/gastos.json`: rubricas (descartáveis da FAPEMIG com teto de R$ 650, Correios, combustível, hospedagem, outros) e lançamentos com quantidade, valor, status (orçado, pago e a reembolsar, reembolsado), nota fiscal, loja e lote. Mostra o total gasto, o que falta reembolsar, o orçado e o saldo do teto. Edições ficam no navegador até publicar o JSON; "Baixar planilha (CSV)" gera a lista para a prestação de contas. Os comprovantes ficam em `comprovantes/` (campo `comprovante` de cada lançamento); como o site é público, CPF completo e endereço são cobertos antes de publicar, e os originais ficam na pasta do Drive.

## Álbum de fotos

Na página do lote, a seção Álbum da coleta aceita fotos (inclusive HEIC do iPhone). Cada foto é convertida para JPEG de até 2000 px no navegador; GPS, hora e o QR da etiqueta (quando aparece) são lidos dela. Toque numa foto para ampliar, navegar e escolher a capa, que aparece no quadro de lotes. Na aba Coordenadas, depois de ler as fotos, o botão "Adicionar estas fotos ao álbum" aproveita as mesmas fotos.

As fotos novas ficam no navegador até publicar: "Baixar pacote para publicar" gera um .zip com `fotos/LOTE/*.jpg` e `data/lotes/LOTE.json`. Descompacte e, no GitHub, use Add file › Upload files arrastando as pastas `fotos` e `data`. Ou, mais simples: suba as fotos originais na pasta `entrada/` do GitHub (Add file › Upload files). A Action `Processar fotos da coleta` (`.github/workflows/fotos.yml`) roda a cada envio: identifica o lote (pasta `entrada/LOTE/`, QR ou data da foto), converte para `fotos/LOTE/`, acrescenta ao álbum, grava o GPS no ponto quando o QR é lido e o ponto só tinha a coordenada do guia, e apaga o original. O resumo aparece na aba Actions. No JSON, `album` lista as fotos e `capa` guarda o arquivo da capa.

## Código das amostras

Padrão do Direcionamento Operacional de Coletas: `{macrorregião}{cidade}{genótipo}{nº da coleta}.{nº corrido}` → `OPCEDM1.7`

OP = Oeste do Paraná; CE = Céu Azul (duas primeiras letras da cidade); DM = sigla da cultivar (DM 59IX61); NA no lugar do genótipo para a mata (vegetação nativa); 1 = primeira coleta na área; depois do ponto, o número corrido: 1 a 10 na lavoura e 11 a 20 na mata. Na frente do saquinho da ESALQ vai só o número corrido. As siglas ficam em `sigla_cidade` e `sigla_genotipo` no JSON de cada lote; enquanto a cultivar não é conhecida, o genótipo sai como `__`.

O id do lote no site (ex.: CAZ001-001) continua sendo usado só nos endereços das páginas.

## Como atualizar

O site não tem servidor. Edições feitas nas páginas ficam salvas no navegador. Para publicar:

1. Clique em "Baixar CAZ001-001.json" no aviso amarelo.
2. Abra `data/lotes/CAZ001-001.json` no GitHub, clique no lápis, cole o conteúdo novo e faça o commit.

### Novo lote

1. Copie `data/lotes/CAZ001-001.json` para `data/lotes/NOVO.json` e troque `id` (propriedade-coleta, ex.: CAZ001-002), `propriedade_id`, `coleta`, `cidade`, `data`, `hora`, quantidade de pontos e a lista `pontos`.
2. Acrescente o id em `data/lotes/index.json`.

### Mudou quantidade ou destino

Tudo fica em `config.json`, na lista `protocolos`: massa, preparo, conservação, embalagem, cor, prazo, momento do envio (`etapa`), quantos saquinhos por amostra (`copias`) e `ativo`. A molecular usa `copias: 2` (amostra e contraprova).

## Imprimir

Na janela de impressão: escala 100%, margens "Nenhuma" e "Gráficos de fundo" ligado. Nada é impresso a menos de 5 mm da beira da folha (campo "Borda de segurança"), porque a impressora corta essa faixa; nas etiquetas encostadas na beira, o conteúdo recua. Se a folha de etiquetas sair deslocada, use o ajuste fino em milímetros. "Pular as primeiras" serve para aproveitar folha já usada.

## Cache

O GitHub Pages deixa o navegador guardar os arquivos por alguns minutos. Sempre que mudar `assets/app.js` ou `assets/style.css`, aumente o número em `?v=` nas páginas HTML para todos receberem a versão nova.

## Coordenadas aproximadas

Quando um ponto não tem GPS registrado em campo, a coordenada pode ser aproximada a partir do guia e fica com `"origem": "estimada"` no JSON e, quando houver, um raio de incerteza em `erro_m` (metros), desenhado como círculo no mapa e exportado no CSV. Na tabela aparece a precisão (±20 m nos pontos do guia, ±5 m no GPS), vazada no mapa, com `origem_coordenada = guia` e `precisao_m` no CSV e não é impressa nas etiquetas. Ao importar a coordenada real (foto ou GPS), a marca some.
