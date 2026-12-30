import { randomUUID } from 'node:crypto';
import { NextRequest, NextResponse } from 'next/server';
import { prisma } from './db';
import { personKey, TEAM_MAX_PLAYERS, TEAM_SPORTS, toPeople, type Team, type TeamInput, type TeamMember } from './people';

/** The academy's own teams, and the list of everybody who was ever registered. */
class InputError extends Error {}
const fail = (error: string, status = 400) => NextResponse.json({ message: error }, { status });

let ready: Promise<void> | null = null;
/** Portal deployments do not run database migrations, so the table is made on first use. */
function table() {
  ready ??= prisma.$executeRawUnsafe(`
    CREATE TABLE IF NOT EXISTS "PortalTeam" (
      "id" TEXT PRIMARY KEY,
      "name" TEXT NOT NULL,
      "sport" TEXT NOT NULL,
      "ageGroup" TEXT NOT NULL DEFAULT '',
      "coachName" TEXT NOT NULL DEFAULT '',
      "notes" TEXT NOT NULL DEFAULT '',
      "members" JSONB NOT NULL DEFAULT '[]'::jsonb,
      "createdAt" TIMESTAMPTZ(3) NOT NULL DEFAULT NOW(),
      "updatedAt" TIMESTAMPTZ(3) NOT NULL DEFAULT NOW()
    );
  `).then(() => undefined).catch(async (error) => {
    ready = null;
    // Two first visits at the same moment: the other one has just made it.
    const [found] = await prisma.$queryRaw<Array<{ there: boolean }>>`SELECT to_regclass('"PortalTeam"') IS NOT NULL AS "there"`;
    if (!found?.there) throw error;
  });
  return ready;
}

function text(value: unknown, label: string, max: number, required = false) {
  const clean = typeof value === 'string' ? value.trim() : '';
  if (required && !clean) throw new InputError(`${label} is required.`);
  if (clean.length > max) throw new InputError(`${label} is too long.`);
  return clean;
}

function wholeNumber(value: unknown, label: string, max: number) {
  if (value === null || value === undefined || value === '') return null;
  const number = Number(value);
  if (!Number.isInteger(number) || number < 0 || number > max) throw new InputError(`${label} must be a whole number from 0 to ${max}.`);
  return number;
}

function readTeam(body: unknown): TeamInput {
  if (!body || typeof body !== 'object' || Array.isArray(body)) throw new InputError('The request was not valid.');
  const input = body as Record<string, unknown>;
  const sport = text(input.sport, 'Sport', 40, true);
  if (!(TEAM_SPORTS as readonly string[]).includes(sport)) throw new InputError('Sport is not valid.');
  if (!Array.isArray(input.members)) throw new InputError('The list of players was not valid.');
  if (input.members.length > TEAM_MAX_PLAYERS) throw new InputError(`A team can have at most ${TEAM_MAX_PLAYERS} players.`);
  const members = input.members.map((item): TeamMember => {
    const member = (item && typeof item === 'object' ? item : {}) as Record<string, unknown>;
    const name = text(member.name, 'Player name', 120, true);
    return { name, registrationId: text(member.registrationId, 'Registration', 60) || null, phone: text(member.phone, `${name}'s phone`, 40), age: wholeNumber(member.age, `${name}'s age`, 120), number: wholeNumber(member.number, `${name}'s shirt number`, 999), position: text(member.position, `${name}'s position`, 40) };
  });
  const people = new Set<string>(); const numbers = new Map<number, string>();
  for (const member of members) {
    const key = personKey(member.name, member.phone);
    if (people.has(key)) throw new InputError(`${member.name} is in the team twice.`);
    people.add(key);
    if (member.number === null) continue;
    const other = numbers.get(member.number);
    if (other) throw new InputError(`${other} and ${member.name} both have shirt number ${member.number}.`);
    numbers.set(member.number, member.name);
  }
  return { name: text(input.name, 'Team name', 80, true), sport, ageGroup: text(input.ageGroup, 'Age group', 40), coachName: text(input.coachName, 'Coach', 120), notes: text(input.notes, 'Notes', 1000), members };
}

/** Returns null when the path is not about teams or people. */
export async function handleTeams(method: 'GET' | 'POST' | 'PATCH' | 'DELETE', request: NextRequest, slug: string[]): Promise<NextResponse | null> {
  const [name, id, extra] = slug;
  if (extra) return null;
  if (name === 'people' && !id && method === 'GET') {
    return NextResponse.json(toPeople(await prisma.packageRegistration.findMany({
      select: { id: true, customerName: true, customerPhone: true, customerEmail: true, customerAge: true, packageName: true, status: true },
      orderBy: { createdAt: 'desc' },
    })));
  }
  if (name !== 'teams') return null;
  await table();
  try {
    if (method === 'GET' && !id) return NextResponse.json(await prisma.$queryRaw<Team[]>`SELECT * FROM "PortalTeam" ORDER BY "sport", "name"`);
    if (method === 'POST' && !id) {
      const team = readTeam(await request.json().catch(() => null));
      const [row] = await prisma.$queryRaw<Team[]>`
        INSERT INTO "PortalTeam" ("id", "name", "sport", "ageGroup", "coachName", "notes", "members")
        VALUES (${randomUUID()}, ${team.name}, ${team.sport}, ${team.ageGroup}, ${team.coachName}, ${team.notes}, ${JSON.stringify(team.members)}::jsonb) RETURNING *`;
      return NextResponse.json(row, { status: 201 });
    }
    if (method === 'PATCH' && id) {
      const body = await request.json().catch(() => null);
      const team = readTeam(body);
      const seen = new Date(String(body.updatedAt ?? ''));
      if (Number.isNaN(seen.getTime())) throw new InputError('The request was not valid.');
      const [row] = await prisma.$queryRaw<Team[]>`
        UPDATE "PortalTeam" SET "name" = ${team.name}, "sport" = ${team.sport}, "ageGroup" = ${team.ageGroup}, "coachName" = ${team.coachName}, "notes" = ${team.notes},
          "members" = ${JSON.stringify(team.members)}::jsonb, "updatedAt" = GREATEST(NOW(), "updatedAt" + INTERVAL '1 millisecond')
        WHERE "id" = ${id} AND "updatedAt" = ${seen} RETURNING *`;
      if (row) return NextResponse.json(row);
      const [there] = await prisma.$queryRaw<Array<{ id: string }>>`SELECT "id" FROM "PortalTeam" WHERE "id" = ${id}`;
      return there ? fail('Somebody else changed this team just now. Close this window and open the team again.', 409) : fail('This team was not found.', 404);
    }
    if (method === 'DELETE' && id) {
      const gone = await prisma.$executeRaw`DELETE FROM "PortalTeam" WHERE "id" = ${id}`;
      return gone ? NextResponse.json({ success: true }) : fail('This team was not found.', 404);
    }
  } catch (error) {
    if (error instanceof InputError) return fail(error.message);
    throw error;
  }
  return null;
}
