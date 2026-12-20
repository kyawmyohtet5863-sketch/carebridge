<?php

namespace Tests\Feature\Api\V1;

use App\Models\AssessmentResult;
use App\Models\AttendanceRecord;
use App\Models\ExamPeriod;
use App\Models\MonthlyReport;
use App\Models\Section;
use App\Models\Student;
use App\Models\Subject;
use App\Models\User;
use Database\Seeders\DemoSeeder;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Tests\Concerns\SendsRecordVersions;
use Tests\TestCase;

class ParentPortalTest extends TestCase
{
    use RefreshDatabase;
    use SendsRecordVersions;

    private User $admin;

    private User $mathTeacher;

    private User $englishTeacher;

    private User $guardianOne;  // mother of S-0001 (Grade 7 A) and S-0003 (Grade 8 A)

    private User $guardianTwo;  // father of S-0002 (Grade 7 A)

    protected function setUp(): void
    {
        parent::setUp();
        $this->seed(DemoSeeder::class);
        $this->travelTo('2026-12-01 09:00:00');

        $this->admin = User::where('email', 'admin@carebridge.test')->first();
        $this->mathTeacher = User::where('email', 'math.teacher@carebridge.test')->first();
        $this->englishTeacher = User::where('email', 'english.teacher@carebridge.test')->first();
        $this->guardianOne = User::where('email', 'guardian.one@carebridge.test')->first();
        $this->guardianTwo = User::where('email', 'guardian.two@carebridge.test')->first();
    }

    private function student(string $number): Student
    {
        return Student::where('student_number', $number)->first();
    }

    private function mark(User $teacher, string $subject, string $number, float $mark, int $grade = 7): void
    {
        $this->actingAs($teacher)->postJson('/api/v1/results/bulk', $this->withMarkVersions([
            'section_id' => Section::whereHas('schoolClass', fn ($q) => $q->where('grade_level', $grade))->where('name', 'A')->value('id'),
            'subject_id' => Subject::where('code', $subject)->value('id'),
            'exam_period_id' => ExamPeriod::value('id'),
            'records' => [['student_id' => $this->student($number)->public_id, 'mark' => $mark, 'comment' => "{$subject} comment"]],
        ]))->assertOk();
    }

    /** Demo Student One's November report, marked, submitted, and published. */
    private function publishedReport(): MonthlyReport
    {
        $this->mark($this->mathTeacher, 'MATH', 'S-0001', 88);
        $this->mark($this->englishTeacher, 'ENG', 'S-0001', 74);
        $report = MonthlyReport::where('student_id', $this->student('S-0001')->id)->firstOrFail();
        $this->actingAs($this->mathTeacher)->postJson("/api/v1/monthly-reports/{$report->public_id}/submit")->assertOk();
        $this->actingAs($this->admin)->postJson("/api/v1/monthly-reports/{$report->public_id}/publish")->assertOk();

        return $report;
    }

    private function childUrl(string $number, string $rest = ''): string
    {
        return "/api/v1/my/children/{$this->student($number)->public_id}{$rest}";
    }

    // --- Children --------------------------------------------------------

    public function test_a_guardian_sees_only_their_own_children(): void
    {
        $this->publishedReport();

        $this->actingAs($this->guardianOne)->getJson('/api/v1/my/children')
            ->assertOk()
            ->assertJsonCount(2, 'data')
            ->assertJsonPath('data.0.name', 'Demo Student One')
            ->assertJsonPath('data.0.relationship', 'mother')
            ->assertJsonPath('data.0.section.class.name', 'Grade 7')
            ->assertJsonPath('data.0.published_reports_count', 1)
            ->assertJsonPath('data.1.name', 'Demo Student Three')
            ->assertJsonPath('data.1.published_reports_count', 0);

        $this->actingAs($this->guardianTwo)->getJson('/api/v1/my/children')
            ->assertOk()
            ->assertJsonCount(1, 'data')
            ->assertJsonPath('data.0.name', 'Demo Student Two');
    }

    public function test_staff_cannot_use_the_parent_endpoints(): void
    {
        $this->actingAs($this->admin)->getJson('/api/v1/my/children')->assertForbidden();
        $this->actingAs($this->mathTeacher)->getJson($this->childUrl('S-0001', '/reports'))->assertForbidden();
    }

    // --- Reports ---------------------------------------------------------

    public function test_only_published_reports_are_listed(): void
    {
        $this->publishedReport();
        // Demo Student Three has a draft report (a mark, never submitted).
        $this->mark($this->mathTeacher, 'MATH', 'S-0003', 91, grade: 8);

        $this->actingAs($this->guardianOne)->getJson($this->childUrl('S-0001', '/reports'))
            ->assertOk()
            ->assertJsonCount(1, 'data.reports')
            ->assertJsonPath('data.reports.0.exam_period.name', 'November 2026')
            ->assertJsonPath('data.reports.0.revision', 1);

        $this->actingAs($this->guardianOne)->getJson($this->childUrl('S-0003', '/reports'))
            ->assertOk()
            ->assertJsonCount(0, 'data.reports');
    }

