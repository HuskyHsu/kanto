export function getGenderSymbol(gender: number): string {
  return gender === 0 ? '♂' : gender === 1 ? '♀' : '';
}
