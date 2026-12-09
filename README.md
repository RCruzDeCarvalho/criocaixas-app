# Criocaixas

Mapa das arcas, frigoríficos e azoto líquido, com as caixas e os criotubos posição a posição. Extractos SPE, culturas de diatomáceas, reagentes e soluções-mãe, amostras diversas.

- **Dados**: folha "Criocaixas" no Google Drive do Ricardo (pasta Apps › Criocaixas). Nada de dados neste repositório.
- **App**: Google Apps Script (pasta `gas/`), publicada pelo workflow "Publicar Criocaixas" a cada push.
- **Página instalável**: GitHub Pages (`index.html`), que mostra a app em ecrã inteiro e passa o `?caixa=` dos QR.
- **Android**: `android/`, uma janela WebView que abre a página. APK em Releases, com o nome e a versão (`Criocaixas-vX.Y.apk`).

## O que faz

- Equipamentos (−80 °C, −20 °C, 4 °C, azoto líquido) com prateleiras ou canisters, e caixas 9×9, 10×10 ou outro formato.
- Grelha da caixa com uma cor por tipo de amostra. Toca num tubo para ver a ficha, ou numa posição livre para juntar um.
- Tabela da caixa para escrever depressa, com sugestão do nome seguinte da série, colar linhas do Excel e copiar a tabela para o Excel.
- Preencher em série (SPE C3-01, C3-02…), por linhas ou por colunas.
- Tirar um tubo da caixa (o lugar fica guardado), voltar a pô-lo, marcar como acabado, mudar de sítio, mesmo entre caixas.
- Procurar em tudo ao mesmo tempo. Ao abrir um resultado, a caixa abre com o tubo assinalado.
- Etiquetas QR para as tampas (uma ou folhas A4 com 12). O QR abre a caixa directamente, com a câmara do telemóvel ou com o botão "Ler QR".

## Primeira vez

Na primeira publicação o workflow cria o projecto no Apps Script e grava `gas/.clasp.json`, `gas/deployment-id.txt` e `config.js`.
Depois é preciso correr uma vez a função `configurar` no editor do Apps Script, para dar as autorizações. A app pede a seguir para escolher o código de entrada.

Para os QR abrirem directamente na app Android: Definições do Android › Apps › Criocaixas › Abrir por predefinição › juntar o link `rcruzdecarvalho.github.io`.

## Versão offline (em testes)

Em `offline/` está a mesma app, mas com os dados guardados no telemóvel. Abre sem rede, e as alterações ficam numa fila que vai para a folha quando houver rede. No cabeçalho, um indicador discreto mostra o estado (Sincronizado, 3 por enviar, Sem rede).

- Endereço: https://rcruzdecarvalho.github.io/criocaixas-app/offline/
- `offline/index.html` é gerado a partir de `gas/Index.html` com `python3 tools/gerar_offline.py` (o workflow fá-lo a cada publicação).
- `offline/local.js` guarda os dados (IndexedDB), faz de `google.script.run` e sincroniza com o `doPost` do `Code.gs`.
- As bibliotecas (three.js, OrbitControls, qrcode-generator, jsQR) estão em `vendor/`, para funcionar sem internet.
- Se o mesmo registo mudar no telemóvel e na folha, ganha a alteração mais recente (coluna "Modificado (ms)").
- Na primeira vez é preciso rede, para ir buscar os dados e confirmar o código de entrada.
