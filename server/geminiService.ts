import { GoogleGenAI } from '@google/genai';
import { execFile } from 'child_process';
import { promisify } from 'util';
import fs from 'fs';
import os from 'os';
import path from 'path';
import crypto from 'crypto';
import mammoth from 'mammoth';
import { Document, Packer, Paragraph, HeadingLevel, TextRun } from 'docx';
import { getLanguage, SUPPORTED_LANGUAGES } from '../shared/languages.ts';

const execFileAsync = promisify(execFile);

const ai = new GoogleGenAI({
  apiKey: process.env.GEMINI_API_KEY,
  httpOptions: { headers: { 'User-Agent': 'aistudio-build' } },
});

const audioAi = new GoogleGenAI({
  apiKey: process.env.GEMINI_API_KEY,
  apiVersion: 'v1beta',
  httpOptions: { headers: { 'User-Agent': 'aistudio-build' } },
});

const SUPPORTED_CODES = SUPPORTED_LANGUAGES.map((l) => `${l.code}=${l.name}`).join(', ');

export interface TranslationResult {
  sourceLang: string;
  sourceLangName: string;
  sourceFlag: string;
  sourceConfidence: number;
  targetLang: string;
  targetLangName: string;
  targetFlag: string;
  originalText: string;
  translatedText: string;
  isUncertain: boolean;
  noSpeech?: boolean;
  noText?: boolean;
}

export interface DocumentTranslationResult extends TranslationResult {
  outputFileName: string;
  outputMimeType: string;
  outputBase64: string;
  chunksTranslated: number;
}

