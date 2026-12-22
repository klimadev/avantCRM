import { PDFParse } from 'pdf-parse';
import mammoth from 'mammoth';

/**
 * Extrai texto de PDF/DOCX/TXT para `ai_agents.kb_text` (arquivo descartado
 * em seguida — upload em memória, sem persistência, como campanhas/inbox).
 */
export async function extractKnowledgeText(buffer: Buffer, mime: string, fileName: string): Promise<string> {
  const lowerName = fileName.toLowerCase();
  if (mime === 'text/plain' || lowerName.endsWith('.txt')) {
    return buffer.toString('utf8');
  }
  if (mime === 'application/pdf' || lowerName.endsWith('.pdf')) {
    const parser = new PDFParse({ data: new Uint8Array(buffer) });
    try {
      const result = await parser.getText();
      return result.text ?? '';
    } finally {
      await parser.destroy().catch(() => undefined);
    }
  }
  if (
    mime === 'application/msword' ||
    mime === 'application/vnd.openxmlformats-officedocument.wordprocessingml.document' ||
    lowerName.endsWith('.docx') ||
    lowerName.endsWith('.doc')
  ) {
    const result = await mammoth.extractRawText({ buffer });
    return result.value ?? '';
  }
  throw new Error('Formato não suportado (PDF, DOCX ou TXT)');
}
