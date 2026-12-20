{{--
    A published report as a printable A4 page, rendered to PDF by the PDF
    service (Chromium, see App\Services\ReportPdf). Everything comes from the
    publication snapshot, never from live data. Labels follow $locale; names,
    marks and comments are printed as written. Colours are design tokens
    (design/tokens.json): neutral-*, warning-*, and the school's primary and
    accent scales ($colors, from its published branding).
--}}
<!DOCTYPE html>
<html lang="{{ $locale }}">
<head>
<meta charset="utf-8">
<title>{{ $report['student']['name'] }} · {{ $report['exam_period']['name'] }}</title>
<style>
    /* Sent with this page, so Myanmar is shaped the same on every server. */
    @font-face {
        font-family: 'CareBridge Myanmar';
        src: url('{{ $fontFile }}') format('truetype');
        font-weight: 100 900;
    }
    @page { size: A4; margin: 18mm 16mm; }
    * { box-sizing: border-box; }
    body {
        margin: 0;
        color: #0f172a;
        font-family: 'Noto Sans', 'DejaVu Sans', 'Liberation Sans', Arial, 'CareBridge Myanmar', sans-serif;
        font-size: 10.5pt;
        line-height: 1.5;
    }
    /* Myanmar stacks vowel signs above and below the line: taller lines. */
    :lang(my) { font-family: 'CareBridge Myanmar', 'Noto Sans', sans-serif; line-height: 1.85; }
    .kicker { color: #475569; font-size: 9.5pt; margin: 0; }
    h1 { margin: 2pt 0 0; font-size: 18pt; color: #0f172a; }
    .meta { color: #475569; margin: 2pt 0 0; }
    .brand { display: flex; align-items: center; gap: 7pt; margin-bottom: 12pt; color: {{ $colors['primary']['800'] }}; font-weight: 600; font-size: 12pt; }
    .brand img { height: 30pt; max-width: 120pt; object-fit: contain; }
    .note { border: 1px solid; border-radius: 4pt; padding: 6pt 9pt; margin: 12pt 0; page-break-inside: avoid; }
    .note p { margin: 0; }
    .note .title { font-weight: 600; }
    .note.correction { border-color: {{ $colors['accent']['200'] }}; background: {{ $colors['accent']['50'] }}; color: {{ $colors['accent']['900'] }}; }
    .note.earlier { border-color: #fcd34d; background: #fffbeb; color: #78350f; }
    table { width: 100%; border-collapse: collapse; margin-top: 14pt; }
    th, td { text-align: left; vertical-align: top; padding: 5pt 8pt 5pt 0; border-bottom: 1px solid #e2e8f0; }
    thead th { color: #475569; font-weight: 500; border-bottom-color: #cbd5e1; }
    tbody th { font-weight: 600; }
    tr { page-break-inside: avoid; }
    .not-assessed { color: #475569; font-style: italic; }
    .grades { color: #475569; font-size: 9pt; margin: 6pt 0 0; }
    h2 { font-size: 11pt; margin: 16pt 0 4pt; }
    .attendance { display: flex; gap: 24pt; margin: 0; }
    .attendance dt { color: #475569; font-size: 9.5pt; }
    .attendance dd { margin: 0; font-size: 14pt; font-weight: 600; }
    .comment { margin: 0; white-space: pre-line; }
    footer { margin-top: 20pt; padding-top: 6pt; border-top: 1px solid #e2e8f0; color: #475569; font-size: 9pt; }
</style>
</head>
<body>
    <div class="brand" lang="{{ preg_match('/\p{Myanmar}/u', $schoolName) ? 'my' : 'en' }}">
        @if ($logo)
            <img src="{{ $logo }}" alt="">
        @endif
        <span>{{ $schoolName }}</span>
    </div>
    <p class="kicker">{{ __('report.kicker', ['period' => $report['exam_period']['name']], $locale) }}</p>
    <h1>{{ $report['student']['name'] }}</h1>
    <p class="meta">
        {{ $report['section']['class'] }} {{ $report['section']['name'] }} · {{ $report['section']['academic_year'] }} ·
        {{ __('report.student_number', ['number' => $report['student']['student_number']], $locale) }}
    </p>

    @if ($report['revision'] < $latestRevision)
        <div class="note earlier">
            <p class="title">{{ __('report.earlier_title', [], $locale) }}</p>
            <p>{{ __('report.earlier_text', ['latest' => $latestRevision], $locale) }}</p>
        </div>
    @endif
    @if ($report['correction'])
        <div class="note correction">
            <p class="title">{{ __('report.correction_title', [], $locale) }}</p>
            <p>{{ __('report.correction_text', ['date' => $formatDate($report['correction']['replaces_published_at'])], $locale) }}</p>
            @if ($report['correction']['reason'])
                <p>{{ __('report.correction_reason', ['reason' => $report['correction']['reason']], $locale) }}</p>
            @endif
        </div>
    @endif

    <table>
        <thead>
            <tr>
                <th scope="col">{{ __('report.subject', [], $locale) }}</th>
                <th scope="col">{{ __('report.mark', [], $locale) }}</th>
                @if ($report['grade_bands'])
                    <th scope="col">{{ __('report.grade', [], $locale) }}</th>
                @endif
                <th scope="col">{{ __('report.teacher_comment', [], $locale) }}</th>
            </tr>
        </thead>
        <tbody>
            @foreach ($report['subjects'] as $subject)
                <tr>
                    <th scope="row">{{ $subject['name'] }}</th>
                    <td>
                        @if ($subject['not_assessed'])
                            <span class="not-assessed">{{ __('report.not_assessed', [], $locale) }}</span>
                        @elseif ($subject['mark'] === null)
                            —
                        @else
                            {{ $formatMark($subject['mark']) }} / {{ $formatMark($subject['max_mark']) }}
                        @endif
                    </td>
                    @if ($report['grade_bands'])
                        <td>{{ $subject['grade'] ?? '—' }}</td>
                    @endif
                    <td><p class="comment">{{ $subject['comment'] ?? '—' }}</p></td>
                </tr>
            @endforeach
        </tbody>
    </table>
    @if ($report['grade_bands'])
        <p class="grades">
            {{ __('report.grades', [], $locale) }}
            @foreach ($report['grade_bands'] as $band)
                {{ __('report.grade_from', ['grade' => $band['grade'], 'percent' => $formatMark($band['min_percent'])], $locale) }}{{ $band['meaning'] ? " ({$band['meaning']})" : '' }}{{ $loop->last ? '' : ' ·' }}
            @endforeach
        </p>
    @endif

    <h2>{{ __('report.attendance', ['from' => $report['exam_period']['starts_on'], 'to' => $report['exam_period']['ends_on']], $locale) }}</h2>
    <dl class="attendance">
        @foreach (['present', 'absent', 'late', 'leave'] as $status)
            <div>
                <dt>{{ __("report.{$status}", [], $locale) }}</dt>
                <dd>{{ $report['attendance'][$status] ?? 0 }}</dd>
            </div>
        @endforeach
    </dl>

    @if ($report['general_comment'])
        <h2>{{ __('report.general_comment', [], $locale) }}</h2>
        <p class="comment">{{ $report['general_comment'] }}</p>
    @endif

    <footer>
        {{ __('report.published_by', ['name' => $report['published_by'], 'date' => $formatDate($report['published_at'])], $locale) }}
        ·
        {{ __($report['correction'] ? 'report.corrected_version' : 'report.version', ['revision' => $report['revision']], $locale) }}
    </footer>
</body>
</html>