function safeJsonParse<T>(raw: string | undefined, fallback: T): T {
  if (!raw) return fallback;
  const cleaned = raw
    .trim()
    .replace(/^```json\s*/i, '')
    .replace(/^```\s*/i, '')
    .replace(/\s*```$/i, '')
    .trim();
  try {
    return JSON.parse(cleaned) as T;
  } catch {
    return fallback;
  }
}

function splitIntoChunks(text: string, maxChunkChars = 3500): string[] {
  const paragraphs = text.split(/\n{2,}/);
  const chunks: string[] = [];
  let current = '';

  for (const para of paragraphs) {
    if (!current) {
      current = para;
    } else if (current.length + para.length + 2 <= maxChunkChars) {
      current += `\n\n${para}`;
    } else {
      chunks.push(current);
      if (para.length <= maxChunkChars) {
        current = para;
      } else {
        // Split very long paragraph by sentences or hard length
        let remaining = para;
        while (remaining.length > maxChunkChars) {
          let splitAt = remaining.lastIndexOf('. ', maxChunkChars);
          if (splitAt < maxChunkChars * 0.5) splitAt = remaining.lastIndexOf(' ', maxChunkChars);
          if (splitAt < maxChunkChars * 0.5) splitAt = maxChunkChars;
          chunks.push(remaining.slice(0, splitAt + 1).trim());
          remaining = remaining.slice(splitAt + 1).trim();
        }
        current = remaining;
      }
    }
  }
  if (current.trim()) chunks.push(current);
  return chunks.length > 0 ? chunks : [text];
}

async function convertAudioToWav(inputBuffer: Buffer, inputExt: string): Promise<{ buffer: Buffer; mimeType: string }> {
  const safeExt = /^[a-z0-9]{2,5}$/i.test(inputExt) ? inputExt : 'ogg';
  const id = crypto.randomUUID();
  const inPath = path.join(os.tmpdir(), `polyglot_in_${id}.${safeExt}`);
  const outPath = path.join(os.tmpdir(), `polyglot_out_${id}.wav`);
  try {
    fs.writeFileSync(inPath, inputBuffer);
    await execFileAsync('ffmpeg', ['-y', '-i', inPath, '-ac', '1', '-ar', '16000', '-f', 'wav', outPath], {
      timeout: 25000,
    });
    const wav = fs.readFileSync(outPath);
    return { buffer: wav, mimeType: 'audio/wav' };
  } catch {
    // Fallback to original buffer if ffmpeg isn't needed or format already unsupported by ffmpeg
    const mimeMap: Record<string, string> = {
      mp3: 'audio/mp3',
      wav: 'audio/wav',
      ogg: 'audio/ogg',
      oga: 'audio/ogg',
      m4a: 'audio/mp4',
      webm: 'audio/webm',
      flac: 'audio/flac',
    };
    return { buffer: inputBuffer, mimeType: mimeMap[safeExt.toLowerCase()] || 'audio/ogg' };
  } finally {
    try {
      if (fs.existsSync(inPath)) fs.unlinkSync(inPath);
    } catch {
      /* ignore */
    }
    try {
      if (fs.existsSync(outPath)) fs.unlinkSync(outPath);
    } catch {
      /* ignore */
    }
  }
}

export async function translateText(text: string, targetLangCode: string): Promise<TranslationResult> {
  const trimmed = text.trim();
  if (!trimmed) {
    throw new Error('Cannot translate empty text.');
  }
  const target = getLanguage(targetLangCode);
  const chunks = splitIntoChunks(trimmed, 4000);

  let detectedCode = 'en';
  let confidence = 0.9;
  const translatedChunks: string[] = [];

  for (let i = 0; i < chunks.length; i++) {
    const chunk = chunks[i];
    const interaction = await ai.interactions.create({
      model: 'gemini-helium',
      system_instruction:
        'You are POLYGLOT, a precise professional translator and language detector. ' +
        'Always automatically detect the SOURCE language of the user text independently of the target language. ' +
        'Preserve paragraph breaks, line breaks, punctuation, markdown/formatting, numbers, URLs, and tone. ' +
        `Supported ISO codes: ${SUPPORTED_CODES}. ` +
        'If the source text is already in the target language, return it naturally without changing its meaning.',
      input:
        `Target language: ${target.name} (code: "${target.code}").\n` +
        `Detect the exact source language and translate the following text faithfully into ${target.name}:\n\n` +
        chunk,
      response_format: {
        type: 'text',
        mime_type: 'application/json',
        schema: {
          type: 'object',
          properties: {
            sourceLang: { type: 'string', description: 'Detected ISO 639-1 2-letter language code.' },
            sourceLangName: { type: 'string', description: 'English name of the detected source language.' },
            confidence: { type: 'number', description: 'Confidence between 0 and 1.' },
            translatedText: { type: 'string', description: 'Faithful translation in the target language preserving formatting.' },
          },
          required: ['sourceLang', 'sourceLangName', 'confidence', 'translatedText'],
        },
      },
      generation_config: { thinking_level: 'low' },
      store: false,
    });

    const parsed = safeJsonParse<{
      sourceLang: string;
      sourceLangName: string;
      confidence: number;
      translatedText: string;
    }>(interaction.output_text, {
      sourceLang: 'en',
      sourceLangName: 'English',
      confidence: 0.7,
      translatedText: interaction.output_text || '',
    });

    if (i === 0) {
      detectedCode = (parsed.sourceLang || 'en').toLowerCase().split('-')[0];
      confidence = typeof parsed.confidence === 'number' ? Math.max(0, Math.min(1, parsed.confidence)) : 0.85;
    }
    translatedChunks.push(parsed.translatedText);
  }

  const src = getLanguage(detectedCode);
  return {
    sourceLang: src.code,
    sourceLangName: src.name,
    sourceFlag: src.flag,
    sourceConfidence: Math.round(confidence * 100),
    targetLang: target.code,
    targetLangName: target.name,
    targetFlag: target.flag,
    originalText: trimmed,
    translatedText: translatedChunks.join('\n\n'),
    isUncertain: confidence < 0.72,
  };
}

export async function transcribeAndTranslateVoice(
  audioBuffer: Buffer,
  fileNameOrExt: string,
  targetLangCode: string
): Promise<TranslationResult> {
  const target = getLanguage(targetLangCode);
  const extMatch = fileNameOrExt.toLowerCase().match(/\.?([a-z0-9]{2,5})$/);
  const ext = extMatch ? extMatch[1] : 'ogg';
  const converted = await convertAudioToWav(audioBuffer, ext);
  const base64Audio = converted.buffer.toString('base64');

  // Step 1: Transcribe audio faithfully using gemini-3.5-transcribe (v1beta audioAi)
  let rawTranscript = '';
  try {
    const transcribeRes = await audioAi.interactions.create({
      model: 'gemini-3.5-transcribe',
      input: [
        {
          type: 'audio',
          data: base64Audio,
          mime_type: converted.mimeType,
        },
        {
          type: 'text',
          text: 'Transcribe the spoken speech verbatim in its original language. Do NOT translate it. If there is no intelligible speech, output exactly [NO_SPEECH].',
        },
      ],
      store: false,
    });
    rawTranscript = (transcribeRes.output_text || '').trim();
  } catch {
    // Fallback to multimodal gemini-helium if transcribe endpoint rejects a format
    rawTranscript = '';
  }

  // Step 2: Detect spoken language accurately AND translate to target language (never confuse source vs target)
  if (!rawTranscript) {
    // Single-pass multimodal fallback via gemini-helium
    const fallback = await ai.interactions.create({
      model: 'gemini-helium',
      system_instruction:
        'You are POLYGLOT, a multilingual voice translator. ' +
        'Listen carefully to the audio, transcribe what was actually spoken in its ORIGINAL spoken language, ' +
        'automatically detect that spoken language, and then translate the transcription into the requested target language. ' +
        `Supported ISO codes: ${SUPPORTED_CODES}. ` +
        'If there is only silence, noise, or unintelligible speech, set noSpeech=true.',
      input: [
        {
          type: 'audio',
          data: base64Audio,
          mime_type: converted.mimeType,
        },
        {
          type: 'text',
          text: `Detect the spoken language, transcribe verbatim in the original language, and translate into ${target.name} (code: "${target.code}").`,
        },
      ],
      response_format: {
        type: 'text',
        mime_type: 'application/json',
        schema: {
          type: 'object',
          properties: {
            noSpeech: { type: 'boolean' },
            sourceLang: { type: 'string' },
            confidence: { type: 'number' },
            transcript: { type: 'string' },
            translatedText: { type: 'string' },
          },
          required: ['noSpeech', 'sourceLang', 'confidence', 'transcript', 'translatedText'],
        },
      },
      generation_config: { thinking_level: 'low' },
      store: false,
    });

    const parsed = safeJsonParse<{
      noSpeech: boolean;
      sourceLang: string;
      confidence: number;
      transcript: string;
      translatedText: string;
    }>(fallback.output_text, {
      noSpeech: true,
      sourceLang: 'en',
      confidence: 0,
      transcript: '',
      translatedText: '',
    });

    if (parsed.noSpeech || !parsed.transcript.trim()) {
      return {
        sourceLang: 'unknown',
        sourceLangName: 'Unknown',
        sourceFlag: '🌐',
        sourceConfidence: 0,
        targetLang: target.code,
        targetLangName: target.name,
        targetFlag: target.flag,
        originalText: '',
        translatedText: '',
        isUncertain: true,
        noSpeech: true,
      };
    }

    const src = getLanguage(parsed.sourceLang);
    const conf = typeof parsed.confidence === 'number' ? Math.max(0, Math.min(1, parsed.confidence)) : 0.8;
    return {
      sourceLang: src.code,
      sourceLangName: src.name,
      sourceFlag: src.flag,
      sourceConfidence: Math.round(conf * 100),
      targetLang: target.code,
      targetLangName: target.name,
      targetFlag: target.flag,
      originalText: parsed.transcript.trim(),
      translatedText: parsed.translatedText.trim(),
      isUncertain: conf < 0.72,
    };
  }

  if (rawTranscript.includes('[NO_SPEECH]') || rawTranscript.replace(/[.\s,!?-]+/g, '').length === 0) {
    return {
      sourceLang: 'unknown',
      sourceLangName: 'Unknown',
      sourceFlag: '🌐',
      sourceConfidence: 0,
      targetLang: target.code,
      targetLangName: target.name,
      targetFlag: target.flag,
      originalText: '',
      translatedText: '',
      isUncertain: true,
      noSpeech: true,
    };
  }

  // Now translate the verbatim transcript using auto-detection
  return translateText(rawTranscript, targetLangCode);
}

export async function ocrAndTranslateImage(
  imageBuffer: Buffer,
  mimeType: string,
  targetLangCode: string
): Promise<TranslationResult> {
  const target = getLanguage(targetLangCode);
  const safeMime = mimeType.startsWith('image/') ? mimeType : 'image/jpeg';

  const interaction = await ai.interactions.create({
    model: 'gemini-helium',
    system_instruction:
      'You are POLYGLOT, a high-accuracy OCR and translation engine. ' +
      'Extract all readable text from the image (printed, screenshot, document photo, or clear handwriting), preserving line breaks and structure. ' +
      'Automatically detect the language of the extracted text, then translate it faithfully into the target language. ' +
      `Supported ISO codes: ${SUPPORTED_CODES}. ` +
      'If there is no readable text in the image, set noText=true and leave extractedText and translatedText empty.',
    input: [
      {
        type: 'image',
        mime_type: safeMime,
        data: imageBuffer.toString('base64'),
      },
      {
        type: 'text',
        text: `Extract all text from this image, detect its original language, and translate it to ${target.name} (code: "${target.code}").`,
      },
    ],
    response_format: {
      type: 'text',
      mime_type: 'application/json',
      schema: {
        type: 'object',
        properties: {
          noText: { type: 'boolean' },
          sourceLang: { type: 'string' },
          confidence: { type: 'number' },
          extractedText: { type: 'string' },
          translatedText: { type: 'string' },
        },
        required: ['noText', 'sourceLang', 'confidence', 'extractedText', 'translatedText'],
      },
    },
    generation_config: { thinking_level: 'low' },
    store: false,
  });

  const parsed = safeJsonParse<{
    noText: boolean;
    sourceLang: string;
    confidence: number;
    extractedText: string;
    translatedText: string;
  }>(interaction.output_text, {
    noText: true,
    sourceLang: 'en',
    confidence: 0,
    extractedText: '',
    translatedText: '',
  });

  if (parsed.noText || !parsed.extractedText.trim()) {
    return {
      sourceLang: 'unknown',
      sourceLangName: 'Unknown',
      sourceFlag: '🌐',
      sourceConfidence: 0,
      targetLang: target.code,
      targetLangName: target.name,
      targetFlag: target.flag,
      originalText: '',
      translatedText: '',
      isUncertain: true,
      noText: true,
    };
  }

  const src = getLanguage(parsed.sourceLang);
  const conf = typeof parsed.confidence === 'number' ? Math.max(0, Math.min(1, parsed.confidence)) : 0.85;
  return {
    sourceLang: src.code,
    sourceLangName: src.name,
    sourceFlag: src.flag,
    sourceConfidence: Math.round(conf * 100),
    targetLang: target.code,
    targetLangName: target.name,
    targetFlag: target.flag,
    originalText: parsed.extractedText.trim(),
    translatedText: parsed.translatedText.trim(),
    isUncertain: conf < 0.72,
  };
}

async function buildDocxBuffer(translatedText: string, title: string): Promise<Buffer> {
  const lines = translatedText.split(/\r?\n/);
  const paragraphs: Paragraph[] = [];

  for (const line of lines) {
    const trimmed = line.trim();
    if (!trimmed) {
      paragraphs.push(new Paragraph({ children: [] }));
      continue;
    }
    if (trimmed.startsWith('# ')) {
      paragraphs.push(new Paragraph({ text: trimmed.slice(2), heading: HeadingLevel.HEADING_1 }));
    } else if (trimmed.startsWith('## ')) {
      paragraphs.push(new Paragraph({ text: trimmed.slice(3), heading: HeadingLevel.HEADING_2 }));
    } else if (trimmed.startsWith('### ')) {
      paragraphs.push(new Paragraph({ text: trimmed.slice(4), heading: HeadingLevel.HEADING_3 }));
    } else {
      paragraphs.push(
        new Paragraph({
          children: [new TextRun({ text: line, size: 22 })],
          spacing: { after: 120 },
        })
      );
    }
  }

  const doc = new Document({
    title,
    sections: [{ children: paragraphs }],
  });
  return Packer.toBuffer(doc);
}

export async function translateDocument(
  fileBuffer: Buffer,
  originalName: string,
  mimeType: string,
  targetLangCode: string
): Promise<DocumentTranslationResult> {
  const target = getLanguage(targetLangCode);
  const ext = path.extname(originalName).toLowerCase();
  const baseName = path.basename(originalName, ext).replace(/[^\w.-]+/g, '_') || 'document';

  let extractedText = '';
  let sourceLang = 'en';
  let sourceConfidence = 90;
  let translatedText = '';
  let chunksTranslated = 1;

  if (ext === '.txt' || mimeType === 'text/plain') {
    extractedText = fileBuffer.toString('utf-8').trim();
    if (!extractedText) {
      throw new Error('The uploaded TXT file is empty.');
    }
    const chunks = splitIntoChunks(extractedText, 3800);
    chunksTranslated = chunks.length;
    const translatedParts: string[] = [];
    for (let i = 0; i < chunks.length; i++) {
      const res = await translateText(chunks[i], targetLangCode);
      if (i === 0) {
        sourceLang = res.sourceLang;
        sourceConfidence = res.sourceConfidence;
      }
      translatedParts.push(res.translatedText);
    }
    translatedText = translatedParts.join('\n\n');
  } else if (ext === '.docx' || mimeType.includes('wordprocessingml')) {
    const result = await mammoth.extractRawText({ buffer: fileBuffer });
    extractedText = (result.value || '').trim();
    if (!extractedText) {
      throw new Error('No readable text found in the uploaded DOCX document.');
    }
    const chunks = splitIntoChunks(extractedText, 3800);
    chunksTranslated = chunks.length;
    const translatedParts: string[] = [];
    for (let i = 0; i < chunks.length; i++) {
      const res = await translateText(chunks[i], targetLangCode);
      if (i === 0) {
        sourceLang = res.sourceLang;
        sourceConfidence = res.sourceConfidence;
      }
      translatedParts.push(res.translatedText);
    }
    translatedText = translatedParts.join('\n\n');
  } else if (ext === '.pdf' || mimeType === 'application/pdf') {
    // Gemini natively extracts text from both digital and scanned PDFs
    const interaction = await ai.interactions.create({
      model: 'gemini-helium',
      system_instruction:
        'You are POLYGLOT, a professional document OCR and translator. ' +
        'Extract ALL text from the attached PDF document (including scanned pages) without truncating or summarizing. ' +
        'Use markdown heading markers (#, ##) for headings and preserve paragraph breaks. ' +
        'Detect the original language and translate the entire content faithfully into the target language. ' +
        `Supported ISO codes: ${SUPPORTED_CODES}.`,
      input: [
        {
          type: 'document',
          mime_type: 'application/pdf',
          data: fileBuffer.toString('base64'),
        },
        {
          type: 'text',
          text: `Extract the full text from this PDF, detect its language, and translate every section faithfully into ${target.name} (code: "${target.code}").`,
        },
      ],
      response_format: {
        type: 'text',
        mime_type: 'application/json',
        schema: {
          type: 'object',
          properties: {
            sourceLang: { type: 'string' },
            confidence: { type: 'number' },
            extractedText: { type: 'string' },
            translatedText: { type: 'string' },
          },
          required: ['sourceLang', 'confidence', 'extractedText', 'translatedText'],
        },
      },
      generation_config: { thinking_level: 'low' },
      store: false,
    });

    const parsed = safeJsonParse<{
      sourceLang: string;
      confidence: number;
      extractedText: string;
      translatedText: string;
    }>(interaction.output_text, {
      sourceLang: 'en',
      confidence: 0.85,
      extractedText: '',
      translatedText: '',
    });

    if (!parsed.extractedText.trim()) {
      throw new Error('No readable text could be extracted from the PDF.');
    }
    sourceLang = parsed.sourceLang;
    sourceConfidence = Math.round((parsed.confidence || 0.85) * 100);
    extractedText = parsed.extractedText.trim();
    translatedText = parsed.translatedText.trim();
  } else {
    throw new Error('Unsupported document format. Please upload a PDF, DOCX, or TXT file.');
  }

  const src = getLanguage(sourceLang);
  let outputFileName = `${baseName}_${target.code}.docx`;
  let outputMimeType = 'application/vnd.openxmlformats-officedocument.wordprocessingml.document';
  let outputBuffer: Buffer;

  if (ext === '.txt') {
    outputFileName = `${baseName}_${target.code}.txt`;
    outputMimeType = 'text/plain; charset=utf-8';
    outputBuffer = Buffer.from(translatedText, 'utf-8');
  } else {
    outputBuffer = await buildDocxBuffer(translatedText, `${baseName} (${target.name})`);
  }

  return {
    sourceLang: src.code,
    sourceLangName: src.name,
    sourceFlag: src.flag,
    sourceConfidence,
    targetLang: target.code,
    targetLangName: target.name,
    targetFlag: target.flag,
    originalText: extractedText,
    translatedText,
    isUncertain: sourceConfidence < 72,
    outputFileName,
    outputMimeType,
    outputBase64: outputBuffer.toString('base64'),
    chunksTranslated,
  };
}

export async function synthesizeSpeech(text: string, targetLangCode: string): Promise<{ audioBase64: string; mimeType: string }> {
  const cleanText = text.trim().slice(0, 2500);
  if (!cleanText) {
    throw new Error('Text is empty.');
  }
  const lang = getLanguage(targetLangCode);

  const interaction = await audioAi.interactions.create({
    model: 'gemini-3.8-flash-lite-tts',
    input: [
      {
        type: 'text',
        text: cleanText,
        annotations: [
          {
            type: 'speech_metadata',
            style: `Clear, natural, well-paced ${lang.name} pronunciation`,
          },
        ],
      },
    ],
    response_format: { type: 'audio' },
    generation_config: {
      speech_config: [
        {
          language: lang.bcp47,
          voice: lang.ttsVoice,
        },
      ],
    },
    store: false,
  });

  const audio = interaction.output_audio;
  if (!audio?.data) {
    throw new Error('Audio synthesis returned no audio data.');
  }
  return {
    audioBase64: audio.data,
    mimeType: audio.mime_type || 'audio/wav',
  };
}

export function isGeminiConfigured(): boolean {
  return Boolean(process.env.GEMINI_API_KEY && process.env.GEMINI_API_KEY.trim().length > 0);
}
