import type { Match, SkillResult } from '../shared/types.ts';
import { IMPLIES, SKILLS } from './skills.ts';

const NICE_TO_HAVE = /nice[\s-]to[\s-]have|preferred|preferably|bonus|desirable|advantageous|\ba plus\b|good to have|ideally/i;
const REQUIRED_HEADING = /require|must|qualif|essential|responsib|what you|you will|you have|about you|skills|experience/i;
/** Sections that describe the employer, where a word like "logistics" isn't a skill being asked for. */
const BACKGROUND_HEADING = /about (?:us|our|the (?:company|role|job|team|position))|who we are|we offer|benefits|perks|equal opportunit/i;

/** Skills the text mentions outright. */
function mentioned(text: string): string[] {
  return SKILLS.filter(({ pattern }) => text.search(pattern) !== -1).map((s) => s.name);
}

/** Groups of interchangeable skills in a sentence: "Power BI or Tableau", "AWS, Azure or GCP". */
function alternativesIn(sentence: string): string[][] {
  const spots = SKILLS.flatMap(({ name, pattern }) =>
    [...sentence.matchAll(pattern)].map((m) => ({ name, start: m.index, end: m.index + m[0].length })),
  ).sort((a, b) => a.start - b.start);

  const groups: string[][] = [];
  let run: string[] = [];
  let hasOr = false;
  const finish = () => {
    // In "Python, Django or Flask", Python is the base the others build on, not a substitute for them.
    if (hasOr) groups.push(run.filter((name) => !run.some((other) => IMPLIES[other]?.includes(name))));
    run = [];
    hasOr = false;
  };
  spots.forEach((spot, i) => {
    const gap = i ? sentence.slice(spots[i - 1].end, spot.start) : '';
    // Only commas and "or" may sit between alternatives; "and" or other words end the run.
    if (i && !/^\s*(?:,\s*)?(?:or\s+)?$/i.test(gap)) finish();
    else if (/\bor\b/i.test(gap)) hasOr = true;
    run.push(spot.name);
  });
  finish();
  return groups;
}

/** Skills a CV shows, including ones implied by others (Django shows Python). */
export function cvSkills(text: string): string[] {
  const found = new Set(mentioned(text));
  for (const name of [...found]) for (const implied of IMPLIES[name] ?? []) found.add(implied);
  return [...found];
}

/** Skills a job description asks for, and whether each is required or nice to have. */
export function jobSkills(description: string): SkillResult[] {
  const skills = scan(description, true);
  // Some postings put everything under "About the role".
  return skills.length ? skills : scan(description, false);
}

function scan(description: string, skipBackground: boolean): SkillResult[] {
  const found = new Map<string, SkillResult>();
  let niceSection = false;
  let background = false;

  for (const raw of description.split(/\r?\n/)) {
    const line = raw.trim();
    if (!line) continue;
    const isBullet = /^[-*•·▪◦]/.test(line);
    const isHeading = !isBullet && line.length < 60 && (/:$/.test(line) || (!/[.,;]/.test(line) && !mentioned(line).length));
    if (isHeading) {
      if (BACKGROUND_HEADING.test(line)) background = true;
      else if (NICE_TO_HAVE.test(line)) [niceSection, background] = [true, false];
      else if (REQUIRED_HEADING.test(line)) [niceSection, background] = [false, false];
    }
    if (background && skipBackground) continue;

    // Judge sentence by sentence so "Docker is a plus" doesn't soften the rest of its paragraph.
    for (const sentence of line.split(/(?<=[.!?;])\s+/)) {
      const required = !niceSection && !NICE_TO_HAVE.test(sentence);
      const groups = alternativesIn(sentence);
      for (const name of mentioned(sentence)) {
        const existing = found.get(name);
        const alternatives = groups.find((g) => g.length > 1 && g.includes(name))?.filter((n) => n !== name);
        // Asked for on its own somewhere, so a substitute no longer covers it.
        if (existing && !alternatives) delete existing.alternatives;
        if (!existing || (required && !existing.required)) {
          const context = sentence.replace(/^[-*•·▪◦]\s*/, '');
          found.set(name, {
            name,
            required,
            ...(alternatives && (!existing || existing.alternatives) && { alternatives }),
            context: context.length > 180 ? `${context.slice(0, 177)}…` : context,
          });
        }
      }
    }
  }
  return [...found.values()].sort((a, b) => Number(b.required) - Number(a.required));
}

export function compare(cvText: string, description: string): Match {
  const has = new Set(cvSkills(cvText));
  const wanted = jobSkills(description);
  const matched = wanted.filter((s) => has.has(s.name));
  const missing = wanted.filter((s) => !has.has(s.name) && !s.alternatives?.some((a) => has.has(a)));
  const weight = (skills: SkillResult[]) => skills.reduce((sum, s) => sum + (s.required ? 2 : 1), 0);
  const total = weight(matched) + weight(missing);
  return { matched, missing, score: total ? Math.round((weight(matched) / total) * 100) : 0 };
}
