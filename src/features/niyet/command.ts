import { z } from 'zod';
import { GRID_COLUMNS, MAX_HEIGHT, MIN_WIDTH, widgetSpecSchema, type PlacedWidget } from '../kutular/schema';

const targetId = z.string().min(1);
const size = z.strictObject({
  w: z.int().min(MIN_WIDTH).max(GRID_COLUMNS),
  h: z.int().min(1).max(MAX_HEIGHT),
});

export const commandSchema = z.discriminatedUnion('action', [
  z.strictObject({ action: z.literal('create'), spec: widgetSpecSchema, size: size.optional() }),
  z.strictObject({ action: z.literal('update'), targetId, spec: widgetSpecSchema }),
  z.strictObject({ action: z.literal('resize'), targetId, direction: z.enum(['bigger', 'smaller']) }),
  z.strictObject({ action: z.literal('move'), targetId, direction: z.enum(['left', 'right', 'up', 'down']) }),
  z.strictObject({ action: z.literal('delete'), targetId }),
  z.strictObject({ action: z.literal('unsupported'), message: z.string().trim().min(1).max(500) }),
]);

export type Command = z.infer<typeof commandSchema>;

export type IntentErrorCode = 'auth' | 'quota' | 'timeout' | 'network' | 'server' | 'rejected' | 'invalid-output' | 'ambiguous';

const ERROR_MESSAGES: Record<IntentErrorCode, string> = {
  auth: 'Gemini anahtarı kabul edilmedi. Anahtarını kontrol et.',
  quota: 'Gemini kullanım sınırına ulaşıldı. Biraz bekleyip tekrar dene.',
  timeout: 'Gemini zamanında yanıt vermedi.',
  network: 'Gemini\'ye ulaşılamadı. İnternet bağlantını kontrol et.',
  server: 'Gemini şu anda yoğun. Biraz sonra tekrar dene.',
  rejected: 'Gemini bu isteği kabul etmedi.',
  'invalid-output': 'Gelen yanıt anlaşılamadı. Cümleni biraz daha açık yazıp tekrar dene.',
  ambiguous: 'Birden fazla kutu uyuyor. Kutunun adını yaz ya da menüsünden "İyileştir"i seç.',
};

export class IntentError extends Error {
  override readonly name = 'IntentError';
  readonly code: IntentErrorCode;

  constructor(code: IntentErrorCode) {
    super(ERROR_MESSAGES[code]);
    this.code = code;
  }
}

export function validateCommand(raw: unknown, widgets: PlacedWidget[]): Command {
  const parsed = commandSchema.safeParse(raw);
  if (!parsed.success) throw new IntentError('invalid-output');

  const command = parsed.data;
  if (!('targetId' in command)) return command;

  const target = widgets.find((widget) => widget.id === command.targetId);
  if (!target || (command.action === 'update' && command.spec.type !== target.spec.type)) {
    throw new IntentError('invalid-output');
  }
  return command;
}

export const MAX_COMMANDS = 8;
const commandList = z.strictObject({ commands: z.array(z.unknown()).min(1).max(MAX_COMMANDS) });

/** `{ commands: [...] }` ya da tek çıplak komut. Biri bozuksa hepsi reddedilir. */
export function validateCommands(raw: unknown, widgets: PlacedWidget[]): Command[] {
  const list = commandList.safeParse(raw);
  return (list.success ? list.data.commands : [raw]).map((command) => validateCommand(command, widgets));
}
