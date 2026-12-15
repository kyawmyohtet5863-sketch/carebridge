<?php

namespace Tests\Feature\Api\V1;

use App\Models\ExamPeriod;
use App\Models\MonthlyReport;
use App\Models\Section;
use App\Models\Student;
use App\Models\Subject;
use App\Models\User;
use App\Services\BrandPalette;
use Database\Seeders\DemoSeeder;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Http\Client\ConnectionException;
use Illuminate\Http\Client\Request as SentRequest;
use Illuminate\Http\UploadedFile;
use Illuminate\Support\Facades\Http;
use Illuminate\Testing\TestResponse;
use Tests\Concerns\SendsRecordVersions;
use Tests\TestCase;

/**
 * Report PDF export (planning report v1.1, sections 5, 7 and 9): the same
 * access as on screen, published versions only, labels in the reader's
 * language, and the Myanmar font sent with the page. The PDF service is faked.
 */
class ReportPdfTest extends TestCase
{
    use RefreshDatabase;
    use SendsRecordVersions;

    private const PDF_URL = 'http://pdf.test/forms/chromium/convert/html';

    private User $admin;

    private User $mathTeacher;     // Grade 7 A and Grade 8 A

    private User $englishTeacher;  // Grade 7 A only

    private User $guardianOne;     // mother of S-0001 (Grade 7 A)

    private User $guardianTwo;     // father of S-0002

    private Section $section7A;

    private ExamPeriod $november;

    protected function setUp(): void
    {
        parent::setUp();
        $this->seed(DemoSeeder::class);
        $this->travelTo('2026-12-01 09:00:00');
        config(['services.gotenberg.url' => 'http://pdf.test']);
        Http::preventStrayRequests();

        $this->admin = User::where('email', 'admin@carebridge.test')->first();
        $this->mathTeacher = User::where('email', 'math.teacher@carebridge.test')->first();
        $this->englishTeacher = User::where('email', 'english.teacher@carebridge.test')->first();
        $this->guardianOne = User::where('email', 'guardian.one@carebridge.test')->first();
        $this->guardianTwo = User::where('email', 'guardian.two@carebridge.test')->first();
        $this->section7A = Section::where('name', 'A')->whereHas('schoolClass', fn ($q) => $q->where('grade_level', 7))->first();
        $this->november = ExamPeriod::first();
    }

    private function fakePdfService(): void
    {
        Http::fake([self::PDF_URL => Http::response('%PDF-1.7 fake report', 200, ['Content-Type' => 'application/pdf'])]);
    }

    private function studentOne(): Student
    {
        return Student::where('student_number', 'S-0001')->first();
    }

    /** @param array<string, mixed> $extra more fields for the record */
    private function mark(User $teacher, string $subject, ?float $mark, array $extra = [], ?string $reason = null): void
    {
        $this->actingAs($teacher)->postJson('/api/v1/results/bulk', $this->withMarkVersions([
            'section_id' => $this->section7A->id,
            'subject_id' => Subject::where('code', $subject)->value('id'),
            'exam_period_id' => $this->november->id,
            'records' => [['student_id' => $this->studentOne()->public_id, 'mark' => $mark, ...$extra]],
            ...($reason ? ['reason' => $reason] : []),
        ]))->assertOk();
    }

    /** Student One: Mathematics 88 with a comment, English not assessed; submitted, not yet published. */
    private function submittedReport(): MonthlyReport
    {
        $this->mark($this->mathTeacher, 'MATH', 88, ['comment' => 'Strong algebra work <b>&</b> steady effort.']);
        $this->mark($this->englishTeacher, 'ENG', null, ['not_assessed' => true]);
        $report = MonthlyReport::where('student_id', $this->studentOne()->id)->firstOrFail();
        $this->actingAs($this->mathTeacher)->postJson("/api/v1/monthly-reports/{$report->public_id}/submit")->assertOk();

        return $report;
    }

    private function publishedReport(): MonthlyReport
    {
        $report = $this->submittedReport();
        $this->actingAs($this->admin)->postJson("/api/v1/monthly-reports/{$report->public_id}/publish")->assertOk();

        return $report;
    }

    private function familyPdf(User $guardian, MonthlyReport $report, string $query = ''): TestResponse
    {
        return $this->actingAs($guardian)
            ->get("/api/v1/my/children/{$this->studentOne()->public_id}/reports/{$report->public_id}/pdf{$query}");
    }

