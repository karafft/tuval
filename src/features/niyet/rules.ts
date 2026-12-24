import { commandSchema, IntentError, type Command } from './command';
import { recognizeExplicitNote, recognizeExplicitTodo, recognizeWidget, type Draft } from './create';
import { recognizeEdit, type EditContext } from './edit';
import { utterance } from './text';

const HELP =
  'Bunu anlayamadım. Örneğin "15 Ocak için geri sayım", "Ankara\'da hava", "liste: süt, ekmek" ya da "Not al: hocaya yaz" yazabilirsin.';

const unsupported = (message: string): Command => ({ action: 'unsupported', message });

function fromDraft(draft: Draft): Command {
  return 'spec' in draft ? { action: 'create', spec: draft.spec } : unsupported(draft.hint);
}

function interpret(text: string, ctx: EditContext): Command {
  const input = utterance(text);
  // Açıkça içerik veren kalıplar düzenleme fiillerinden önce gelir: "Not al: listeyi sil" bir nottur.
  const explicit = recognizeExplicitNote(input, ctx.now) ?? recognizeExplicitTodo(input, ctx.now);
  if (explicit) return fromDraft(explicit);

  const edit = recognizeEdit(input, ctx);
  if (edit) return edit;

  const draft = recognizeWidget(input, ctx.now);
  return draft ? fromDraft(draft) : unsupported(HELP);
}

export function interpretWithRules(text: string, ctx: EditContext): Command {
  const parsed = commandSchema.safeParse(interpret(text, ctx));
  return parsed.success ? parsed.data : unsupported('Bu değer kutunun sınırlarını aşıyor. Daha kısa ya da geçerli bir değer yaz.');
}

const SEPARATOR = /[,;]|\s+(?:ve|bir de)\s+/iu;

function createFrom(part: string, ctx: EditContext): Command | null {
  try {
    const command = interpretWithRules(part, ctx);
    return command.action === 'create' ? command : null;
  } catch (error) {
    // Parça birden çok kutuya uyan bir düzenlemeyse cümle bölünmez.
    if (error instanceof IntentError) return null;
    throw error;
  }
}

/** Her parçası tek başına yeni kutu veren cümle bölünür; ötekiler bütün olarak yorumlanır. */
export function interpretAllWithRules(text: string, ctx: EditContext): Command[] {
  const parts = text.split(SEPARATOR).map((part) => part.trim()).filter(Boolean);
  // Not ya da liste ile başlayan cümlede devamı içeriktir.
  const first = utterance(parts[0] ?? '');
  const isContent = recognizeExplicitNote(first, ctx.now) ?? recognizeExplicitTodo(first, ctx.now);
  const commands = parts.length > 1 && !isContent ? parts.map((part) => createFrom(part, ctx)) : [];
  return commands.length > 0 && commands.every((command) => command !== null)
    ? commands
    : [interpretWithRules(text, ctx)];
}