    public function test_an_unpublished_report_is_not_found_even_with_its_id(): void
    {
        $this->mark($this->mathTeacher, 'MATH', 'S-0001', 88);
        $this->mark($this->englishTeacher, 'ENG', 'S-0001', 74);
        $report = MonthlyReport::firstOrFail();
        $this->actingAs($this->mathTeacher)->postJson("/api/v1/monthly-reports/{$report->public_id}/submit")->assertOk();

        // Submitted, waiting for approval: still invisible.
        $this->actingAs($this->guardianOne)->getJson($this->childUrl('S-0001', "/reports/{$report->public_id}"))
            ->assertNotFound();
    }

    public function test_the_guardian_sees_the_published_snapshot_not_live_marks(): void
    {
        $report = $this->publishedReport();
        // Simulate a later change to the live data (for example a database fix).
        AssessmentResult::where('student_id', $report->student_id)->update(['mark' => 10]);

        $this->actingAs($this->guardianOne)->getJson($this->childUrl('S-0001', "/reports/{$report->public_id}"))
            ->assertOk()
            ->assertJsonPath('data.id', $report->public_id)
            ->assertJsonPath('data.revision', 1)
            ->assertJsonPath('data.published_by', 'Demo Administrator')
            ->assertJsonPath('data.exam_period.name', 'November 2026')
            ->assertJsonPath('data.subjects.0.name', 'English')
            ->assertJsonPath('data.subjects.0.mark', 74)
            ->assertJsonPath('data.subjects.1.mark', 88)
            ->assertJsonPath('data.subjects.1.comment', 'MATH comment')
            ->assertJsonPath('data.revisions.0.revision', 1);
    }

    public function test_the_report_list_carries_the_published_marks(): void
    {
        $report = $this->publishedReport();
        // A change that has not been published is not shown.
        AssessmentResult::where('student_id', $report->student_id)->update(['mark' => 10]);

        $listed = $this->actingAs($this->guardianOne)->getJson($this->childUrl('S-0001', '/reports'))->assertOk()
            ->assertJsonPath('data.reports.0.academic_year', '2026-2027')->json('data.reports.0.subjects');
        $this->assertSame(['ENG' => 74, 'MATH' => 88], array_map(intval(...), array_column($listed, 'mark', 'code')));
        // Marks only: comments belong to the report itself.
        $this->assertEqualsCanonicalizing(['code', 'name', 'mark', 'not_assessed', 'max_mark'], array_keys($listed[0]));

        $this->actingAs($this->guardianTwo)->getJson($this->childUrl('S-0001', '/reports'))->assertNotFound();
    }

    public function test_another_familys_child_is_not_found(): void
    {
        $report = $this->publishedReport(); // Demo Student One, not Guardian Two's child

        $this->actingAs($this->guardianTwo)->getJson($this->childUrl('S-0001', '/reports'))->assertNotFound();
        $this->actingAs($this->guardianTwo)->getJson($this->childUrl('S-0001', '/attendance'))->assertNotFound();
        $this->actingAs($this->guardianTwo)->getJson($this->childUrl('S-0001', "/reports/{$report->public_id}"))->assertNotFound();
        // Their own child's id with someone else's report id is refused too.
        $this->actingAs($this->guardianTwo)->getJson($this->childUrl('S-0002', "/reports/{$report->public_id}"))->assertNotFound();
    }

    public function test_unlinking_a_guardian_removes_access_immediately(): void
    {
        $this->publishedReport();
        $this->actingAs($this->guardianOne)->getJson($this->childUrl('S-0001', '/reports'))->assertOk();

        $this->guardianOne->guardian->students()->detach($this->student('S-0001')->id);

        $this->actingAs($this->guardianOne)->getJson($this->childUrl('S-0001', '/reports'))->assertNotFound();
    }

    public function test_a_malformed_child_id_is_not_found(): void
    {
        $this->actingAs($this->guardianOne)->getJson('/api/v1/my/children/abc/reports')->assertNotFound();
    }

    // --- Attendance ------------------------------------------------------

    public function test_monthly_attendance_without_teacher_remarks(): void
    {
        $student = $this->student('S-0001');
        $section = Section::first();
        foreach (['2026-11-02' => 'present', '2026-11-03' => 'absent', '2026-11-04' => 'late', '2026-10-30' => 'absent', '2026-12-01' => 'present'] as $date => $status) {
            AttendanceRecord::create([
                'student_id' => $student->id, 'section_id' => $section->id, 'attendance_date' => $date,
                'status' => $status, 'remarks' => 'Internal note', 'recorded_by' => $this->mathTeacher->id,
            ]);
        }

        $response = $this->actingAs($this->guardianOne)->getJson($this->childUrl('S-0001', '/attendance?month=2026-11'))
            ->assertOk()
            ->assertJsonPath('data.month', '2026-11')
            ->assertJsonPath('data.totals', ['present' => 1, 'absent' => 1, 'late' => 1, 'leave' => 0])
            ->assertJsonCount(3, 'data.days')
            ->assertJsonPath('data.days.0', ['date' => '2026-11-02', 'status' => 'present']);
        $this->assertStringNotContainsString('Internal note', $response->getContent());

        // Without a month: the current month (December 2026).
        $this->actingAs($this->guardianOne)->getJson($this->childUrl('S-0001', '/attendance'))
            ->assertOk()
            ->assertJsonPath('data.month', '2026-12')
            ->assertJsonCount(1, 'data.days');

        $this->actingAs($this->guardianOne)->getJson($this->childUrl('S-0001', '/attendance?month=November'))
            ->assertUnprocessable();
    }
}