    /** The HTML page sent to the PDF service in the last request. */
    private function sentHtml(): string
    {
        $html = null;
        Http::assertSent(function (SentRequest $request) use (&$html) {
            foreach ($request->data() as $part) {
                if (($part['filename'] ?? null) === 'index.html') {
                    $html = $part['contents'];
                }
            }

            return $request->url() === self::PDF_URL;
        });

        return (string) $html;
    }

    public function test_a_guardian_downloads_their_childs_published_report(): void
    {
        $this->fakePdfService();
        $report = $this->publishedReport();

        $response = $this->familyPdf($this->guardianOne, $report)->assertOk();
        $this->assertSame('application/pdf', $response->headers->get('Content-Type'));
        $this->assertSame('attachment; filename="report-s-0001-november-2026-v1.pdf"', $response->headers->get('Content-Disposition'));
        $this->assertStringContainsString('no-store', $response->headers->get('Cache-Control'));
        $this->assertSame('%PDF-1.7 fake report', $response->getContent());

        // The page and the Myanmar font are sent together.
        Http::assertSent(function (SentRequest $request) {
            $files = array_column($request->data(), 'filename');

            return $files === ['index.html', 'NotoSansMyanmar-Variable.ttf'];
        });

        $html = $this->sentHtml();
        $this->assertStringContainsString('<html lang="en">', $html);
        $this->assertStringContainsString('Monthly report · November 2026', $html);
        $this->assertStringContainsString('Demo Student One', $html);
        $this->assertStringContainsString('88 / 100', $html);
        $this->assertStringContainsString('Not assessed', $html);
        $this->assertStringContainsString('Published by Demo Administrator on 1 December 2026', $html);
        // Text people wrote is escaped, never interpreted as HTML.
        $this->assertStringContainsString('Strong algebra work &lt;b&gt;&amp;&lt;/b&gt; steady effort.', $html);

        $this->assertDatabaseHas('audit_logs', ['action' => 'report_publication.exported', 'user_id' => $this->guardianOne->id]);
    }

    public function test_the_heading_uses_the_published_branding(): void
    {
        $this->fakePdfService();
        $report = $this->publishedReport();
        $this->actingAs($this->admin)->putJson('/api/v1/branding/draft', [
            'revision' => 1, 'name' => 'Demo <i>Hill</i> School', 'primary_color' => '#7a1f5c', 'accent_color' => null,
        ])->assertOk();
        $this->actingAs($this->admin)->post('/api/v1/branding/draft/logo', [
            'revision' => 2, 'logo' => UploadedFile::fake()->createWithContent('logo.png', BrandingTest::png()),
        ])->assertOk();

        // A draft never reaches a family.
        $this->familyPdf($this->guardianOne, $report)->assertOk();
        $this->assertStringContainsString('<span>CareBridge</span>', $this->sentHtml());
        $this->assertStringNotContainsString('data:image/png', $this->sentHtml());

        $this->actingAs($this->admin)->postJson('/api/v1/branding/publish', ['revision' => 3])->assertOk();
        $this->familyPdf($this->guardianOne, $report)->assertOk();
        $html = $this->sentHtml();
        $this->assertStringContainsString('<span>Demo &lt;i&gt;Hill&lt;/i&gt; School</span>', $html);
        $this->assertStringContainsString('<img src="data:image/png;base64,'.base64_encode(BrandingTest::png()).'"', $html);
        $this->assertStringContainsString('color: '.BrandPalette::for('primary', '#7a1f5c')['800'], $html);
    }

    public function test_labels_follow_the_readers_language(): void
    {
        $this->fakePdfService();
        $report = $this->publishedReport();

        $this->familyPdf($this->guardianOne, $report, '?lang=my')->assertOk();
        $html = $this->sentHtml();
        $this->assertStringContainsString('<html lang="my">', $html);
        $this->assertStringContainsString('လစဉ် အစီရင်ခံစာ · November 2026', $html);
        $this->assertStringContainsString('အကဲဖြတ်ခြင်း မပြုလုပ်ရ', $html);
        $this->assertStringContainsString('1 ဒီဇင်ဘာ 2026', $html);
        // Names and comments are printed as written.
        $this->assertStringContainsString('Demo Student One', $html);
    }

    public function test_without_a_choice_the_accounts_language_is_used(): void
    {
        $this->fakePdfService();
        $report = $this->publishedReport();
        $this->guardianOne->forceFill(['locale' => 'my'])->save();

        $this->familyPdf($this->guardianOne, $report)->assertOk();
        $this->assertStringContainsString('<html lang="my">', $this->sentHtml());
    }

