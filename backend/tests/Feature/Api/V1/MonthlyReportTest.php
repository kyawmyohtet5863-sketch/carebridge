<?php

namespace Tests\Feature\Api\V1;

use App\Models\AttendanceRecord;
use App\Models\AuditLog;
use App\Models\ExamPeriod;
use App\Models\MonthlyReport;
use App\Models\ReportPublication;
use App\Models\Section;
use App\Models\Student;
use App\Models\Subject;
use App\Models\User;
use Database\Seeders\DemoSeeder;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Tests\Concerns\SendsRecordVersions;
use Tests\TestCase;

class MonthlyReportTest extends TestCase
{
    use RefreshDatabase;
    use SendsRecordVersions;

    private User $admin;

    private User $mathTeacher;     // Mathematics in Grade 7 A and Grade 8 A

    private User $englishTeacher;  // English in Grade 7 A

    private Section $section7A;    // Mathematics and English are taught here

    private Section $section8A;    // only Mathematics

    private ExamPeriod $november;

    protected function setUp(): void
    {
        parent::setUp();
        $this->seed(DemoSeeder::class);
        $this->travelTo('2026-12-01 09:00:00');

        $this->admin = User::where('email', 'admin@carebridge.test')->first();
        $this->mathTeacher = User::where('email', 'math.teacher@carebridge.test')->first();
        $this->englishTeacher = User::where('email', 'english.teacher@carebridge.test')->first();
        $this->section7A = Section::where('name', 'A')->whereHas('schoolClass', fn ($q) => $q->where('grade_level', 7))->first();
        $this->section8A = Section::whereHas('schoolClass', fn ($q) => $q->where('grade_level', 8))->first();
        $this->november = ExamPeriod::first();
    }

    private function student(string $number): Student
    {
        return Student::where('student_number', $number)->first();
    }

    private function mark(User $teacher, string $subjectCode, string $studentNumber, float $mark, ?string $comment = null, ?Section $section = null): void
    {
        $this->actingAs($teacher)->postJson('/api/v1/results/bulk', $this->withMarkVersions([
            'section_id' => ($section ?? $this->section7A)->id,
            'subject_id' => Subject::where('code', $subjectCode)->value('id'),
            'exam_period_id' => $this->november->id,
            'records' => [[
                'student_id' => $this->student($studentNumber)->public_id,
                'mark' => $mark,
                'comment' => $comment,
            ]],
        ]))->assertOk();
    }

    private function reportFor(string $studentNumber): MonthlyReport
    {
        return MonthlyReport::where('student_id', $this->student($studentNumber)->id)->firstOrFail();
    }

    /** Demo Student One with both Grade 7 A subjects marked. */
    private function completeReport(): MonthlyReport
    {
        $this->mark($this->mathTeacher, 'MATH', 'S-0001', 88, 'Strong algebra work.');
        $this->mark($this->englishTeacher, 'ENG', 'S-0001', 74);

        return $this->reportFor('S-0001');
    }

    private function url(MonthlyReport $report, string $action = ''): string
    {
        return "/api/v1/monthly-reports/{$report->public_id}".($action ? "/{$action}" : '');
    }

    // --- Listing and viewing ---------------------------------------------

    public function test_the_section_list_shows_each_students_progress(): void
    {
        $this->mark($this->mathTeacher, 'MATH', 'S-0001', 88);

        $this->actingAs($this->englishTeacher)
            ->getJson("/api/v1/monthly-reports?section_id={$this->section7A->id}&exam_period_id={$this->november->id}")
            ->assertOk()
            ->assertJsonPath('data.subjects_required', 2)
            ->assertJsonPath('data.students.0.name', 'Demo Student One')
            ->assertJsonPath('data.students.0.marks_entered', 1)
            ->assertJsonPath('data.students.0.report.status', 'draft')
            ->assertJsonPath('data.students.1.marks_entered', 0)
            ->assertJsonPath('data.students.1.report', null);
    }

