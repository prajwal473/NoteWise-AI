import { describe, expect, it } from 'vitest';
import {
  cleanSummaryLine,
  decodeHtmlEntities,
  formatPreservedTerms,
} from '../utils/textFormat';
import { formatStudyPackMarkdown, formatStudyPackText } from '../utils/export';
import { MOCK_STUDY_RESPONSE } from './fixtures';

describe('text formatting and sanitization utilities', () => {
  it('decodes valid named, decimal, hex, and double-escaped HTML entities safely', () => {
    expect(
      decodeHtmlEntities(
        'Illustrative example:&#x20;TCP &amp; UDP use ports&#39; &#32;&amp;#x20;safely.'
      )
    ).toBe("Illustrative example: TCP & UDP use ports'   safely.");
  });

  it('preserves invalid, out-of-range, surrogate, and malformed entities without throwing', () => {
    expect(decodeHtmlEntities('Out of range: &#x110000; and &#99999999;')).toBe(
      'Out of range: &#x110000; and &#99999999;'
    );
    expect(decodeHtmlEntities('Surrogates: &#xD800; &#55296; &#xDFFF;')).toBe(
      'Surrogates: &#xD800; &#55296; &#xDFFF;'
    );
    expect(decodeHtmlEntities('Zero and malformed: &#0; &#xyz; &unknown;')).toBe(
      'Zero and malformed: &#0; &#xyz; &unknown;'
    );
  });

  it('strips duplicated numbering and bullet prefixes while preserving real numeric facts', () => {
    expect(cleanSummaryLine('1. TCP operates at the transport layer.', 0)).toBe(
      'TCP operates at the transport layer.'
    );
    expect(cleanSummaryLine('1) TCP operates at the transport layer.', 0)).toBe(
      'TCP operates at the transport layer.'
    );
    expect(cleanSummaryLine('1: TCP operates at the transport layer.', 0)).toBe(
      'TCP operates at the transport layer.'
    );
    expect(cleanSummaryLine('1 TCP operates at the transport layer.', 0)).toBe(
      'TCP operates at the transport layer.'
    );
    expect(cleanSummaryLine('Line 2: Flow control prevents buffer overflow.', 1)).toBe(
      'Flow control prevents buffer overflow.'
    );
    expect(cleanSummaryLine('\u2022 Congestion control adapts sending rate.', 2)).toBe(
      'Congestion control adapts sending rate.'
    );
    expect(cleanSummaryLine('- Retransmissions recover lost segments.', 3)).toBe(
      'Retransmissions recover lost segments.'
    );
    expect(cleanSummaryLine('404 status codes belong to HTTP.', 4)).toBe(
      '404 status codes belong to HTTP.'
    );
  });

  it('formats preserved terms with middle-dot spacing and removes duplicates', () => {
    expect(
      formatPreservedTerms(['Transport layer', 'TCP', 'tcp', 'flow&#x20;control', 'congestion control'])
    ).toBe('Transport layer \u00b7 TCP \u00b7 flow control \u00b7 congestion control');
    expect(
      formatPreservedTerms(['Transport layer', 'TCP', 'flow control', 'congestion control'])
    ).toBe('Transport layer · TCP · flow control · congestion control');
  });

  it('keeps exports clean of duplicate summary numbers, HTML entities, and concatenated terms', () => {
    const dirtyResponse = {
      ...MOCK_STUDY_RESPONSE,
      study_pack: {
        ...MOCK_STUDY_RESPONSE.study_pack,
        simplified_notes: [
          {
            heading: 'Transport &amp; Reliability',
            source_explanation: 'TCP handles reliable&#x20;transport.',
            illustrative_example: 'Like registered&#x20;mail.',
            preserved_terms: ['Transport layer', 'TCP', 'flow control', 'congestion control'],
          },
        ],
        five_line_summary: [
          '1 TCP operates at the transport layer.',
          '2: Flow control regulates sender rate.',
          '3) Congestion control avoids network overload.',
          'Line 4: ACKs confirm segment receipt.',
          '\u2022&#x20;Connection teardown closes cleanly.',
        ],
      },
    };

    const md = formatStudyPackMarkdown('Networking Notes', dirtyResponse);
    expect(md).toContain('1. TCP operates at the transport layer.');
    expect(md).toContain('2. Flow control regulates sender rate.');
    expect(md).toContain('5. Connection teardown closes cleanly.');
    expect(md).not.toContain('1. 1 TCP');
    expect(md).toContain('Like registered mail.');
    expect(md).not.toContain('&#x20;');
    expect(md).toContain(
      '**Preserved Terms:** Transport layer \u00b7 TCP \u00b7 flow control \u00b7 congestion control'
    );

    const txt = formatStudyPackText('Networking Notes', dirtyResponse);
    expect(txt).toContain('1. TCP operates at the transport layer.');
    expect(txt).toContain(
      'Preserved Terms: Transport layer \u00b7 TCP \u00b7 flow control \u00b7 congestion control'
    );
    expect(txt).not.toContain('&#x20;');
  });
});
