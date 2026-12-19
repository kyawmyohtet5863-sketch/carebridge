<?php

namespace Tests\Feature\Api\V1;

use App\Models\AcademicYear;
use App\Models\AccessGrant;
use App\Models\AuditLog;
use App\Models\ExamPeriod;
use App\Models\MonthlyReport;
use App\Models\Section;
use App\Models\Student;
use App\Models\Subject;
use App\Models\User;
use Database\Seeders\DemoSeeder;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Facades\Http;
use Illuminate\Testing\TestResponse;
use Tests\Concerns\SendsRecordVersions;
use Tests\TestCase;

/**
 * Published -> Archived (planning report v1.1, section 5): when a later year
 * is made current, last year's published reports are archived. Families and
 * staff still read them; only the Main Admin may reopen one for a correction.
 */
class ArchivedReportsTest extends TestCase
{
    use RefreshDatabase;
    use SendsRecordVersions;

    private User $admin;

    private User $office7A;

    private User $mathTeacher;

    private User $englishTeacher;

    private User $guardianOne;

    private Section $section7A;

    protected function setUp(): void
    {
        parent::setUp();
        $this->seed(DemoSeeder::class);
        $this->travelTo('2026-12-01 09:00:00');

        $this->admin = User::where('email', 'admin@carebridge.test')->first();
        $this->office7A = User::where('email', 'office.7a@carebridge.test')->first();
        $this->mathTeacher = User::where('email', 'math.teacher@carebridge.test')->first();
        $this->englishTeacher = User::where('email', 'english.teacher@carebridge.test')->first();
        $this->guardianOne = User::where('email', 'guardian.one@carebridge.test')->first();
        $this->section7A = Section::where('name', 'A')->whereHas('schoolClass', fn ($q) => $q->where('grade_level', 7))->first();
    }

    private function studentOne(): Student
    {
        return Student::where('student_number', 'S-0001')->first();
    }

    private function mark(User $teacher, string $subject, float $mark, ?string $reason = null): TestResponse
    {
        return $this->actingAs($teacher)->postJson('/api/v1/results/bulk', $this->withMarkVersions([
            'section_id' => $this->section7A->id,
            'subject_id' => Subject::where('code', $subject)->value('id'),
            'exam_period_id' => ExamPeriod::first()->id,
            'records' => [['student_id' => $this->studentOne()->public_id, 'mark' => $mark]],
            ...($reason ? ['reason' => $reason] : []),
        ]));
    }

    private function url(MonthlyReport $report, string $action = ''): string
    {
        return "/api/v1/monthly-reports/{$report->public_id}".($action ? "/{$action}" : '');
    }

    private function publishedReport(): MonthlyReport
    {
        $this->mark($this->mathTeacher, 'MATH', 88)->assertOk();
        $this->mark($this->englishTeacher, 'ENG', 74)->assertOk();
        $report = MonthlyReport::where('student_id', $this->studentOne()->id)->firstOrFail();
        $this->actingAs($this->mathTeacher)->postJson($this->url($report, 'submit'))->assertOk();
        $this->actingAs($this->admin)->postJson($this->url($report, 'publish'))->assertOk();

        return $report;
    }

    /** 2027-2028 becomes the current year: 2026-2027's reports are last year's. */
    private function startNextYear(): TestResponse
    {
        return $this->actingAs($this->admin)->postJson('/api/v1/academic-years', [
            'name' => '2027-2028', 'starts_on' => '2027-06-01', 'ends_on' => '2028-03-31', 'is_current' => true,
        ]);
    }

    public function test_making_a_later_year_current_archives_last_years_reports_and_undoing_it_restores_them(): void
    {
        $report = $this->publishedReport();

        $this->actingAs($this->admin)->postJson('/api/v1/academic-years', [
            'name' => '2027-2028', 'starts_on' => '2027-06-01', 'ends_on' => '2028-03-31',
        ])->assertCreated();
        $this->assertSame('published', $report->fresh()->status->value);   // not current yet

        $next = AcademicYear::where('name', '2027-2028')->first();
        $this->actingAs($this->admin)->putJson("/api/v1/academic-years/{$next->id}", [
            'name' => '2027-2028', 'starts_on' => '2027-06-01', 'ends_on' => '2028-03-31', 'is_current' => true,
        ])->assertOk();
        $this->assertSame('archived', $report->fresh()->status->value);
        $log = AuditLog::where('action', 'academic_year.reports_archived')->sole();
        $this->assertSame(['archived' => 1, 'restored' => 0], $log->new_values);

        // Marked current by mistake: making 2026-2027 current again publishes them again.
        $this->actingAs($this->admin)->putJson('/api/v1/academic-years/'.$report->section->academic_year_id, [
            'name' => '2026-2027', 'starts_on' => '2026-06-01', 'ends_on' => '2027-03-31', 'is_current' => true,
        ])->assertOk();
        $this->assertSame('published', $report->fresh()->status->value);
    }

