import type { Flashcard, StudyGenerateResponse } from '../types/study';

function slugifyFilename(title: string): string {
  const slug = title
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '');
  return slug || 'notewise-study-pack';
}

export function formatStudyPackMarkdown(title: string, data: StudyGenerateResponse): string {
  const { study_pack } = data;
  const lines: string[] = [
    `# ${title}`,
    '',
    `- **Difficulty:** ${data.difficulty.charAt(0).toUpperCase() + data.difficulty.slice(1)}`,
    `- **Source Words:** ${data.input_word_count}`,
    '',
    '## Five-Line Summary',
    '',
    ...study_pack.five_line_summary.map((line, i) => `${i + 1}. ${line}`),
    '',
    '## Simplified Notes',
    '',
  ];

  for (const concept of study_pack.simplified_notes) {
    lines.push(`### ${concept.heading}`);
    lines.push('');
    lines.push(concept.source_explanation);
    if (concept.illustrative_example) {
      lines.push('');
      lines.push(`> **Illustrative Example:** ${concept.illustrative_example}`);
    }
    if (concept.preserved_terms.length > 0) {
      lines.push('');
      lines.push(`**Preserved Terms:** ${concept.preserved_terms.join(', ')}`);
    }
    lines.push('');
  }

  lines.push('## Key Terms', '');
  for (const item of study_pack.key_terms) {
    lines.push(`- **${item.term}**: ${item.definition}`);
    if (item.source_context) {
      lines.push(`  - *Context:* ${item.source_context}`);
    }
  }

  lines.push('', '## Flashcards', '');
  study_pack.flashcards.forEach((card, idx) => {
    lines.push(`${idx + 1}. **Q:** ${card.question}`);
    lines.push(`   **A:** ${card.answer}`);
  });

  return lines.join('\n');
}

export function formatStudyPackText(title: string, data: StudyGenerateResponse): string {
  const { study_pack } = data;
  const lines: string[] = [
    title.toUpperCase(),
    `Difficulty: ${data.difficulty.toUpperCase()} | Source Words: ${data.input_word_count}`,
    '='.repeat(60),
    '',
    'FIVE-LINE SUMMARY',
    ...study_pack.five_line_summary.map((line, i) => `${i + 1}. ${line}`),
    '',
    'SIMPLIFIED NOTES',
  ];

  for (const concept of study_pack.simplified_notes) {
    lines.push('', `[${concept.heading}]`);
    lines.push(concept.source_explanation);
    if (concept.illustrative_example) {
      lines.push(`Illustrative Example: ${concept.illustrative_example}`);
    }
    if (concept.preserved_terms.length > 0) {
      lines.push(`Preserved Terms: ${concept.preserved_terms.join(', ')}`);
    }
  }

  lines.push('', 'KEY TERMS');
  for (const item of study_pack.key_terms) {
    lines.push(`- ${item.term}: ${item.definition}`);
  }

  lines.push('', 'FLASHCARDS');
  study_pack.flashcards.forEach((card, idx) => {
    lines.push(`${idx + 1}. Q: ${card.question}`);
    lines.push(`   A: ${card.answer}`);
  });

  return lines.join('\n');
}

function escapeCsvCell(value: string): string {
  const sanitized = value.replace(/\r?\n/g, ' ').trim();
  if (/[",]/.test(sanitized)) {
    return `"${sanitized.replace(/"/g, '""')}"`;
  }
  return sanitized;
}

export function formatFlashcardsCsv(flashcards: Flashcard[]): string {
  const header = 'Question,Answer,Topic';
  const rows = flashcards.map((card) =>
    [
      escapeCsvCell(card.question),
      escapeCsvCell(card.answer),
      escapeCsvCell(card.topic || ''),
    ].join(',')
  );
  return [header, ...rows].join('\n');
}

export function formatFlashcardsJson(flashcards: Flashcard[]): string {
  return JSON.stringify(flashcards, null, 2);
}

export function downloadTextFile(baseTitle: string, extension: string, content: string, mimeType: string): void {
  const blob = new Blob([content], { type: `${mimeType};charset=utf-8` });
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement('a');
  anchor.href = url;
  anchor.download = `${slugifyFilename(baseTitle)}.${extension}`;
  document.body.appendChild(anchor);
  anchor.click();
  document.body.removeChild(anchor);
  URL.revokeObjectURL(url);
}

export async function copyTextToClipboard(text: string): Promise<boolean> {
  if (typeof navigator !== 'undefined' && navigator.clipboard?.writeText) {
    await navigator.clipboard.writeText(text);
    return true;
  }
  const textarea = document.createElement('textarea');
  textarea.value = text;
  textarea.style.position = 'fixed';
  textarea.style.opacity = '0';
  document.body.appendChild(textarea);
  textarea.select();
  const copied = document.execCommand('copy');
  document.body.removeChild(textarea);
  return copied;
}
