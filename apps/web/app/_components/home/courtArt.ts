export type Kind = "full" | "half" | "hall" | "padel" | "volley";

export const kindOf = (one: { id: string; name: string }): Kind => {
  const name = `${one.id} ${one.name}`.toLowerCase();
  return name.includes("3x3") ? "half" : name.includes("padel") ? "padel" : name.includes("5x5") || name.includes("basket") ? "full" : name.includes("volley") ? "volley" : "hall";
};
export const PHOTO: Partial<Record<Kind, string>> = { full: "/home-app-court-5x5.webp", half: "/home-app-court-3x3.webp", padel: "/home-app-court-padel.webp", volley: "/home-app-court-volleyball.webp" };

/** The real markings of each floor, 1000 by 560. */
export const LINES: Record<Kind, string[]> = {
  full: ["M20 20H980V540H20Z", "M500 20V540", "M435 280a65 65 0 1 0 130 0a65 65 0 1 0-130 0", "M20 195H215V365H20", "M215 215a65 65 0 0 1 0 130", "M20 50H125A245 245 0 0 1 125 510H20", "M980 195H785V365H980", "M785 215a65 65 0 0 0 0 130", "M980 50H875A245 245 0 0 0 875 510H980", "M62 280a14 14 0 1 0 28 0a14 14 0 1 0-28 0", "M910 280a14 14 0 1 0 28 0a14 14 0 1 0-28 0"],
  half: ["M180 20H820V540H180Z", "M400 20V250H600V20", "M420 250a80 80 0 0 0 160 0", "M225 20V130A290 290 0 0 0 775 130V20", "M450 20V60A50 50 0 0 0 550 60V20", "M484 72a16 16 0 1 0 32 0a16 16 0 1 0-32 0"],
  hall: ["M120 20H880V540H120Z", "M120 150H880M120 280H880M120 410H880", "M310 20V540M500 20V540M690 20V540"],
  padel: ["M110 60H890V500H110Z", "M500 30V530", "M270 60V500M730 60V500", "M270 280H730", "M95 45H905V515H95Z"],
  volley: ["M110 70H890V490H110Z", "M500 40V520", "M370 70V490M630 70V490", "M110 70H60M110 490H60M890 70H940M890 490H940"],
};
