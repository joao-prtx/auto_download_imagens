# WhatsApp Group Media Downloader

Script em Node.js para baixar automaticamente todas as imagens enviadas em um grupo do WhatsApp dentro de um período específico.

## Atalho rápido no Windows (`baixar_pix.bat`)

Você pode copiar o arquivo `baixar_pix.bat` para a Área de Trabalho ou qualquer outra pasta do PC. Ao dar dois cliques nele, ele pergunta se você quer baixar pelos últimos N dias ou por um período de datas específico para o grupo **"Pagamento cliente via Pix"**.

## Como usar via terminal

1. **Listar seus grupos** (na primeira execução, será exibido um QR Code no terminal para conectar seu WhatsApp):
   ```powershell
   node index.js --list
   ```

2. **Baixar imagens dos últimos N dias** (ex.: 7 ou 10 dias):
   ```powershell
   node index.js --group "Nome do Grupo" --days 10
   ```

3. **Baixar imagens entre duas datas específicas** (formato `YYYY-MM-DD`, inclusivo):
   ```powershell
   node index.js --group "Nome do Grupo" --from 2026-12-06 --to 2026-12-16
   ```

4. **Opções adicionais:**
   - `--limit 3000`: aumenta quantas mensagens recentes são buscadas no grupo (padrão: `1500`). Útil para grupos muito movimentados.
   - `--out "C:\caminho\pasta"`: define uma pasta personalizada para salvar as imagens (padrão: `./downloads/<grupo>_<periodo>`).

## Observações
- A sessão fica salva localmente na pasta `.wwebjs_auth`, então você não precisa escanear o QR Code toda vez.
- Caso o grupo tenha muitas mensagens nos últimos dias e o script avise que não alcançou a data inicial, rode novamente aumentando o `--limit`.
