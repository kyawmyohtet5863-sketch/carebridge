<?php

namespace App\Services;

use App\Enums\Locale;
use App\Exceptions\PdfUnavailableException;
use App\Models\Branding;
use App\Models\ReportPublication;
use App\Models\SchoolSetting;
use App\Models\User;
use Carbon\CarbonImmutable;
use Illuminate\Http\Client\ConnectionException;
use Illuminate\Support\Facades\Http;
use Illuminate\Support\Str;
use RuntimeException;
use Symfony\Component\HttpFoundation\Response;

/**
 * A published report version as a PDF (planning report v1.1, sections 5 and 7).
 *
 * - Only publications are exported, never live or unpublished data. Who may
 *   export is decided by the controllers, exactly as for the screen.
 * - The page is HTML (resources/views/reports/pdf.blade.php) turned into PDF
 *   by Gotenberg (Chromium), which shapes Myanmar correctly. The Myanmar font
 *   is sent with the page and embedded in the PDF.
 * - Labels follow the reader's language; names, marks and comments are
 *   printed as written.
 * - The heading uses the school's published branding at the time of export.
 *   It is not part of the report's content, so old versions get it too.
 * - Every export is audited as `report_publication.exported`.
 */
class ReportPdf
{
    public const FONT_FILE = 'NotoSansMyanmar-Variable.ttf';

    public function __construct(private readonly AuditLogger $audit) {}

    /** The reader's language: as asked (`?lang=`), else their account's, else the school default. */
    public function localeFor(User $user, ?string $requested): Locale
    {
        return Locale::tryFrom((string) $requested)
            ?? Locale::tryFrom((string) $user->locale)
            ?? SchoolSetting::current()->default_locale;
    }

    public function html(ReportPublication $publication, Locale $locale): string
    {
        $timezone = config('school.timezone');
        $branding = Branding::current();

        return view('reports.pdf', [
            'report' => $publication->presentedSnapshot(),
            'latestRevision' => (int) $publication->report->publications()->max('revision'),
            'locale' => $locale->value,
            'fontFile' => self::FONT_FILE,
            'schoolName' => $branding->displayName(),
            'logo' => $branding->logo?->dataUri(),
            'colors' => $branding->colors(),
            // "2 December 2026" / "2 ဒီဇင်ဘာ 2026": Western digits, as on screen.
            'formatDate' => fn (string $iso) => CarbonImmutable::parse($iso)->setTimezone($timezone)
                ->locale($locale->value)->isoFormat('D MMMM YYYY'),
            // 88.0 => "88", 72.5 => "72.5"
            'formatMark' => fn (float|int $value) => rtrim(rtrim(number_format((float) $value, 2, '.', ''), '0'), '.'),
        ])->render();
    }

    /** The PDF bytes. Throws PdfUnavailableException when the PDF service fails. */
    public function render(ReportPublication $publication, Locale $locale): string
    {
        $config = config('services.gotenberg');

        try {
            $response = Http::timeout($config['timeout'])
                ->attach('files', $this->html($publication, $locale), 'index.html', ['Content-Type' => 'text/html; charset=utf-8'])
                ->attach('files', file_get_contents(resource_path('fonts/'.self::FONT_FILE)), self::FONT_FILE)
                ->post(rtrim($config['url'], '/').'/forms/chromium/convert/html', [
                    'preferCssPageSize' => 'true',
                    'printBackground' => 'true',
                ]);
        } catch (ConnectionException $e) {
            report($e);
            throw new PdfUnavailableException('The PDF service is not reachable.', previous: $e);
        }

        if (! $response->successful() || ! str_starts_with($response->body(), '%PDF')) {
            report(new RuntimeException("The PDF service answered {$response->status()}."));
            throw new PdfUnavailableException("The PDF service answered {$response->status()}.");
        }

        return $response->body();
    }

    /** Make the PDF, audit the export, and return it as a download. */
    public function download(ReportPublication $publication, Locale $locale): Response
    {
        $pdf = $this->render($publication, $locale);
        $this->audit->record('report_publication.exported', $publication, null, [
            'revision' => $publication->revision,
            'locale' => $locale->value,
        ]);

        $snapshot = $publication->snapshot;
        $filename = sprintf(
            'report-%s-%s-v%d.pdf',
            Str::slug($snapshot['student']['student_number']),
            Str::slug($snapshot['exam_period']['name']) ?: 'period',
            $publication->revision,
        );

        return response($pdf, 200, [
            'Content-Type' => 'application/pdf',
            'Content-Disposition' => "attachment; filename=\"{$filename}\"",
            // A child's report: never kept by shared caches.
            'Cache-Control' => 'private, no-store',
        ]);
    }
}
