import { fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter } from 'react-router-dom';
import { describe, expect, it, vi } from 'vitest';
import { AppRoutes } from '../App';
import { StudyProvider } from '../context/StudyContext';
import {
  MOCK_INGEST_RESPONSE,
  MOCK_STUDY_RESPONSE,
  SAMPLE_SOURCE_TEXT,
} from './fixtures';

function renderApp(initialRoute = '/') {
  return render(
    <StudyProvider>
      <MemoryRouter initialEntries={[initialRoute]}>
        <AppRoutes />
      </MemoryRouter>
    </StudyProvider>
  );
}

function mockFetchHandlers(overrides: Record<string, (init?: RequestInit) => Promise<Response>> = {}) {
  return vi.spyOn(globalThis, 'fetch').mockImplementation((input, init) => {
    const url = typeof input === 'string' ? input : input.toString();

    for (const [pattern, handler] of Object.entries(overrides)) {
      if (url.includes(pattern)) {
        return handler(init);
      }
    }

    if (url.endsWith('/api/health')) {
      return Promise.resolve(
        new Response(
          JSON.stringify({
            status: 'ok',
            app_name: 'NoteWise AI',
            version: '0.1.0',
            gemini_configured: true,
          }),
          { status: 200, headers: { 'Content-Type': 'application/json' } }
        )
      );
    }

    return Promise.resolve(new Response('{}', { status: 404 }));
  });
}

