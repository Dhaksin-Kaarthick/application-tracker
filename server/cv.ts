import mammoth from 'mammoth';
import { extractText, getDocumentProxy } from 'unpdf';
import { UserError } from './errors.ts';


export async function readCv(fileName: string, data: Buffer): Promise<string> {
  const extension = fileName.toLowerCase().split('.').pop();
  let text: string;
  try {
    if (extension === 'pdf') {
      const pdf = await getDocumentProxy(new Uint8Array(data));
      if (pdf.numPages > 30) throw new UserError('That PDF has more than 30 pages. Upload just your CV.');
      text = (await extractText(pdf, { mergePages: false })).text.join('\n\n');
    } else if (extension === 'docx') {
      text = (await mammoth.extractRawText({ buffer: data })).value;
    } else if (extension === 'txt' || extension === 'md') {
      text = data.toString('utf8');
    } else {
      throw new UserError('That file type can’t be read. Upload a PDF, DOCX or TXT file, or paste the text.');
    }
  } catch (error) {
    if (error instanceof UserError) throw error;
    throw new UserError('That file couldn’t be opened. It may be damaged or password-protected. Try another copy, or paste the text.');
  }
  text = text.replace(/\0/g, '').trim();
  if (text.length < 40) {
    throw new UserError('No text was found in that file. It may be a scanned image. Paste the text instead.');
  }
  return text;
}