    public function test_the_report_shows_marks_comments_attendance_and_what_is_missing(): void
    {
        $this->mark($this->mathTeacher, 'MATH', 'S-0001', 88, 'Strong algebra work.');
        $student = $this->student('S-0001');
        foreach (['2026-11-02' => 'present', '2026-11-03' => 'absent', '2026-11-04' => 'present', '2026-10-30' => 'absent'] as $date => $status) {
            AttendanceRecord::create([
                'student_id' => $student->id, 'section_id' => $this->section7A->id,
                'attendance_date' => $date, 'status' => $status, 'recorded_by' => $this->mathTeacher->id,
            ]);
        }

        $this->actingAs($this->mathTeacher)->getJson($this->url($this->reportFor('S-0001')))
            ->assertOk()
            ->assertJsonPath('data.status', 'draft')
            ->assertJsonPath('data.student.name', 'Demo Student One')
            ->assertJsonPath('data.exam_period.name', 'November 2026')
            // Subjects are listed by name: English (required, no mark yet), then Mathematics.
            ->assertJsonPath('data.subjects.0.subject.code', 'ENG')
            ->assertJsonPath('data.subjects.0.mark', null)
            ->assertJsonPath('data.subjects.1.mark', 88)
            ->assertJsonPath('data.subjects.1.comment', 'Strong algebra work.')
            ->assertJsonPath('data.subjects.1.comment_by', 'Demo Math Teacher')
            // Only attendance inside the exam period (November) is counted.
            ->assertJsonPath('data.attendance', ['present' => 2, 'absent' => 1, 'late' => 0, 'leave' => 0])
            ->assertJsonPath('data.missing_subjects', ['English'])
            ->assertJsonPath('data.can', ['edit' => true, 'submit' => false, 'return' => false, 'reopen' => false, 'publish' => false, 'export' => false]);
    }

    public function test_teachers_only_see_reports_for_sections_they_teach(): void
    {
        $this->mark($this->mathTeacher, 'MATH', 'S-0003', 90, section: $this->section8A);
        $report8A = $this->reportFor('S-0003');

        // The English teacher does not teach Grade 8 A.
        $this->actingAs($this->englishTeacher)->getJson($this->url($report8A))->assertForbidden();
        $this->actingAs($this->englishTeacher)
            ->getJson("/api/v1/monthly-reports?section_id={$this->section8A->id}&exam_period_id={$this->november->id}")
            ->assertForbidden();

        $guardian = User::where('email', 'guardian.one@carebridge.test')->first();
        $this->actingAs($guardian)->getJson($this->url($report8A))->assertForbidden();
    }

    public function test_a_malformed_report_id_is_not_found(): void
    {
        $this->actingAs($this->admin)->getJson('/api/v1/monthly-reports/not-a-uuid')->assertNotFound();
        $this->actingAs($this->admin)->getJson('/api/v1/monthly-reports/'.fake()->uuid())->assertNotFound();
    }

    // --- General comment -------------------------------------------------

    public function test_teachers_write_a_general_comment_until_the_report_is_submitted(): void
    {
        $report = $this->completeReport();

        $this->actingAs($this->englishTeacher)->putJson($this->url($report, 'comment'), ['body' => '  A settled, hard-working month.  '])
            ->assertOk()
            ->assertJsonPath('data.general_comment', 'A settled, hard-working month.')
            ->assertJsonPath('data.general_comment_by', 'Demo English Teacher');

        $this->actingAs($this->mathTeacher)->postJson($this->url($report, 'submit'))->assertOk();

        $this->actingAs($this->mathTeacher)->putJson($this->url($report, 'comment'), ['body' => 'Changed'])
            ->assertStatus(409);
        $this->assertDatabaseHas('report_comments', ['body' => 'A settled, hard-working month.']);
    }

    // --- Workflow ----------------------------------------------------------

    public function test_a_report_cannot_be_submitted_while_marks_are_missing(): void
    {
        $this->mark($this->mathTeacher, 'MATH', 'S-0001', 88);
        $report = $this->reportFor('S-0001');

        $this->actingAs($this->mathTeacher)->postJson($this->url($report, 'submit'))
            ->assertUnprocessable()
            ->assertJsonValidationErrors(['report' => 'Marks are missing for: English.']);

        $this->assertSame('draft', $report->fresh()->status->value);
    }

