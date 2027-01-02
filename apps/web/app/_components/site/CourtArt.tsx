import { LINES, kindOf } from "../home/courtArt";

/** The floor of one court with its real lines. */
export function CourtArt({ court }: { court: { id: string; name: string } }) {
  const kind = kindOf(court);
  return (
    <svg viewBox="0 0 1000 560" data-kind={kind} aria-hidden="true">
      <rect width="1000" height="560" className="ih-wood" />
      {LINES[kind].map((d) => <path key={d} d={d} pathLength={1} />)}
    </svg>
  );
}
