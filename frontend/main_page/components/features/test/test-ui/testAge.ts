export function ageFromBirthday(birthday: string | null | undefined): number | null {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(birthday ?? "");
  if (!match) return null;
  const [, yearText, monthText, dayText] = match;
  const year = Number(yearText);
  const month = Number(monthText);
  const day = Number(dayText);
  const birthDate = new Date(year, month - 1, day);
  if (birthDate.getFullYear() !== year || birthDate.getMonth() + 1 !== month || birthDate.getDate() !== day) {
    return null;
  }
  const today = new Date();
  const birthdayHasPassed =
    today.getMonth() + 1 > month || (today.getMonth() + 1 === month && today.getDate() >= day);
  return today.getFullYear() - year - Number(!birthdayHasPassed);
}

export function scoringAgeBand(age: number | null, minimums: readonly number[]) {
  if (age === null || age < minimums[0]) return undefined;
  const index = minimums.findLastIndex(minimum => age >= minimum);
  const next = minimums[index + 1];
  const label = String(minimums[index]) + (next === undefined ? "+" : "\u2013" + (next - 1));
  return { index, label };
}