    public function test_submit_then_publish_freezes_a_snapshot(): void
    {
        $report = $this->completeReport();
        $this->actingAs($this->englishTeacher)->putJson($this->url($report, 'comment'), ['body' => 'Well done.'])->assertOk();

        $this->actingAs($this->mathTeacher)->postJson($this->url($report, 'submit'))
            ->assertOk()
            ->assertJsonPath('data.status', 'submitted')
            ->assertJsonPath('data.submitted_by', 'Demo Math Teacher')
            ->assertJsonPath('data.can.edit', false);

        // Teachers cannot approve their own work.
        $this->actingAs($this->mathTeacher)->postJson($this->url($report, 'publish'))->assertForbidden();

        $this->actingAs($this->admin)->postJson($this->url($report, 'publish'))
            ->assertOk()
            ->assertJsonPath('data.status', 'published')
            ->assertJsonPath('data.revision', 1)
            ->assertJsonPath('data.published_by', 'Demo Administrator')
            ->assertJsonPath('data.publications.0.revision', 1);

        $snapshot = ReportPublication::sole()->snapshot;
        $this->assertSame(1, $snapshot['revision']);
        $this->assertSame('Demo Student One', $snapshot['student']['name']);
        $this->assertSame('Grade 7', $snapshot['section']['class']);
        $this->assertSame('November 2026', $snapshot['exam_period']['name']);
        $this->assertSame(['English', 'Mathematics'], array_column($snapshot['subjects'], 'name'));
        $this->assertEquals(88, $snapshot['subjects'][1]['mark']);
        $this->assertSame('Strong algebra work.', $snapshot['subjects'][1]['comment']);
        $this->assertSame('Well done.', $snapshot['general_comment']);
        $this->assertSame(['present' => 0, 'absent' => 0, 'late' => 0, 'leave' => 0], $snapshot['attendance']);

        $this->assertDatabaseHas('audit_logs', ['action' => 'monthly_report.submitted']);
        $this->assertDatabaseHas('audit_logs', ['action' => 'monthly_report.published']);
    }

    public function test_only_submitted_reports_can_be_published(): void
    {
        $report = $this->completeReport();

        $this->actingAs($this->admin)->postJson($this->url($report, 'publish'))
            ->assertUnprocessable()
            ->assertJsonValidationErrors(['report' => 'A draft report cannot be published.']);

        $this->actingAs($this->mathTeacher)->postJson($this->url($report, 'submit'))->assertOk();
        $this->actingAs($this->admin)->postJson($this->url($report, 'publish'))->assertOk();

        // Publishing twice is refused, not a second revision.
        $this->actingAs($this->admin)->postJson($this->url($report, 'publish'))->assertUnprocessable();
        $this->assertSame(1, ReportPublication::count());
    }

    public function test_a_returned_report_is_corrected_and_submitted_again(): void
    {
        $report = $this->completeReport();
        $this->actingAs($this->mathTeacher)->postJson($this->url($report, 'submit'))->assertOk();

        $this->actingAs($this->admin)->postJson($this->url($report, 'return'), [])
            ->assertUnprocessable()
            ->assertJsonValidationErrors(['reason' => 'Explain what the teacher needs to correct.']);

        $this->actingAs($this->admin)->postJson($this->url($report, 'return'), ['reason' => 'The English mark looks too low.'])
            ->assertOk()
            ->assertJsonPath('data.status', 'returned')
            ->assertJsonPath('data.return_reason', 'The English mark looks too low.')
            ->assertJsonPath('data.returned_by', 'Demo Administrator')
            ->assertJsonPath('data.can.edit', true);

        // The teacher corrects the mark and submits again.
        $this->mark($this->englishTeacher, 'ENG', 'S-0001', 84);
        $this->actingAs($this->englishTeacher)->postJson($this->url($report, 'submit'))
            ->assertOk()
            ->assertJsonPath('data.status', 'submitted')
            ->assertJsonPath('data.subjects.0.mark', 84);

        $this->assertDatabaseHas('audit_logs', ['action' => 'monthly_report.returned']);
        $this->assertSame(2, AuditLog::where('action', 'monthly_report.submitted')->count());
    }

    public function test_teachers_cannot_return_reports(): void
    {
        $report = $this->completeReport();
        $this->actingAs($this->mathTeacher)->postJson($this->url($report, 'submit'))->assertOk();

        $this->actingAs($this->mathTeacher)->postJson($this->url($report, 'return'), ['reason' => 'Oops'])
            ->assertForbidden();
    }

    public function test_a_published_report_cannot_be_returned_or_changed(): void
    {
        $report = $this->completeReport();
        $this->actingAs($this->mathTeacher)->postJson($this->url($report, 'submit'))->assertOk();
        $this->actingAs($this->admin)->postJson($this->url($report, 'publish'))->assertOk();

        $this->actingAs($this->admin)->postJson($this->url($report, 'return'), ['reason' => 'Late change'])
            ->assertUnprocessable();
        $this->actingAs($this->mathTeacher)->postJson('/api/v1/results/bulk', $this->withMarkVersions([
            'section_id' => $this->section7A->id,
            'subject_id' => Subject::where('code', 'MATH')->value('id'),
            'exam_period_id' => $this->november->id,
            'records' => [['student_id' => $this->student('S-0001')->public_id, 'mark' => 10]],
        ]))->assertUnprocessable();

        $this->assertSame('published', $report->fresh()->status->value);
    }
}