    public function test_an_unknown_language_is_refused(): void
    {
        $this->fakePdfService();
        $report = $this->publishedReport();

        $this->actingAs($this->guardianOne)
            ->getJson("/api/v1/my/children/{$this->studentOne()->public_id}/reports/{$report->public_id}/pdf?lang=fr")
            ->assertUnprocessable()
            ->assertJsonValidationErrors('lang');
        Http::assertNothingSent();
    }

    public function test_families_cannot_export_unpublished_or_other_childrens_reports(): void
    {
        $this->fakePdfService();
        $report = $this->submittedReport();

        $this->familyPdf($this->guardianOne, $report)->assertNotFound();

        $this->actingAs($this->admin)->postJson("/api/v1/monthly-reports/{$report->public_id}/publish")->assertOk();
        $this->familyPdf($this->guardianTwo, $report)->assertNotFound();
        $this->familyPdf($this->guardianOne, $report, '?revision=2')->assertNotFound();

        Http::assertNothingSent();
    }

    public function test_an_earlier_version_says_it_was_replaced(): void
    {
        $this->fakePdfService();
        $report = $this->publishedReport();
        $this->actingAs($this->admin)->postJson("/api/v1/monthly-reports/{$report->public_id}/reopen", ['reason' => 'Wrong Mathematics mark.'])->assertOk();
        $this->travelTo('2026-12-02 09:00:00');
        $this->mark($this->mathTeacher, 'MATH', 68, reason: 'Typing mistake');
        $this->actingAs($this->mathTeacher)->postJson("/api/v1/monthly-reports/{$report->public_id}/submit")->assertOk();
        $this->actingAs($this->admin)->postJson("/api/v1/monthly-reports/{$report->public_id}/publish")->assertOk();

        $this->familyPdf($this->guardianOne, $report)->assertOk()
            ->assertHeader('Content-Disposition', 'attachment; filename="report-s-0001-november-2026-v2.pdf"');
        $latest = $this->sentHtml();
        $this->assertStringContainsString('This report was corrected', $latest);
        $this->assertStringContainsString('Reason: Wrong Mathematics mark.', $latest);
        $this->assertStringContainsString('68 / 100', $latest);
        $this->assertStringContainsString('Version 2 (corrected)', $latest);

        Http::fake([self::PDF_URL => Http::response('%PDF-1.7 earlier', 200)]);
        $this->familyPdf($this->guardianOne, $report, '?revision=1')->assertOk();
        $earlier = $this->sentHtml();
        $this->assertStringContainsString('This is an earlier version', $earlier);
        $this->assertStringContainsString('Version 2 is the current version.', $earlier);
        $this->assertStringContainsString('88 / 100', $earlier);
    }

    public function test_staff_who_see_the_report_can_export_published_versions(): void
    {
        $this->fakePdfService();
        $report = $this->submittedReport();
        $url = "/api/v1/monthly-reports/{$report->public_id}/pdf";

        // Not published: drafts and submitted reports never leave as files.
        $this->actingAs($this->admin)->get($url)->assertNotFound();

        $this->actingAs($this->admin)->postJson("/api/v1/monthly-reports/{$report->public_id}/publish")->assertOk();
        $this->actingAs($this->admin)->get($url)->assertOk()->assertHeader('Content-Type', 'application/pdf');
        $this->actingAs($this->englishTeacher)->get($url.'?lang=my')->assertOk();
        $this->actingAs($this->guardianOne)->get($url)->assertForbidden();

        // A teacher of another section only.
        $other = User::factory()->create(['role' => 'teacher']);
        $this->actingAs($other)->get($url)->assertForbidden();
    }

    public function test_a_failing_pdf_service_is_reported_as_unavailable(): void
    {
        $report = $this->publishedReport();

        Http::fake([self::PDF_URL => fn () => throw new ConnectionException('Connection refused')]);
        $this->familyPdf($this->guardianOne, $report)
            ->assertStatus(503)
            ->assertJsonPath('code', 'pdf_unavailable');

        Http::fake([self::PDF_URL => Http::response('Chromium crashed', 500)]);
        $this->familyPdf($this->guardianOne, $report)->assertStatus(503);

        $this->assertDatabaseMissing('audit_logs', ['action' => 'report_publication.exported']);
    }
}