describe('NoteWise AI Frontend Core & Study Workspace', () => {
  it('renders Dashboard empty state and navigation links', async () => {
    mockFetchHandlers();
    renderApp('/');

    expect(
      screen.getByText(/Turn dense lecture notes into clear, source-faithful study material/i)
    ).toBeInTheDocument();
    expect(screen.getByText(/No study sessions yet/i)).toBeInTheDocument();
    await waitFor(() => expect(screen.getByText(/Backend Connected/i)).toBeInTheDocument());
  });

  it('validates empty and insufficient notes on Notes Input page', async () => {
    mockFetchHandlers();
    const user = userEvent.setup();
    renderApp('/input');

    await user.click(screen.getByRole('button', { name: /Generate Study Pack/i }));
    expect(screen.getByRole('alert')).toHaveTextContent(/Please paste lecture notes/i);

    await user.type(screen.getByLabelText(/Lecture Notes Content/i), 'Too short.');
    await user.click(screen.getByRole('button', { name: /Generate Study Pack/i }));
    expect(screen.getByRole('alert')).toHaveTextContent(/too brief/i);
  });

  it('extracts TXT upload, selects difficulty, generates study pack, and renders workspace', async () => {
    const fetchSpy = mockFetchHandlers({
      '/api/ingest/extract': async () =>
        new Response(JSON.stringify(MOCK_INGEST_RESPONSE), {
          status: 200,
          headers: { 'Content-Type': 'application/json' },
        }),
      '/api/study/generate': async () =>
        new Response(JSON.stringify(MOCK_STUDY_RESPONSE), {
          status: 200,
          headers: { 'Content-Type': 'application/json' },
        }),
    });

    const user = userEvent.setup();
    renderApp('/input');

    const fileInput = screen.getByLabelText(/Upload PDF or TXT lecture notes/i);
    const txtFile = new File([SAMPLE_SOURCE_TEXT], 'virtual_memory.txt', { type: 'text/plain' });
    await user.upload(fileInput, txtFile);

    await waitFor(() => {
      expect(screen.getByText(/Extracted: virtual_memory\.txt/i)).toBeInTheDocument();
    });

    const beginnerRadio = screen.getByRole('radio', { name: /Beginner/i });
    await user.click(beginnerRadio);
    expect(beginnerRadio).toBeChecked();

    await user.click(screen.getByRole('button', { name: /Generate Study Pack/i }));

    await waitFor(() => {
      expect(screen.getByRole('heading', { name: /Virtual Memory Basics/i })).toBeInTheDocument();
    });

    // Verify all 4 sections are rendered cleanly
    expect(screen.getByRole('heading', { name: /Five-Line Summary/i })).toBeInTheDocument();
    expect(screen.getByRole('heading', { name: /Simplified Notes/i })).toBeInTheDocument();
    expect(screen.getByRole('heading', { name: /Key Terms/i })).toBeInTheDocument();
    expect(screen.getByRole('heading', { name: /Flashcards/i })).toBeInTheDocument();
    expect(screen.getByText(/Illustrative Example:/i)).toBeInTheDocument();

    // Verify request body sent Beginner difficulty
    const genCall = fetchSpy.mock.calls.find(([u]) => String(u).includes('/api/study/generate'));
    expect(genCall).toBeDefined();
    expect(JSON.parse(String(genCall![1]?.body))).toMatchObject({
      difficulty: 'beginner',
      prompt_strategy: 'clear',
    });
  });

  it('handles loading state and API error banner during study generation', async () => {
    let rejectOrResolve!: (res: Response) => void;
    mockFetchHandlers({
      '/api/study/generate': () =>
        new Promise<Response>((resolve) => {
          rejectOrResolve = resolve;
        }),
    });

    const user = userEvent.setup();
    renderApp('/input');

    await user.type(screen.getByLabelText(/Lecture Notes Content/i), SAMPLE_SOURCE_TEXT);
    await user.click(screen.getByRole('button', { name: /Generate Study Pack/i }));

    expect(screen.getByRole('button', { name: /Generating Study Pack/i })).toBeDisabled();

    rejectOrResolve(
      new Response(
        JSON.stringify({
          error_code: 'AI_RATE_LIMIT',
          message: 'Gemini API rate limit exceeded. Please try again shortly.',
        }),
        { status: 429, headers: { 'Content-Type': 'application/json' } }
      )
    );

    await waitFor(() => {
      expect(screen.getByRole('alert')).toHaveTextContent(/rate limit exceeded/i);
    });
  });

  it('supports flashcard flipping, navigation, export download, copy, and section regeneration', async () => {
    window.localStorage.setItem(
      'notewise_study_sessions_v1',
      JSON.stringify([
        {
          id: 'session-1',
          createdAt: '2026-12-07T10:00:00Z',
          updatedAt: '2026-12-07T10:00:00Z',
          title: 'Virtual Memory Basics',
          sourceType: 'paste',
          filename: null,
          sourceText: SAMPLE_SOURCE_TEXT,
          difficulty: 'beginner',
          studyResponse: MOCK_STUDY_RESPONSE,
        },
      ])
    );

    mockFetchHandlers({
      '/api/study/regenerate-section': async () =>
        new Response(
          JSON.stringify({
            section: 'five_line_summary',
            difficulty: 'beginner',
            prompt_strategy: 'clear',
            five_line_summary: [
              'Regenerated line 1.',
              'Regenerated line 2.',
              'Regenerated line 3.',
              'Regenerated line 4.',
              'Regenerated line 5.',
            ],
            latency_ms: 210,
          }),
          { status: 200, headers: { 'Content-Type': 'application/json' } }
        ),
    });

    const anchorClickSpy = vi
      .spyOn(HTMLAnchorElement.prototype, 'click')
      .mockImplementation(() => {});
    const createObjectUrlMock = vi.fn(() => 'blob:mock');
    const revokeObjectUrlMock = vi.fn();
    Object.defineProperty(URL, 'createObjectURL', {
      value: createObjectUrlMock,
      configurable: true,
    });
    Object.defineProperty(URL, 'revokeObjectURL', {
      value: revokeObjectUrlMock,
      configurable: true,
    });
    const user = userEvent.setup();
    const writeTextMock = vi.fn().mockResolvedValue(undefined);
    Object.defineProperty(navigator, 'clipboard', {
      value: { writeText: writeTextMock },
      configurable: true,
    });

    renderApp('/study');
    await waitFor(() => expect(screen.getByText(/Backend Connected/i)).toBeInTheDocument());

    // Flashcard flip & next navigation
    expect(screen.getByText(/Card 1 of 2/i)).toBeInTheDocument();
    const cardButton = screen.getByRole('button', { name: /Showing question/i });
    await user.click(cardButton);
    expect(screen.getByText(/A page table mapping virtual pages/i)).toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: /Next/i }));
    expect(screen.getByText(/Card 2 of 2/i)).toBeInTheDocument();
    expect(screen.getByText(/Why is a TLB used\?/i)).toBeInTheDocument();

    // Copy summary
    await user.click(screen.getByRole('button', { name: /Copy Summary/i }));
    expect(writeTextMock).toHaveBeenCalled();

    // Export Markdown & CSV
    await user.click(screen.getByRole('button', { name: /Export \.md/i }));
    await user.click(screen.getByRole('button', { name: /CSV/i }));
    expect(createObjectUrlMock).toHaveBeenCalledTimes(2);
    expect(revokeObjectUrlMock).toHaveBeenCalledTimes(2);
    expect(anchorClickSpy).toHaveBeenCalledTimes(2);

    // Regenerate individual section (Five-Line Summary)
    await user.click(screen.getByRole('button', { name: /Regenerate Five-Line Summary/i }));
    await waitFor(() => {
      expect(screen.getByText('Regenerated line 1.')).toBeInTheDocument();
    });
  });

  it('reopens, deletes, and clears study session history with confirmation', async () => {
    window.localStorage.setItem(
      'notewise_study_sessions_v1',
      JSON.stringify([
        {
          id: 'session-1',
          createdAt: '2026-12-07T10:00:00Z',
          updatedAt: '2026-12-07T10:00:00Z',
          title: 'Session Alpha',
          sourceType: 'paste',
          filename: null,
          sourceText: SAMPLE_SOURCE_TEXT,
          difficulty: 'intermediate',
          studyResponse: MOCK_STUDY_RESPONSE,
        },
        {
          id: 'session-2',
          createdAt: '2026-12-07T11:00:00Z',
          updatedAt: '2026-12-07T11:00:00Z',
          title: 'Session Beta',
          sourceType: 'pdf',
          filename: 'beta.pdf',
          sourceText: SAMPLE_SOURCE_TEXT,
          difficulty: 'advanced',
          studyResponse: MOCK_STUDY_RESPONSE,
        },
      ])
    );

    mockFetchHandlers();
    const user = userEvent.setup();
    renderApp('/');
    await waitFor(() => expect(screen.getByText(/Backend Connected/i)).toBeInTheDocument());

    expect(screen.getByRole('heading', { name: 'Session Alpha' })).toBeInTheDocument();
    expect(screen.getByRole('heading', { name: 'Session Beta' })).toBeInTheDocument();

    // Delete single session with confirmation
    await user.click(screen.getByRole('button', { name: /Delete session Session Alpha/i }));
    const dialog = screen.getByRole('dialog');
    expect(dialog).toHaveTextContent(/Delete study session\?/i);
    await user.click(within(dialog).getByRole('button', { name: /^Delete Session$/ }));

    expect(screen.queryByRole('heading', { name: 'Session Alpha' })).not.toBeInTheDocument();
    expect(screen.getByRole('heading', { name: 'Session Beta' })).toBeInTheDocument();

    // Clear remaining history with confirmation
    await user.click(screen.getByRole('button', { name: /Clear History/i }));
    fireEvent.click(screen.getByRole('button', { name: /Clear All/i }));

    expect(screen.getByText(/No study sessions yet/i)).toBeInTheDocument();
  });

  it('supports optional Quiz Mode generation, submission, scoring, and grounded feedback', async () => {
    window.localStorage.setItem(
      'notewise_study_sessions_v1',
      JSON.stringify([
        {
          id: 'session-quiz',
          createdAt: '2026-12-07T10:00:00Z',
          updatedAt: '2026-12-07T10:00:00Z',
          title: 'Virtual Memory Quiz Session',
          sourceType: 'paste',
          filename: null,
          sourceText: SAMPLE_SOURCE_TEXT,
          difficulty: 'intermediate',
          studyResponse: MOCK_STUDY_RESPONSE,
        },
      ])
    );

    const mockQuestions = [
      {
        id: 'q1',
        question: 'Which unit translates virtual pages using a page table?',
        options: ['MMU', 'ALU', 'DMA', 'BIOS'],
        correct_option_index: 0,
        grounded_explanation: 'The MMU translates virtual pages via a page table.',
      },
    ];

    mockFetchHandlers({
      '/api/quiz/generate': async () =>
        new Response(
          JSON.stringify({
            difficulty: 'intermediate',
            questions: mockQuestions,
            latency_ms: 150,
          }),
          { status: 200, headers: { 'Content-Type': 'application/json' } }
        ),
      '/api/quiz/grade': async () =>
        new Response(
          JSON.stringify({
            score: 1,
            total: 1,
            percentage: 100,
            feedback: [
              {
                question_id: 'q1',
                question: mockQuestions[0].question,
                selected_option_index: 0,
                correct_option_index: 0,
                is_correct: true,
                grounded_explanation: mockQuestions[0].grounded_explanation,
              },
            ],
          }),
          { status: 200, headers: { 'Content-Type': 'application/json' } }
        ),
    });

    const user = userEvent.setup();
    renderApp('/study');
    await waitFor(() => expect(screen.getByText(/Backend Connected/i)).toBeInTheDocument());

    await user.click(screen.getByRole('button', { name: /Start Practice Quiz/i }));
    await waitFor(() => expect(screen.getByText(/1\. Which unit translates/i)).toBeInTheDocument());

    await user.click(screen.getByRole('radio', { name: 'MMU' }));
    await user.click(screen.getByRole('button', { name: /Submit Quiz Answers/i }));

    await waitFor(() => {
      expect(screen.getByRole('status')).toHaveTextContent(/Final Score: 1 \/ 1 \(100%\)/i);
      expect(screen.getByText(/The MMU translates virtual pages via a page table\./i)).toBeInTheDocument();
    });
  });

  it('renders clean summary numbering, decoded HTML entities, and spaced preserved terms in Study Workspace', async () => {
    window.localStorage.setItem(
      'notewise_study_sessions_v1',
      JSON.stringify([
        {
          id: 'session-format',
          createdAt: '2026-12-07T10:00:00Z',
          updatedAt: '2026-12-07T10:00:00Z',
          title: 'TCP Transport Notes',
          sourceType: 'paste',
          filename: null,
          sourceText: SAMPLE_SOURCE_TEXT,
          difficulty: 'intermediate',
          studyResponse: {
            ...MOCK_STUDY_RESPONSE,
            study_pack: {
              ...MOCK_STUDY_RESPONSE.study_pack,
              simplified_notes: [
                {
                  heading: 'TCP &amp; Reliability',
                  source_explanation: 'TCP guarantees reliable&#x20;in-order byte delivery.',
                  illustrative_example: 'Illustrative example:&#x20;Numbered parcels.',
                  preserved_terms: ['Transport layer', 'TCP', 'flow control', 'congestion control'],
                },
              ],
              five_line_summary: [
                '1 TCP operates at the transport layer.',
                '2. Flow control limits sender rate.',
                '3) Congestion control avoids network collapse.',
                'Line 4: ACKs verify receipt.',
                '5. Handshake establishes connection state.',
              ],
            },
          },
        },
      ])
    );

    mockFetchHandlers();
    const user = userEvent.setup();
    const writeTextMock = vi.fn().mockResolvedValue(undefined);
    Object.defineProperty(navigator, 'clipboard', {
      value: { writeText: writeTextMock },
      configurable: true,
    });

    renderApp('/study');
    await waitFor(() => expect(screen.getByText(/Backend Connected/i)).toBeInTheDocument());

    // Single numbering in Five-Line Summary (no "1. 1 TCP...")
    expect(screen.getByText('TCP operates at the transport layer.')).toBeInTheDocument();
    expect(screen.queryByText(/1 TCP operates/i)).not.toBeInTheDocument();

    // Clean copy-to-clipboard summary
    await user.click(screen.getByRole('button', { name: /Copy Summary/i }));
    expect(writeTextMock).toHaveBeenCalledWith(
      [
        '1. TCP operates at the transport layer.',
        '2. Flow control limits sender rate.',
        '3. Congestion control avoids network collapse.',
        '4. ACKs verify receipt.',
        '5. Handshake establishes connection state.',
      ].join('\n')
    );

    // No raw HTML entities in illustrative example or heading
    expect(screen.getByText('Illustrative example: Numbered parcels.')).toBeInTheDocument();
    expect(screen.queryByText(/&#x20;|&amp;/)).not.toBeInTheDocument();

    // Preserved terms formatted with middle-dot separators, not concatenated
    const preservedRow = screen.getByText(/Preserved terms:/i).closest('div');
    expect(preservedRow).toHaveTextContent(
      'Preserved terms: Transport layer \u00b7 TCP \u00b7 flow control \u00b7 congestion control'
    );
  });
});
