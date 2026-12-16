const fs = require('fs');
const path = require('path');
const qrcode = require('qrcode-terminal');
const { Client, LocalAuth } = require('whatsapp-web.js');

const MIME_EXTENSIONS = {
  'image/jpeg': 'jpg',
  'image/jpg': 'jpg',
  'image/png': 'png',
  'image/webp': 'webp',
  'image/gif': 'gif',
  'image/bmp': 'bmp',
  'image/tiff': 'tiff',
};

function printHelp() {
  console.log(`
Uso:
  node index.js --list
  node index.js --group "Nome do Grupo" [--days 7] [--limit 1500] [--out ./downloads]
  node index.js --group "Nome do Grupo" --from 2026-12-06 --to 2026-12-16

Opcoes:
  --group <nome>     Nome (ou parte do nome) do grupo do WhatsApp
  --days <n>         Baixa imagens dos ultimos N dias (padrao: 7, se --from nao for usado)
  --from <YYYY-MM-DD> Data inicial (inclusiva)
  --to <YYYY-MM-DD>   Data final (inclusiva; padrao: hoje)
  --limit <n>        Quantidade maxima de mensagens recentes para buscar (padrao: 1500)
  --out <pasta>      Pasta de destino (padrao: ./downloads/<grupo>_<periodo>)
  --list             Lista todos os grupos disponiveis e sai
  --help             Mostra esta ajuda
`);
}

function parseArgs(argv) {
  const args = {};
  for (let i = 0; i < argv.length; i++) {
    const token = argv[i];
    if (!token.startsWith('--')) continue;
    const key = token.slice(2);
    if (key === 'list' || key === 'help') {
      args[key] = true;
      continue;
    }
    const next = argv[i + 1];
    if (next && !next.startsWith('--')) {
      args[key] = next;
      i++;
    } else {
      args[key] = true;
    }
  }
  return args;
}

function parseLocalDate(dateStr, endOfDay = false) {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(String(dateStr).trim());
  if (!match) {
    throw new Error(`Data invalida "${dateStr}". Use o formato YYYY-MM-DD.`);
  }
  const year = Number(match[1]);
  const month = Number(match[2]) - 1;
  const day = Number(match[3]);
  const date = endOfDay
    ? new Date(year, month, day, 23, 59, 59, 999)
    : new Date(year, month, day, 0, 0, 0, 0);

  if (
    date.getFullYear() !== year ||
    date.getMonth() !== month ||
    date.getDate() !== day
  ) {
    throw new Error(`Data inexistente "${dateStr}".`);
  }
  return date;
}

