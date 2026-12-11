<?php

namespace Tests\Feature\Api\V1;

use App\Enums\ReportStatus;
use App\Models\AcademicYear;
use App\Models\AssessmentResult;
use App\Models\AuditLog;
use App\Models\ExamPeriod;
use App\Models\MonthlyReport;
use App\Models\ReportComment;
use App\Models\Section;
use App\Models\Student;
use App\Models\Subject;
use App\Models\User;
use Database\Seeders\DemoSeeder;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Testing\TestResponse;
use Tests\Concerns\SendsRecordVersions;
use Tests\TestCase;

class ResultsTest extends TestCase
{
    use RefreshDatabase;
    use SendsRecordVersions;

    private User $admin;

    private User $mathTeacher;     // Mathematics in Grade 7 A and Grade 8 A

    private User $englishTeacher;  // English in Grade 7 A

    private Section $section7A;    // Demo Student One and Two

    private Subject $math;

    private Subject $english;

    private ExamPeriod $november;  // max mark 100

    protected function setUp(): void
    {
        parent::setUp();
        $this->seed(DemoSeeder::class);

        $this->admin = User::where('email', 'admin@carebridge.test')->first();
        $this->mathTeacher = User::where('email', 'math.teacher@carebridge.test')->first();
        $this->englishTeacher = User::where('email', 'english.teacher@carebridge.test')->first();
        $this->section7A = Section::where('name', 'A')->whereHas('schoolClass', fn ($q) => $q->where('grade_level', 7))->first();
        $this->math = Subject::where('code', 'MATH')->first();
        $this->english = Subject::where('code', 'ENG')->first();
        $this->november = ExamPeriod::first();
    }

    private function student(string $number): Student
    {
        return Student::where('student_number', $number)->first();
    }

    private function sheetUrl(?Subject $subject = null, ?ExamPeriod $period = null): string
    {
        return '/api/v1/results?'.http_build_query([
            'section_id' => $this->section7A->id,
            'subject_id' => ($subject ?? $this->math)->id,
            'exam_period_id' => ($period ?? $this->november)->id,
        ]);
    }

    /** @param array<string, array{0: float|int|null, 1?: string|null}> $entries student number => [mark, comment] */
    private function save(User $user, array $entries, ?Subject $subject = null, ?ExamPeriod $period = null): TestResponse
    {
        $records = [];
        foreach ($entries as $number => $entry) {
            $record = ['student_id' => $this->student($number)->public_id, 'mark' => $entry[0]];
            if (array_key_exists(1, $entry)) {
                $record['comment'] = $entry[1];
            }
            $records[] = $record;
        }

        return $this->actingAs($user)->postJson('/api/v1/results/bulk', $this->withMarkVersions([
            'section_id' => $this->section7A->id,
            'subject_id' => ($subject ?? $this->math)->id,
            'exam_period_id' => ($period ?? $this->november)->id,
            'records' => $records,
        ]));
    }

    // --- Who may enter marks ---------------------------------------------

    public function test_a_teacher_sees_the_mark_sheet_for_their_subject(): void
    {
        $this->actingAs($this->mathTeacher)->getJson($this->sheetUrl())
            ->assertOk()
            ->assertJsonPath('data.subject.code', 'MATH')
            ->assertJsonPath('data.exam_period.max_mark', 100)
            ->assertJsonCount(2, 'data.students')
            ->assertJsonPath('data.students.0.name', 'Demo Student One')
            ->assertJsonPath('data.students.0.mark', null)
            ->assertJsonPath('data.students.0.report_status', null)
            ->assertJsonPath('data.students.0.editable', true);
    }

    public function test_a_teacher_cannot_enter_marks_for_a_subject_they_do_not_teach(): void
    {
        // The English teacher teaches in Grade 7 A, but not Mathematics.
        $this->actingAs($this->englishTeacher)->getJson($this->sheetUrl())->assertForbidden();
        $this->save($this->englishTeacher, ['S-0001' => [90]])->assertForbidden();

        $this->assertDatabaseCount('assessment_results', 0);
    }

    public function test_guardians_cannot_enter_marks(): void
    {
        $guardian = User::where('email', 'guardian.one@carebridge.test')->first();

        $this->save($guardian, ['S-0001' => [90]])->assertForbidden();
    }

    public function test_administrators_can_enter_marks_for_any_subject(): void
    {
        $this->save($this->admin, ['S-0001' => [70]], $this->english)
            ->assertOk()
            ->assertJsonPath('data.students.0.mark', 70)
            ->assertJsonPath('data.students.0.entered_by', 'Demo Administrator');
    }

    // --- Saving ------------------------------------------------------------

    public function test_marks_and_comments_are_saved_for_the_whole_class(): void
    {
        $this->save($this->mathTeacher, [
            'S-0001' => [85.5, 'Strong algebra work.'],
            'S-0002' => [62, null],
        ])
            ->assertOk()
            ->assertJsonPath('data.students.0.mark', 85.5)
            ->assertJsonPath('data.students.0.comment', 'Strong algebra work.')
            ->assertJsonPath('data.students.0.report_status', 'draft')
            ->assertJsonPath('data.students.1.mark', 62)
            ->assertJsonPath('data.students.1.comment', null);

        $this->assertDatabaseHas('assessment_results', [
            'student_id' => $this->student('S-0001')->id,
            'subject_id' => $this->math->id,
            'entered_by' => $this->mathTeacher->id,
        ]);
        $this->assertSame(2, MonthlyReport::where('status', 'draft')->count());
        $this->assertSame(1, ReportComment::where('subject_id', $this->math->id)->count());
        $this->assertSame(2, AuditLog::where('action', 'assessment_result.created')->count());
    }

