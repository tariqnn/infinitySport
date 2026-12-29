export type Language = 'en' | 'ar';

const LATIN = /[a-z][a-z']*/gi;
const ARABIC = /[\u0621-\u064A]+/g;
/** Names of courts and packages, and words people say in either language: these tell nothing. */
const EITHER = /^(?:padel|basketball|volleyball|boxing|gymnastics|karate|academy|infinity|sports?|ac|jod|am|pm|x|ok|okay|yes|no|cliq|visa|boys|girls|men|women|kobes|little|summer|camp|u)$/i;
const ENGLISH = /^(?:hi|hello|hey|the|an?|is|are|was|were|do|does|did|has|have|had|can|could|will|would|shall|should|who|whose|what|which|when|where|why|how|and|or|for|to|of|in|on|at|by|with|from|not|i|you|he|she|it|we|they|me|my|your|his|her|our|their|them|this|that|there|book|show|give|tell|send|write|make|cancel|save|confirm|please|thanks?|today|tomorrow|tonight|still|all|any|much|many|free|paid|unpaid|open|find|list|player|players|booking|bookings|invoice|invoices)$/i;

/**
 * The language someone is using, or null when the words do not tell, such as a name, a number or "OK".
 * Names in the other alphabet do not count: "Book padel for سامي" is English, "احجز Basketball AC" is Arabic.
 */
export function languageIn(text: string): Language | null {
  const arabic = text.match(ARABIC)?.length ?? 0;
  const latin = (text.match(LATIN) ?? []).filter((word) => !EITHER.test(word));
  const english = latin.filter((word) => ENGLISH.test(word)).length;
  if (arabic) {
    const first = text.match(/[a-z']+|[\u0621-\u064A]+/i)?.[0] ?? '';
    return ENGLISH.test(first) || (/^[a-z]/i.test(first) && english > 1) || english > arabic ? 'en' : 'ar';
  }
  return english || latin.length > 2 ? 'en' : null;
}
