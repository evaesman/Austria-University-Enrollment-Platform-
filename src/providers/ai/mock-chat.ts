import type { ChatContextData, ChatReplyInput, ChatReplyOutput } from "./types";

/**
 * Deterministic chat replies for the mock provider (no API key): answers "What's my next step?" and
 * "When is my deadline?" from the case context, and hands everything else to a person.
 */
const INTENTS = {
  nextStep: [/next step/i, /what (should|do) i do/i, /следующ\S* шаг/i, /что (мне )?(дальше )?делать/i, /наступн\S* крок/i, /що (мені )?(далі )?робити/i, /nächste[nr]? schritt/i, /was (soll|muss) ich (jetzt )?tun/i],
  deadline: [/deadline/i, /due date/i, /дедлайн/i, /срок/i, /термін/i, /кінцев\S* дат/i, /frist/i, /bis wann/i],
} as const;

export function detectIntent(text: string): "nextStep" | "deadline" | null {
  for (const [k, list] of Object.entries(INTENTS)) if (list.some((r) => r.test(text))) return k as "nextStep" | "deadline";
  return null;
}

/** DD.MM.YYYY: unambiguous in all four languages and recognised by the post-check. */
export function formatDate(iso: string) {
  const [y, m, d] = iso.slice(0, 10).split("-");
  return `${d}.${m}.${y}`;
}

const T = {
  en: {
    next: (title: string, due: string | null) => `Your next step: **${title}**${due ? ` (due ${due})` : ""}. You'll find the details in your checklist.`,
    none: "All the items on your checklist are done or with us for review. We'll let you know when something new comes up.",
    deadline: (title: string, due: string) => `Your nearest deadline is **${due}**: ${title}. Plan to finish a little earlier to leave room for corrections.`,
    noDeadline: "There's no deadline in your case yet. We'll add one as soon as it's known.",
  },
  de: {
    next: (title: string, due: string | null) => `Ihr nächster Schritt: **${title}**${due ? ` (fällig am ${due})` : ""}. Details finden Sie in Ihrer Checkliste.`,
    none: "Alle Punkte Ihrer Checkliste sind erledigt oder bei uns in Prüfung. Wir melden uns, sobald etwas Neues ansteht.",
    deadline: (title: string, due: string) => `Ihre nächste Frist ist der **${due}**: ${title}. Planen Sie etwas Puffer für Korrekturen ein.`,
    noDeadline: "In Ihrem Fall gibt es noch keine Frist. Wir tragen sie ein, sobald sie feststeht.",
  },
  ru: {
    next: (title: string, due: string | null) => `Ваш следующий шаг: **${title}**${due ? ` (срок ${due})` : ""}. Подробности в вашем чек-листе.`,
    none: "Все пункты чек-листа выполнены или у нас на проверке. Мы сообщим, когда появится что-то новое.",
    deadline: (title: string, due: string) => `Ближайший срок: **${due}**: ${title}. Лучше закончить чуть раньше, чтобы осталось время на исправления.`,
    noDeadline: "В вашем деле пока нет сроков. Мы добавим срок, как только он станет известен.",
  },
  uk: {
    next: (title: string, due: string | null) => `Ваш наступний крок: **${title}**${due ? ` (термін ${due})` : ""}. Подробиці у вашому чек-листі.`,
    none: "Усі пункти чек-листа виконані або в нас на перевірці. Ми повідомимо, коли з'явиться щось нове.",
    deadline: (title: string, due: string) => `Найближчий термін: **${due}**: ${title}. Краще завершити трохи раніше, щоб був час на виправлення.`,
    noDeadline: "У вашій справі ще немає термінів. Ми додамо термін, щойно він стане відомим.",
  },
};

const OPEN = ["TODO", "IN_PROGRESS", "BLOCKED"];

export function mockChatReply(input: ChatReplyInput): ChatReplyOutput {
  const t = T[(input.locale as keyof typeof T) in T ? (input.locale as keyof typeof T) : "en"];
  const ctx: ChatContextData = input.context;
  const intent = detectIntent(input.question);
  if (intent === "nextStep") {
    const item = ctx.checklist.find((i) => OPEN.includes(i.status));
    if (!item) return { reply: t.none, confidence: 0.85, usedSources: [], needsHuman: false, reason: "No open checklist items" };
    return {
      reply: t.next(item.title, item.dueAt ? formatDate(item.dueAt) : null),
      confidence: 0.9,
      usedSources: [item.sourceId],
      needsHuman: false,
      reason: "First open checklist item",
    };
  }
  if (intent === "deadline") {
    const today = new Date().toISOString().slice(0, 10);
    const d = [...ctx.deadlines].filter((x) => x.dueAt >= today).sort((a, b) => a.dueAt.localeCompare(b.dueAt))[0];
    if (!d) return { reply: t.noDeadline, confidence: 0.8, usedSources: [], needsHuman: false, reason: "No upcoming deadlines" };
    return { reply: t.deadline(d.title, formatDate(d.dueAt)), confidence: 0.9, usedSources: [d.sourceId], needsHuman: false, reason: "Nearest upcoming deadline" };
  }
  return { reply: "", confidence: 0.2, usedSources: [], needsHuman: true, reason: "The offline assistant only answers next-step and deadline questions" };
}
