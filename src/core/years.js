// KCSE for year Y is sat in Nov of Y and released in January of Y+1, so on any
// date the most recent released exam is last calendar year. The exam year is
// always chosen explicitly and passed around — never derived at save time.

export const latestReleasedExamYear = (now = new Date()) => now.getFullYear() - 1;

/** Years to offer in the switcher: known years ∪ the latest four, newest first. */
export function yearOptions(knownYears = [], now = new Date()) {
  const latest = latestReleasedExamYear(now);
  const set = new Set(knownYears.map(Number).filter((y) => y > 2000 && y <= latest + 1));
  for (let y = latest; y > latest - 4; y--) set.add(y);
  return [...set].sort((a, b) => b - a);
}

export const releaseLabel = (year) => `KCSE ${year} (released Jan ${Number(year) + 1})`;
