/*
 * Supabase geeft per verzoek hooguit 1000 rijen terug (max_rows), ook als je
 * met `.limit(3000)` om meer vraagt, en zonder foutmelding. Op 15 december 2026
 * toonde het bord koude acquisitie daardoor 1000 van de 2137 leads.
 *
 * `alleRijen` vraagt in blokken tot een blok niet meer vol is. Geef het een
 * functie die het verzoek voor één bereik bouwt, met een vaste volgorde op een
 * unieke kolom (meestal `id`): anders kan een rij in twee blokken vallen of in
 * geen enkel.
 */

export const BLOK = 1000;

type Antwoord = { data: unknown; error: { code?: string; message: string } | null };

export async function alleRijen<T>(
  blok: (van: number, tot: number) => PromiseLike<Antwoord>,
  { max = 50_000 }: { max?: number } = {}
): Promise<{ rijen: T[]; fout: Antwoord["error"] }> {
  const rijen: T[] = [];
  for (let van = 0; van < max; van += BLOK) {
    const { data, error } = await blok(van, Math.min(van + BLOK, max) - 1);
    if (error) return { rijen, fout: error };
    const deel = (data as T[] | null) || [];
    rijen.push(...deel);
    if (deel.length < BLOK) break;
  }
  return { rijen, fout: null };
}
