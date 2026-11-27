export const DEFAULT_TELEGRAM_CHAT_ID = '7883547807';

const settingsFile = () => `${process.cwd().replace(/\\/g, '/')}/data/telegram.json`;

export async function readStoredBotToken(): Promise<string | undefined> {
  try {
    const { readFile } = await import('node:fs/promises');
    const raw = JSON.parse(await readFile(settingsFile(), 'utf8')) as { botToken?: string };
    const token = raw.botToken?.trim();
    return token || undefined;
  } catch {
    return undefined;
  }
}

export async function writeStoredBotToken(botToken: string) {
  const { mkdir, writeFile } = await import('node:fs/promises');
  const file = settingsFile();
  await mkdir(file.slice(0, file.lastIndexOf('/')), { recursive: true });
  await writeFile(file, JSON.stringify({ botToken: botToken.trim() }), 'utf8');
}

export async function telegramTokenConfigured() {
  const stored = await readStoredBotToken();
  return Boolean(
    process.env['TELEGRAM_BOT_TOKEN']?.trim() ||
      stored ||
      (process.env['TELEGRAM_API_KEY']?.trim() && process.env['LOVABLE_API_KEY']?.trim()),
  );
}

export async function deliverOrderMessage(chatId: string, text: string) {
  const stored = await readStoredBotToken();
  const botToken = process.env['TELEGRAM_BOT_TOKEN']?.trim() || stored;
  if (botToken) {
    const sent = await sendBotApi(botToken, chatId.trim(), text);
    if (sent) return true;
  } else {
    console.error('[Telegram] Missing TELEGRAM_BOT_TOKEN in .env and data/telegram.json');
  }

  const connectionKey = process.env['TELEGRAM_API_KEY']?.trim();
  const gatewayKey = process.env['LOVABLE_API_KEY']?.trim();
  if (connectionKey && gatewayKey) {
    return sendGateway(connectionKey, gatewayKey, chatId.trim(), text);
  }
  return false;
}

async function sendBotApi(token: string, chatId: string, text: string) {
  for (let attempt = 0; attempt < 2; attempt += 1) {
    try {
      const response = await fetch(`https://api.telegram.org/bot${token}/sendMessage`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ chat_id: chatId, text }),
      });
      const result = (await response.json()) as { ok?: boolean; description?: string };
      if (response.ok && result.ok === true) return true;
      console.error('[Telegram] Bot API error:', response.status, result.description ?? result);
    } catch (err) {
      console.error('[Telegram] Network error:', err);
    }
  }
  return false;
}

async function sendGateway(
  connectionKey: string,
  gatewayKey: string,
  chatId: string,
  text: string,
) {
  try {
    const response = await fetch('https://connector-gateway.lovable.dev/telegram/sendMessage', {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${gatewayKey}`,
        'X-Connection-Api-Key': connectionKey,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({ chat_id: chatId, text }),
    });
    if (!response.ok) {
      console.error('[Telegram] Gateway delivery failed:', response.status);
      return false;
    }
    const result = (await response.json()) as { ok?: boolean };
    return result.ok === true;
  } catch (err) {
    console.error('[Telegram] Gateway unavailable:', err);
    return false;
  }
}