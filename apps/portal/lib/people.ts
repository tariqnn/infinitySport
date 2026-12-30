/** One child in any number of packages. Brothers and sisters often share a parent's phone, so the name counts too. */
export type Person = {
  key: string;
  name: string;
  phone: string;
  email: string | null;
  age: number | null;
  /** The newest registration of this person. */
  registrationId: string;
  registrationIds: string[];
  packages: string[];
};

type Row = { id: string; customerName: string; customerPhone: string; customerEmail?: string | null; customerAge?: number | null; packageName: string; status: string };

/** Small spelling differences that are the same name, in English and Arabic. */
export const plainText = (value: string) => value.normalize('NFKC').toLowerCase().replace(/[\u064B-\u0652\u0640]/g, '').replace(/[أإآ]/g, 'ا').replace(/ة/g, 'ه').replace(/ى/g, 'ي').replace(/\s+/g, ' ').trim();
/** 0791234567, +962 79 123 4567 and 00962791234567 are one number. */
export const plainPhone = (value: string) => { const digits = value.replace(/\D/g, ''); return digits.length >= 9 ? digits.slice(-9) : digits || value.trim(); };
export const personKey = (name: string, phone: string) => `${plainText(name)}|${plainPhone(phone)}`;

/** Newest registration first, so the newest phone, email and age are kept. */
export function toPeople(rows: Row[]): Person[] {
  const people = new Map<string, Person>();
  for (const row of rows) {
    const key = personKey(row.customerName, row.customerPhone);
    const person = people.get(key) ?? { key, name: row.customerName.trim(), phone: row.customerPhone.trim(), email: null, age: null, registrationId: row.id, registrationIds: [], packages: [] };
    person.email ??= row.customerEmail || null;
    person.age ??= row.customerAge ?? null;
    person.registrationIds.push(row.id);
    if (row.status !== 'CANCELLED' && !person.packages.includes(row.packageName)) person.packages.push(row.packageName);
    people.set(key, person);
  }
  return Array.from(people.values()).sort((left, right) => left.name.localeCompare(right.name));
}

export function searchPeople(people: Person[], search: string): Person[] {
  const words = plainText(search).split(' ').filter(Boolean);
  if (!words.length) return people;
  const digits = search.replace(/\D/g, '');
  return people.filter((person) => {
    const text = plainText(`${person.name} ${person.email ?? ''} ${person.packages.join(' ')}`);
    return words.every((word) => text.includes(word)) || (digits.length >= 3 && person.phone.replace(/\D/g, '').includes(digits.replace(/^(00962|962|0)/, '')));
  });
}

/** Always on offer, also when the package list does not hold them. */
export const SUMMER_CAMPS = ['Basketball Summer Camp', 'Volleyball Summer Camp', 'Warriors Assistant Coach 1-Week Summer Camp'] as const;

/* Teams */
export const TEAM_SPORTS = ['Basketball', 'Volleyball', 'Gymnastics', 'Football', 'Padel', 'Other'] as const;
export const TEAM_MAX_PLAYERS = 60;
export type TeamMember = { registrationId: string | null; name: string; phone: string; age: number | null; number: number | null; position: string };
export type Team = { id: string; name: string; sport: string; ageGroup: string; coachName: string; notes: string; members: TeamMember[]; createdAt: string; updatedAt: string };
export type TeamInput = Omit<Team, 'id' | 'createdAt' | 'updatedAt'>;

/** The person behind a team member: by registration first, then by name and phone. */
export function findPerson(people: Person[], member: TeamMember): Person | undefined {
  return (member.registrationId ? people.find((person) => person.registrationIds.includes(member.registrationId!)) : undefined)
    ?? people.find((person) => person.key === personKey(member.name, member.phone));
}
