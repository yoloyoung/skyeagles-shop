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

export function escapeHtml(value: string): string {
  return value
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

export function resolveSocialUrl(rawSocial: string): string | null {
  const cleaned = rawSocial.trim();
  if (!cleaned) return null;
  if (/^https?:\/\//i.test(cleaned)) return cleaned;

  const igMatch = cleaned.match(/(?:inst|instagram)\s*[:\-]?\s*@?([a-zA-Z0-9._]{2,30})/i);
  if (igMatch) {
    return `https://www.instagram.com/${igMatch[1]}/`;
  }

  const handle = cleaned.replace(/^@+/, '').replace(/\s+/g, '');
  if (/^[a-zA-Z0-9_]{4,32}$/.test(handle)) {
    return `https://t.me/${handle}`;
  }
  if (/^[a-zA-Z0-9._]{2,30}$/.test(handle)) {
    return `https://www.instagram.com/${handle}/`;
  }
  return null;
}

export type OrderTelegramPayload = {
  htmlCaption: string;
  plainText: string;
  photoUrl?: string;
  replyMarkup?: Record<string, unknown>;
};

export async function deliverOrderMessage(chatId: string, payload: OrderTelegramPayload | string) {
  const normalized: OrderTelegramPayload =
    typeof payload === 'string'
      ? { htmlCaption: escapeHtml(payload), plainText: payload }
      : payload;

  const stored = await readStoredBotToken();
  const botToken = process.env['TELEGRAM_BOT_TOKEN']?.trim() || stored;
  const targetChatId = chatId.trim();

  if (botToken) {
    if (normalized.photoUrl && normalized.htmlCaption.length <= 1020) {
      const photoSent = await sendBotPhoto(
        botToken,
        targetChatId,
        normalized.photoUrl,
        normalized.htmlCaption,
        normalized.replyMarkup,
      );
      if (photoSent) return true;
    }

    const msgSent = await sendBotMessage(
      botToken,
      targetChatId,
      normalized.htmlCaption,
      normalized.replyMarkup,
    );
    if (msgSent) return true;
  } else {
    console.error('[Telegram] Missing TELEGRAM_BOT_TOKEN in .env and data/telegram.json');
  }

  const connectionKey = process.env['TELEGRAM_API_KEY']?.trim();
  const gatewayKey = process.env['LOVABLE_API_KEY']?.trim();
  if (connectionKey && gatewayKey) {
    return sendGateway(connectionKey, gatewayKey, targetChatId, normalized.plainText);
  }
  return false;
}

async function sendBotPhoto(
  token: string,
  chatId: string,
  photoUrl: string,
  caption: string,
  replyMarkup?: Record<string, unknown>,
) {
  try {
    const response = await fetch(`https://api.telegram.org/bot${token}/sendPhoto`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        chat_id: chatId,
        photo: photoUrl,
        caption,
        parse_mode: 'HTML',
        ...(replyMarkup ? { reply_markup: replyMarkup } : {}),
      }),
    });
    const result = (await response.json()) as { ok?: boolean; description?: string };
    if (response.ok && result.ok === true) return true;
    console.error('[Telegram] sendPhoto fallback to sendMessage:', result.description ?? result);
  } catch (err) {
    console.error('[Telegram] sendPhoto network error:', err);
  }
  return false;
}

async function sendBotMessage(
  token: string,
  chatId: string,
  text: string,
  replyMarkup?: Record<string, unknown>,
) {
  for (let attempt = 0; attempt < 2; attempt += 1) {
    try {
      const response = await fetch(`https://api.telegram.org/bot${token}/sendMessage`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          chat_id: chatId,
          text,
          parse_mode: 'HTML',
          disable_web_page_preview: true,
          ...(replyMarkup ? { reply_markup: replyMarkup } : {}),
        }),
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