function formatDateYMD(date) {
  const pad = (n) => String(n).padStart(2, '0');
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`;
}

function formatTimestampForFile(date) {
  const pad = (n) => String(n).padStart(2, '0');
  return (
    `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}` +
    `_${pad(date.getHours())}-${pad(date.getMinutes())}-${pad(date.getSeconds())}`
  );
}

function sanitizeFilename(name) {
  return name
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^a-zA-Z0-9_-]+/g, '_')
    .replace(/^_+|_+$/g, '')
    .toLowerCase();
}

function resolveDateRange(args) {
  const now = new Date();

  if (args.days !== undefined) {
    const days = Number(args.days);
    if (!Number.isFinite(days) || days <= 0) {
      throw new Error('O parametro --days deve ser um numero maior que zero.');
    }
    const fromDate = new Date(now.getTime() - days * 24 * 60 * 60 * 1000);
    return { fromDate, toDate: now };
  }

  if (args.from !== undefined) {
    const fromDate = parseLocalDate(args.from, false);
    const toDate = args.to ? parseLocalDate(args.to, true) : now;
    if (fromDate > toDate) {
      throw new Error('A data inicial (--from) nao pode ser maior que a data final (--to).');
    }
    return { fromDate, toDate };
  }

  const defaultDays = 7;
  const fromDate = new Date(now.getTime() - defaultDays * 24 * 60 * 60 * 1000);
  return { fromDate, toDate: now };
}

function getExtensionFromMime(mimetype) {
  if (!mimetype) return 'jpg';
  const clean = mimetype.split(';')[0].trim().toLowerCase();
  if (MIME_EXTENSIONS[clean]) return MIME_EXTENSIONS[clean];
  const parts = clean.split('/');
  return parts[1] ? parts[1].replace(/[^a-z0-9]/g, '') : 'jpg';
}

function sleep(ms) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

function findTargetGroup(groups, query) {
  const normalizedQuery = query.trim().toLowerCase();
  const exact = groups.filter((g) => g.name.trim().toLowerCase() === normalizedQuery);
  if (exact.length === 1) return { group: exact[0] };

  const partial = groups.filter((g) => g.name.toLowerCase().includes(normalizedQuery));
  if (partial.length === 1) return { group: partial[0] };
  if (partial.length > 1) return { ambiguous: partial };
  return { notFound: true };
}

function findBrowserExecutable() {
  if (process.env.PUPPETEER_EXECUTABLE_PATH && fs.existsSync(process.env.PUPPETEER_EXECUTABLE_PATH)) {
    return process.env.PUPPETEER_EXECUTABLE_PATH;
  }
  const candidates = [
    'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe',
    'C:\\Program Files (x86)\\Google\\Chrome\\Application\\chrome.exe',
    'C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe',
    'C:\\Program Files\\Microsoft\\Edge\\Application\\msedge.exe',
  ];
  return candidates.find((p) => fs.existsSync(p));
}

async function main() {
  const args = parseArgs(process.argv.slice(2));
  if (args.help) {
    printHelp();
    return;
  }

  const limit = args.limit !== undefined ? Number(args.limit) : 1500;
  if (!Number.isFinite(limit) || limit <= 0) {
    throw new Error('O parametro --limit deve ser um numero maior que zero.');
  }

  const { fromDate, toDate } = resolveDateRange(args);
  const executablePath = findBrowserExecutable();

  console.log('Iniciando cliente do WhatsApp Web...');
  const client = new Client({
    authStrategy: new LocalAuth(),
    puppeteer: {
      headless: true,
      protocolTimeout: 600000,
      ...(executablePath ? { executablePath } : {}),
      args: ['--no-sandbox', '--disable-setuid-sandbox'],
    },
  });

  client.on('qr', (qr) => {
    console.log('\nEscaneie o QR Code abaixo no seu WhatsApp (Aparelhos conectados):\n');
    qrcode.generate(qr, { small: true });
  });

  client.on('authenticated', () => {
    console.log('Sessao autenticada!');
  });

  client.on('auth_failure', (msg) => {
    console.error('Falha na autenticacao:', msg);
  });

  client.on('ready', async () => {
    try {
      console.log('WhatsApp conectado. Aguardando sincronizacao e carregando grupos...');
      await sleep(3000);
      const chats = await client.getChats();
      const groups = chats
        .filter((chat) => chat.isGroup)
        .sort((a, b) => a.name.localeCompare(b.name));

      if (args.list || !args.group) {
        console.log(`\nGrupos encontrados (${groups.length}):`);
        groups.forEach((g, idx) => {
          console.log(`  ${idx + 1}. ${g.name}`);
        });
        if (!args.list) {
          console.log('\nPasse --group "Nome do Grupo" para baixar as imagens.');
        }
        await client.destroy();
        return;
      }

      const match = findTargetGroup(groups, String(args.group));
      if (match.notFound) {
        console.error(`\nNenhum grupo encontrado contendo "${args.group}".`);
        console.log('Grupos disponiveis:');
        groups.forEach((g) => console.log(`  - ${g.name}`));
        await client.destroy();
        process.exitCode = 1;
        return;
      }

      if (match.ambiguous) {
        console.error(`\nMais de um grupo corresponde a "${args.group}". Seja mais especifico:`);
        match.ambiguous.forEach((g) => console.log(`  - ${g.name}`));
        await client.destroy();
        process.exitCode = 1;
        return;
      }

      const targetGroup = match.group;
      console.log(`\nGrupo selecionado: "${targetGroup.name}"`);
      console.log(`Periodo: ${fromDate.toLocaleString()} ate ${toDate.toLocaleString()}`);
      console.log(`Buscando ate ${limit} mensagens recentes...`);

      const messages = await targetGroup.fetchMessages({ limit });
      console.log(`${messages.length} mensagens carregadas.`);

      if (messages.length > 0) {
        const oldestMs = messages[0].timestamp * 1000;
        if (oldestMs > fromDate.getTime() && messages.length >= limit) {
          console.warn(
            `\nAviso: a mensagem mais antiga carregada e de ${new Date(oldestMs).toLocaleString()}, ` +
              `que ainda e mais recente que o inicio do periodo. Aumente --limit (ex: --limit 4000) se precisar voltar mais.`
          );
        }
      }

      const fromMs = fromDate.getTime();
      const toMs = toDate.getTime();
      const imageMessages = messages.filter((msg) => {
        const msgMs = msg.timestamp * 1000;
        return msgMs >= fromMs && msgMs <= toMs && msg.hasMedia && msg.type === 'image';
      });

      console.log(`Imagens encontradas no periodo: ${imageMessages.length}`);
      if (imageMessages.length === 0) {
        await client.destroy();
        return;
      }

      const defaultFolderName = `${sanitizeFilename(targetGroup.name) || 'grupo'}_${formatDateYMD(fromDate)}_a_${formatDateYMD(toDate)}`;
      const outDir = path.resolve(args.out ? String(args.out) : path.join('downloads', defaultFolderName));
      fs.mkdirSync(outDir, { recursive: true });

      let saved = 0;
      let failed = 0;

      for (let i = 0; i < imageMessages.length; i++) {
        const msg = imageMessages[i];
        try {
          const media = await msg.downloadMedia();
          if (!media || !media.data) {
            failed++;
            console.warn(`[${i + 1}/${imageMessages.length}] Midia indisponivel para download.`);
            continue;
          }

          const ext = getExtensionFromMime(media.mimetype);
          const msgDate = new Date(msg.timestamp * 1000);
          const seq = String(i + 1).padStart(4, '0');
          const fileName = `${formatTimestampForFile(msgDate)}_${seq}.${ext}`;
          const filePath = path.join(outDir, fileName);

          fs.writeFileSync(filePath, Buffer.from(media.data, 'base64'));
          saved++;
          console.log(`[${i + 1}/${imageMessages.length}] Salvo: ${fileName}`);
        } catch (err) {
          failed++;
          console.warn(`[${i + 1}/${imageMessages.length}] Erro ao baixar imagem: ${err.message}`);
        }

        await sleep(300);
      }

      console.log(`\nConcluido! ${saved} imagens salvas em: ${outDir}`);
      if (failed > 0) {
        console.log(`Falhas/indisponiveis: ${failed}`);
      }

      await client.destroy();
    } catch (err) {
      console.error('Erro durante a execucao:', err);
      await client.destroy();
      process.exitCode = 1;
    }
  });

  await client.initialize();
}

main().catch((err) => {
  console.error('Erro:', err.message);
  process.exit(1);
});
