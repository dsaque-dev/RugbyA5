import {
  FERIA_RULES, OPEN_RULES, FORMAT_TEMPLATES, generateFeria16,
  type CategoryCode, type Program, type RuleSet,
} from '@rugby-a5/rules';

export interface FormatChoice {
  key: string;
  label: string;
  teams: number;
  fields: number;
  feria: boolean;
  confirmed: boolean;
  note?: string;
}

const FERIA_16: FormatChoice = {
  key: 'feria-16',
  label: 'Féria 16 équipes : 4 poules de 4 sur 4 terrains, puis classement par niveau',
  teams: 16,
  fields: 4,
  feria: true,
  confirmed: false,
  note: 'Programme proposé par l\'application, à confirmer avec la ligue.',
};

export const FORMATS: FormatChoice[] = [
  ...FORMAT_TEMPLATES.map((t) => ({
    key: t.key,
    label: t.label,
    teams: t.teams,
    fields: t.fields,
    feria: t.key.startsWith('feria'),
    confirmed: t.confirmed,
    ...(t.note ? { note: t.note } : {}),
  })),
  FERIA_16,
];

export function programFor(key: string): Program {
  if (key === 'feria-16') return generateFeria16();
  const t = FORMAT_TEMPLATES.find((x) => x.key === key);
  if (!t) throw new Error(`Format inconnu : ${key}`);
  return t.program;
}

export function rulesFor(key: string): RuleSet {
  return key.startsWith('feria') ? FERIA_RULES : OPEN_RULES;
}

export const CATEGORY_LABELS: Record<CategoryCode, string> = {
  OPEN_M: 'Open masculin',
  P35: 'Masculin +35',
  MIXTE: 'Mixte',
  M35: 'Mixte +35',
  OPEN_F: 'Open féminin',
};

export function formatTime(minutes: number): string {
  const h = Math.floor(minutes / 60);
  const m = minutes % 60;
  return `${h}h${String(m).padStart(2, '0')}`;
}