    public function test_a_mark_above_the_maximum_rejects_the_whole_request(): void
    {
        $this->save($this->mathTeacher, ['S-0001' => [90], 'S-0002' => [100.5]])
            ->assertUnprocessable()
            ->assertJsonValidationErrors(['records.1.mark' => 'The mark must not exceed the configured maximum (100).']);

        $this->assertDatabaseCount('assessment_results', 0);
        $this->assertDatabaseCount('monthly_reports', 0);
    }

    public function test_negative_and_over_precise_marks_are_rejected(): void
    {
        $this->save($this->mathTeacher, ['S-0001' => [-1]])
            ->assertUnprocessable()
            ->assertJsonValidationErrors(['records.0.mark' => 'cannot be negative']);

        $this->save($this->mathTeacher, ['S-0001' => [80.125]])
            ->assertUnprocessable()
            ->assertJsonValidationErrors('records.0.mark');
    }

    public function test_a_student_from_another_section_rejects_the_whole_request(): void
    {
        // S-0003 is in Grade 8 A.
        $this->save($this->mathTeacher, ['S-0001' => [90], 'S-0003' => [80]])
            ->assertUnprocessable()
            ->assertJsonValidationErrors(['records.1.student_id' => 'not enrolled']);

        $this->assertDatabaseCount('assessment_results', 0);
    }

    public function test_an_exam_period_from_another_year_is_rejected(): void
    {
        $nextYear = AcademicYear::create(['name' => '2027-2028', 'starts_on' => '2027-06-01', 'ends_on' => '2028-03-31']);
        $other = ExamPeriod::create([
            'academic_year_id' => $nextYear->id, 'name' => 'June 2027',
            'starts_on' => '2027-06-01', 'ends_on' => '2027-06-30', 'max_mark' => 100,
        ]);

        $this->save($this->mathTeacher, ['S-0001' => [90]], period: $other)
            ->assertUnprocessable()
            ->assertJsonValidationErrors('exam_period_id');
    }

    public function test_corrections_are_audited_and_empty_values_remove_marks_and_comments(): void
    {
        $this->save($this->mathTeacher, ['S-0001' => [70, 'Good']])->assertOk();
        $this->save($this->mathTeacher, ['S-0001' => [75, 'Good']])->assertOk();

        $log = AuditLog::where('action', 'assessment_result.updated')->sole();
        $this->assertEquals(70, $log->old_values['mark']);
        $this->assertEquals(75, $log->new_values['mark']);

        $this->save($this->mathTeacher, ['S-0001' => [null, '']])
            ->assertOk()
            ->assertJsonPath('data.students.0.mark', null)
            ->assertJsonPath('data.students.0.comment', null);

        $this->assertDatabaseCount('assessment_results', 0);
        $this->assertDatabaseCount('report_comments', 0);
        $this->assertSame(1, AuditLog::where('action', 'assessment_result.deleted')->count());
    }

    public function test_resaving_unchanged_marks_writes_nothing(): void
    {
        $this->save($this->mathTeacher, ['S-0001' => [70, 'Good']])->assertOk();
        $before = AuditLog::count();

        $this->save($this->mathTeacher, ['S-0001' => [70, 'Good']])->assertOk();

        $this->assertSame($before, AuditLog::count());
    }

    public function test_marks_are_locked_once_the_report_is_submitted(): void
    {
        $this->save($this->mathTeacher, ['S-0001' => [70], 'S-0002' => [60]])->assertOk();
        $report = MonthlyReport::where('student_id', $this->student('S-0001')->id)->first();
        $report->status = ReportStatus::Submitted;
        $report->save();

        $this->actingAs($this->mathTeacher)->getJson($this->sheetUrl())
            ->assertJsonPath('data.students.0.report_status', 'submitted')
            ->assertJsonPath('data.students.0.editable', false)
            ->assertJsonPath('data.students.1.editable', true);

        // Even administrators correct a submitted report by returning it first.
        $this->save($this->admin, ['S-0001' => [99], 'S-0002' => [65]])
            ->assertUnprocessable()
            ->assertJsonValidationErrors(['records.0.student_id' => 'submitted and can no longer be changed']);

        $this->assertEquals(70, AssessmentResult::where('student_id', $this->student('S-0001')->id)->value('mark'));
        $this->assertEquals(60, AssessmentResult::where('student_id', $this->student('S-0002')->id)->value('mark'));
    }

    public function test_returned_reports_can_be_corrected(): void
    {
        $this->save($this->mathTeacher, ['S-0001' => [70]])->assertOk();
        $report = MonthlyReport::first();
        $report->status = ReportStatus::Returned;
        $report->save();

        $this->save($this->mathTeacher, ['S-0001' => [72]])
            ->assertOk()
            ->assertJsonPath('data.students.0.mark', 72)
            ->assertJsonPath('data.students.0.report_status', 'returned');
    }
}
