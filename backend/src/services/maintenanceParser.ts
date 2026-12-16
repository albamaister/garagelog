import { GoogleGenerativeAI } from '@google/generative-ai';
import { CANONICAL_PARTS, normalizePart } from './intervalEngine';

export const GEMINI_MODEL = 'gemini-3.5-flash-lite';

export interface ParsedMaintenance {
  action: string | null;
  part: string | null;
  mileage: number | null;
}

export interface ParsedAudioMaintenance extends ParsedMaintenance {
  transcript: string;
}

// Created lazily so the API key is read after `dotenv/config` has run
let genAI: GoogleGenerativeAI | null = null;

function getGenAI(): GoogleGenerativeAI {
  if (!genAI) {
    genAI = new GoogleGenerativeAI(process.env.GEMINI_API_KEY as string);
  }
  return genAI;
}

function getModel() {
  return getGenAI().getGenerativeModel({
    model: GEMINI_MODEL,
    generationConfig: { responseMimeType: 'application/json' },
  });
}

const SHARED_RULES = `The input may be in English or Spanish.
Return "action" in lowercase English (for example: change, inspection, repair, rotation, replacement), even when the input is in Spanish. Return null if no automotive maintenance is mentioned.
If "part" matches one of these canonical names, return the exact lowercase English canonical name:
${CANONICAL_PARTS.join(', ')}
If "part" does NOT match any canonical name above, keep "part" in lowercase in the same language as the user's input. Return null if no maintenance part is mentioned.
Return "mileage" as an integer number, or null if not mentioned.`;

function buildTextPrompt(text: string): string {
  return `You are an expert automotive maintenance assistant.
Extract the maintenance details from the user's spoken input.
${SHARED_RULES}

Return only valid JSON with this structure:
{
  "action": "string (lowercase English: change, inspection, repair, rotation, replacement) or null",
  "part": "string (exact canonical name if matched, otherwise in the user's language) or null",
  "mileage": "integer number or null if not mentioned"
}
User's spoken input: """${text}"""`;
}

const AUDIO_PROMPT = `You are an expert automotive maintenance assistant.
Listen to the attached audio recording and extract the vehicle maintenance details the user describes.
${SHARED_RULES}
Also return "transcript": a verbatim transcription of what the user said, in the original spoken language (or "" if the audio is silent or unintelligible).
Do NOT invent or guess maintenance data. If the audio is silent, only noise, or unrelated to vehicle maintenance, return "action": null, "part": null and "mileage": null.

Return only valid JSON with this structure:
{
  "transcript": "string",
  "action": "string (lowercase English: change, inspection, repair, rotation, replacement) or null",
  "part": "string (exact canonical name if matched, otherwise in the user's language) or null",
  "mileage": "integer number or null if not mentioned"
}`;

// Parses model output as a JSON object, tolerating code fences and surrounding text
function safeParseJsonObject(raw: string): Record<string, unknown> {
  const candidates = [raw.trim()];

  const fenced = raw.match(/```(?:json)?\s*([\s\S]*?)```/i);
  if (fenced) candidates.push(fenced[1].trim());

  const start = raw.indexOf('{');
  const end = raw.lastIndexOf('}');
  if (start !== -1 && end > start) candidates.push(raw.slice(start, end + 1));

  for (const candidate of candidates) {
    try {
      const parsed: unknown = JSON.parse(candidate);
      if (parsed && typeof parsed === 'object' && !Array.isArray(parsed)) {
        return parsed as Record<string, unknown>;
      }
    } catch {
      // Try the next candidate
    }
  }
  return {};
}

function cleanString(value: unknown): string | null {
  if (typeof value !== 'string') return null;
  const trimmed = value.trim();
  return trimmed === '' ? null : trimmed;
}

function cleanMileage(value: unknown): number | null {
  const numeric =
    typeof value === 'number'
      ? value
      : typeof value === 'string' && value.trim() !== ''
        ? Number(value.replace(/,/g, ''))
        : NaN;
  if (!Number.isFinite(numeric)) return null;
  const rounded = Math.round(numeric);
  return rounded > 0 ? rounded : null;
}

function toParsedMaintenance(raw: Record<string, unknown>): ParsedMaintenance {
  const action = cleanString(raw.action);
  const rawPart = cleanString(raw.part);

  return {
    action: action ? action.toLowerCase() : null,
    part: rawPart ? normalizePart(rawPart) : null,
    mileage: cleanMileage(raw.mileage),
  };
}

export async function parseMaintenanceFromText(
  text: string
): Promise<ParsedMaintenance> {
  const result = await getModel().generateContent(buildTextPrompt(text));
  return toParsedMaintenance(safeParseJsonObject(result.response.text()));
}

export async function parseMaintenanceFromAudio(
  buffer: Buffer,
  mimeType: string
): Promise<ParsedAudioMaintenance> {
  const result = await getModel().generateContent([
    { inlineData: { mimeType, data: buffer.toString('base64') } },
    { text: AUDIO_PROMPT },
  ]);
  const raw = safeParseJsonObject(result.response.text());

  return {
    ...toParsedMaintenance(raw),
    transcript: typeof raw.transcript === 'string' ? raw.transcript.trim() : '',
  };
}
