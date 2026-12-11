<?php

namespace Tests\Feature\Api\V1;

use App\Models\ExamPeriod;
use App\Models\MonthlyReport;
use App\Models\ReportPublication;
use App\Models\Section;
use App\Models\Student;
use App\Models\Subject;
use App\Models\User;
use Database\Seeders\DemoSeeder;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Testing\TestResponse;
use Tests\Concerns\SendsRecordVersions;
use Tests\TestCase;

/**
 * Correcting a published report (planning report v1.1, section 5): the
 * published version never changes; the correction is a new version that
 * links to the one it replaces and records why. Families keep seeing the
 * published version until the correction is published.
 */
class ReportCorrectionsTest extends TestCase
{
    use RefreshDatabase;
    use SendsRecordVersions;

    private User $admin;

    private User $mathTeacher;

    private User $englishTeacher;

    private User $guardianOne;  // mother of S-0001

    private Section $section7A;

    private ExamPeriod $november;

    protected function setUp(): void
    {
        parent::setUp();
        $this->seed(DemoSeeder::class);
        $this->travelTo('2026-12-01 09:00:00');

        $this->admin = User::where('email', 'admin@carebridge.test')->first();
        $this->mathTeacher = User::where('email', 'math.teacher@carebridge.test')->first();
        $this->englishTeacher = User::where('email', 'english.teacher@carebridge.test')->first();
        $this->guardianOne = User::where('email', 'guardian.one@carebridge.test')->first();
        $this->section7A = Section::where('name', 'A')->whereHas('schoolClass', fn ($q) => $q->where('grade_level', 7))->first();
        $this->november = ExamPeriod::first();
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
            'exam_period_id' => $this->november->id,
            'records' => [['student_id' => $this->studentOne()->public_id, 'mark' => $mark]],
            ...($reason ? ['reason' => $reason] : []),
        ]));
    }

    private function url(MonthlyReport $report, string $action = ''): string
    {
        return "/api/v1/monthly-reports/{$report->public_id}".($action ? "/{$action}" : '');
    }

    private function familyUrl(MonthlyReport $report, string $query = ''): string
    {
        return "/api/v1/my/children/{$this->studentOne()->public_id}/reports/{$report->public_id}{$query}";
    }

    /** Student One: Mathematics 88 (a typing mistake for 68), English 74, published as revision 1. */
    private function publishedReport(): MonthlyReport
    {
        $this->mark($this->mathTeacher, 'MATH', 88)->assertOk();
        $this->mark($this->englishTeacher, 'ENG', 74)->assertOk();
        $report = MonthlyReport::where('student_id', $this->studentOne()->id)->firstOrFail();
        $this->actingAs($this->mathTeacher)->postJson($this->url($report, 'submit'))->assertOk();
        $this->actingAs($this->admin)->postJson($this->url($report, 'publish'))->assertOk();

        return $report;
    }

    private function reopen(MonthlyReport $report, string $reason = 'The Mathematics mark was typed as 88 instead of 68.'): TestResponse
    {
        return $this->actingAs($this->admin)->postJson($this->url($report, 'reopen'), ['reason' => $reason]);
    }

    public function test_an_administrator_reopens_a_published_report_for_correction(): void
    {
        $report = $this->publishedReport();

        $this->actingAs($this->admin)->getJson($this->url($report))->assertJsonPath('data.can.reopen', true);

        $this->reopen($report)
            ->assertOk()
            ->assertJsonPath('data.status', 'returned')
            ->assertJsonPath('data.revision', 1)
            ->assertJsonPath('data.return_reason', 'The Mathematics mark was typed as 88 instead of 68.')
            ->assertJsonPath('data.correction_reason', 'The Mathematics mark was typed as 88 instead of 68.')
            ->assertJsonPath('data.returned_by', 'Demo Administrator')
            ->assertJsonPath('data.can.reopen', false)
            ->assertJsonPath('data.can.publish', false);

        $this->assertDatabaseHas('audit_logs', ['action' => 'monthly_report.reopened']);

        // Teachers can now change the marks again.
        $this->actingAs($this->mathTeacher)->getJson($this->url($report))->assertJsonPath('data.can.edit', true);
    }

    public function test_reopening_needs_a_reason_a_published_report_and_a_reviewer(): void
    {
        $report = $this->publishedReport();

        // `return` stays for submitted reports; a published one is reopened instead.
        $this->actingAs($this->admin)->postJson($this->url($report, 'return'), ['reason' => 'Late change'])
            ->assertUnprocessable();
        $this->actingAs($this->admin)->postJson($this->url($report, 'reopen'), ['reason' => ''])
            ->assertUnprocessable()
            ->assertJsonValidationErrors(['reason' => 'Families will see this reason.']);
        $this->actingAs($this->mathTeacher)->postJson($this->url($report, 'reopen'), ['reason' => 'Mistake'])
            ->assertForbidden();

        $this->reopen($report)->assertOk();
        // Already being corrected: not published, so it cannot be reopened again.
        $this->reopen($report)->assertUnprocessable();
    }

    public function test_families_keep_the_published_version_while_it_is_corrected(): void
    {
        $report = $this->publishedReport();
        $this->reopen($report)->assertOk();
        $this->travelTo('2026-12-02 09:00:00');
        $this->mark($this->mathTeacher, 'MATH', 68, 'Typing mistake on the report')->assertOk();

        $this->actingAs($this->guardianOne)
            ->getJson("/api/v1/my/children/{$this->studentOne()->public_id}/reports")
            ->assertOk()
            ->assertJsonCount(1, 'data.reports')
            ->assertJsonPath('data.reports.0.revision', 1);

        $this->actingAs($this->guardianOne)->getJson($this->familyUrl($report))
            ->assertOk()
            ->assertJsonPath('data.revision', 1)
            ->assertJsonPath('data.subjects.1.name', 'Mathematics')
            ->assertJsonPath('data.subjects.1.mark', 88)
            ->assertJsonPath('data.correction', null);
    }

    public function test_the_corrected_version_supersedes_the_old_one_with_the_reason(): void
    {
        $report = $this->publishedReport();
        $first = ReportPublication::sole();
        $firstSnapshot = $first->snapshot;

        $this->reopen($report)->assertOk();
        $this->travelTo('2026-12-02 09:00:00');
        $this->mark($this->mathTeacher, 'MATH', 68, 'Typing mistake on the report')->assertOk();
        $this->actingAs($this->mathTeacher)->postJson($this->url($report, 'submit'))->assertOk();
        $this->actingAs($this->admin)->postJson($this->url($report, 'publish'))
            ->assertOk()
            ->assertJsonPath('data.status', 'published')
            ->assertJsonPath('data.revision', 2)
            ->assertJsonPath('data.correction_reason', null)
            ->assertJsonPath('data.publications.0.revision', 2)
            ->assertJsonPath('data.publications.0.correction_reason', 'The Mathematics mark was typed as 88 instead of 68.')
            ->assertJsonPath('data.publications.1.correction_reason', null);

        $second = ReportPublication::where('revision', 2)->sole();
        $this->assertSame($first->id, $second->supersedes_id);
        $this->assertSame('The Mathematics mark was typed as 88 instead of 68.', $second->correction_reason);
        $this->assertSame([
            'reason' => 'The Mathematics mark was typed as 88 instead of 68.',
            'replaces_revision' => 1,
            'replaces_published_at' => $first->published_at->toIso8601String(),
        ], $second->snapshot['correction']);

        // The first version is never changed.
        $this->assertSame($firstSnapshot, $first->fresh()->snapshot);
        $this->assertNull($firstSnapshot['correction']);
    }

    public function test_families_see_the_correction_and_can_open_the_earlier_version(): void
    {
        $report = $this->publishedReport();
        $this->reopen($report)->assertOk();
        $this->travelTo('2026-12-02 09:00:00');
        $this->mark($this->mathTeacher, 'MATH', 68, 'Typing mistake on the report')->assertOk();
        $this->actingAs($this->mathTeacher)->postJson($this->url($report, 'submit'))->assertOk();
        $this->actingAs($this->admin)->postJson($this->url($report, 'publish'))->assertOk();

        $this->actingAs($this->guardianOne)->getJson($this->familyUrl($report))
            ->assertOk()
            ->assertJsonPath('data.revision', 2)
            ->assertJsonPath('data.latest_revision', 2)
            ->assertJsonPath('data.subjects.1.mark', 68)
            ->assertJsonPath('data.correction.reason', 'The Mathematics mark was typed as 88 instead of 68.')
            ->assertJsonPath('data.correction.replaces_revision', 1)
            ->assertJsonPath('data.revisions.0.revision', 2)
            ->assertJsonPath('data.revisions.0.correction_reason', 'The Mathematics mark was typed as 88 instead of 68.')
            ->assertJsonPath('data.revisions.1.revision', 1);

        $this->actingAs($this->guardianOne)->getJson($this->familyUrl($report, '?revision=1'))
            ->assertOk()
            ->assertJsonPath('data.revision', 1)
            ->assertJsonPath('data.latest_revision', 2)
            ->assertJsonPath('data.subjects.1.mark', 88);

        $this->actingAs($this->guardianOne)->getJson($this->familyUrl($report, '?revision=3'))->assertNotFound();
    }

    public function test_a_return_during_the_correction_keeps_the_correction_reason(): void
    {
        $report = $this->publishedReport();
        $this->reopen($report)->assertOk();
        $this->actingAs($this->mathTeacher)->postJson($this->url($report, 'submit'))->assertOk();
        $this->actingAs($this->admin)->postJson($this->url($report, 'return'), ['reason' => 'The mark is still 88.'])
            ->assertOk()
            ->assertJsonPath('data.return_reason', 'The mark is still 88.')
            ->assertJsonPath('data.correction_reason', 'The Mathematics mark was typed as 88 instead of 68.');

        $this->travelTo('2026-12-02 09:00:00');
        $this->mark($this->mathTeacher, 'MATH', 68, 'Typing mistake on the report')->assertOk();
        $this->actingAs($this->mathTeacher)->postJson($this->url($report, 'submit'))->assertOk();
        $this->actingAs($this->admin)->postJson($this->url($report, 'publish'))->assertOk();

        $this->assertSame(
            'The Mathematics mark was typed as 88 instead of 68.',
            ReportPublication::where('revision', 2)->value('correction_reason'),
        );
    }

    public function test_another_familys_guardian_cannot_see_any_version(): void
    {
        $report = $this->publishedReport();
        $other = User::where('email', 'guardian.two@carebridge.test')->first();

        $this->actingAs($other)->getJson($this->familyUrl($report, '?revision=1'))->assertNotFound();
    }
}
