import { renderContract, usedKeys, type RenderResult } from '../contracts/render.js';
import { renderContractPdfWithBoxes } from '../contracts/pdf.js';
import type { ContractLang } from '../contracts/values.js';
import type { Placement } from '../esign/placements.js';

/**
 * Əmək müqaviləsi "Mətni yaz" (text mode of the send dialog): staff write / edit the contract text (prefilled from the
 * LABOUR ContractTemplate) instead of uploading a PDF. On send the placeholders are filled from the case
 * ({{triad.name}}, {{client.fullName}}, {{client.passportNumber}} … — lib/contracts/render.ts), the text is rendered to
 * a PDF (DejaVu Sans, lib/contracts/pdf.ts) and the two signature places (Triad Vision left, the client right) are put
 * on the signature lines at the end automatically. Extra PDFs staff add are merged into the same request (merge.ts).
 *
 * Text format (a small Markdown subset): "# " title, "## " / "### " headings, "- " / "* " / "+ " bullets, "1. "
 * numbered lines, blank line = new paragraph, **bold** / __bold__ markers are dropped; "//" lines are editor notes.
 */

export const MAX_TEXT_LENGTH = 100_000;

/** Fallback when no active LABOUR template exists (the owner's template replaces it in Admin › Contract templates). */
export const DEFAULT_LABOUR_TEXT = `# Əmək müqaviləsi

Bir tərəfdən
{{triad.name}}, {{triad.address}}
– bundan sonra «Triad Vision» –

digər tərəfdən
{{client.fullName}}, doğum tarixi {{client.birthDate}}, pasport № {{client.passportNumber}}
– bundan sonra «Müştəri» –

aşağıdakı müqaviləni bağladılar (müraciət {{case.number}}).

## 1. Müqavilənin predmeti
Triad Vision Müştərinin Almaniyada işə düzəlməsi üçün prosesi təşkil edir.

## 2. Yekun müddəalar
Müqavilə elektron imza ilə imzalanır: əvvəlcə Müştəri, sonra Triad Vision.

Tarix: {{today}}
`;

/** Pure: the text in the subset renderContractPdf understands (headings, bullets; emphasis markers removed). */
export const normalizeContractText = (text: string) =>
  text
    .replace(/\r\n?/g, '\n')
    .split('\n')
    .map((l) =>
      l
        .replace(/^\s{0,3}#{3,6}\s+/, '## ')
        .replace(/^(\s*)[*+]\s+/, '$1- ')
        .replace(/\*\*(.+?)\*\*/g, '$1')
        .replace(/__(.+?)__/g, '$1'),
    )
    .join('\n');

/** Pure: placeholders filled (editor notes removed); missing values render as "________" and are reported. */
export const fillContractText = (body: string, values: Record<string, string | null | undefined>): RenderResult => renderContract(normalizeContractText(body), values);

/** Placeholder keys a text uses (the dialog lists them). */
export const textPlaceholders = (body: string) => usedKeys(body);

/**
 * The filled text as a PDF with the signature places on its last page: Triad Vision (STAFF) on the left line, the
 * client (CANDIDATE) on the right line. `parties` = [Triad Vision's name, the client's name] printed under the lines.
 */
export const renderTextContract = async (input: { title: string; text: string; language: ContractLang; parties: [string, string] }): Promise<{ buffer: Buffer; placements: Placement[] }> => {
  const { buffer, boxes } = await renderContractPdfWithBoxes({ title: input.title, text: input.text, kind: 'LABOUR', language: input.language, parties: input.parties });
  return {
    buffer,
    placements: [
      { role: 'STAFF', ...boxes[0] },
      { role: 'CANDIDATE', ...boxes[1] },
    ],
  };
};