    public function test_families_and_staff_still_read_an_archived_report(): void
    {
        $report = $this->publishedReport();
        $this->startNextYear()->assertCreated();

        $child = $this->studentOne()->public_id;
        $this->actingAs($this->guardianOne)->getJson("/api/v1/my/children/{$child}/reports")
            ->assertOk()
            ->assertJsonPath('data.reports.0.id', $report->public_id)
            ->assertJsonPath('data.reports.0.archived', true);
        $this->actingAs($this->guardianOne)->getJson("/api/v1/my/children/{$child}/reports/{$report->public_id}")
            ->assertOk()
            ->assertJsonPath('data.archived', true)
            ->assertJsonPath('data.revision', 1);
        Http::fake(['*' => Http::response('%PDF-1.7 archived', 200, ['Content-Type' => 'application/pdf'])]);
        $this->actingAs($this->guardianOne)->get("/api/v1/my/children/{$child}/reports/{$report->public_id}/pdf")->assertOk();

        $this->actingAs($this->admin)->getJson($this->url($report))
            ->assertOk()
            ->assertJsonPath('data.status', 'archived')
            ->assertJsonPath('data.can.reopen', true)
            ->assertJsonPath('data.can.publish', false);
    }

    public function test_only_the_main_admin_reopens_an_archived_report(): void
    {
        foreach (['reports.review', 'reports.publish'] as $capability) {
            AccessGrant::create([
                'user_id' => $this->office7A->id, 'capability' => $capability, 'section_id' => $this->section7A->id,
                'reason' => 'Test', 'granted_by' => $this->admin->id,
            ]);
        }
        $report = $this->publishedReport();

        // This year's report: the Sub-admin may reopen it.
        $this->actingAs($this->office7A)->getJson($this->url($report))->assertJsonPath('data.can.reopen', true);

        $this->startNextYear()->assertCreated();
        $this->actingAs($this->office7A)->getJson($this->url($report))->assertJsonPath('data.can.reopen', false);
        $this->actingAs($this->office7A)->postJson($this->url($report, 'reopen'), ['reason' => 'Mistake'])
            ->assertForbidden();
        $this->assertSame('archived', $report->fresh()->status->value);

        $this->actingAs($this->admin)->postJson($this->url($report, 'reopen'), ['reason' => 'Mathematics was 68, not 88.'])
            ->assertOk()
            ->assertJsonPath('data.status', 'returned')
            ->assertJsonPath('data.correction_reason', 'Mathematics was 68, not 88.');
    }

    public function test_a_corrected_archived_report_goes_back_to_the_archive_when_published(): void
    {
        $report = $this->publishedReport();
        $this->startNextYear()->assertCreated();
        $this->actingAs($this->admin)->postJson($this->url($report, 'reopen'), ['reason' => 'Mathematics was 68, not 88.'])->assertOk();

        $this->mark($this->mathTeacher, 'MATH', 68, 'Typing mistake')->assertOk();
        $this->actingAs($this->mathTeacher)->postJson($this->url($report, 'submit'))->assertOk();
        $this->actingAs($this->admin)->postJson($this->url($report, 'publish'))
            ->assertOk()
            ->assertJsonPath('data.status', 'archived')
            ->assertJsonPath('data.revision', 2);

        $this->actingAs($this->guardianOne)
            ->getJson("/api/v1/my/children/{$this->studentOne()->public_id}/reports/{$report->public_id}")
            ->assertJsonPath('data.revision', 2)
            ->assertJsonPath('data.archived', true);
    }

    public function test_this_years_reports_are_published_as_usual(): void
    {
        $report = $this->publishedReport();

        $this->assertSame('published', $report->fresh()->status->value);
        $this->assertSame(0, AuditLog::where('action', 'academic_year.reports_archived')->count());
    }
}
