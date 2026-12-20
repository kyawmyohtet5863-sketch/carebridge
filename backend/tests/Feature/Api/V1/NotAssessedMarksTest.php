<?php

namespace Tests\Feature\Api\V1;

use App\Models\AssessmentResult;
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
 * "Not assessed" is its own state (planning report v1.1, section 5): it is not
 * a zero, and it is not the same as nothing recorded yet.
 */
class NotAssessedMarksTest extends TestCase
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

    private function student(string $number): Student
    {
        return Student::where('student_number', $number)->first();
    }

    private function subject(string $code): Subject
    {
        return Subject::where('code', $code)->first();
    }

    /** @param array<string, mixed> $record without student_id */
    private function save(User $teacher, string $subject, string $number, array $record, array $extra = []): TestResponse
    {
        return $this->actingAs($teacher)->postJson('/api/v1/results/bulk', $this->withMarkVersions([
            'section_id' => $this->section7A->id,
            'subject_id' => $this->subject($subject)->id,
            'exam_period_id' => $this->november->id,
            'records' => [['student_id' => $this->student($number)->public_id, ...$record]],
            ...$extra,
        ]));
    }

    private function sheet(User $teacher, string $subject): TestResponse
    {
        return $this->actingAs($teacher)->getJson('/api/v1/results?'.http_build_query([
            'section_id' => $this->section7A->id,
            'subject_id' => $this->subject($subject)->id,
            'exam_period_id' => $this->november->id,
        ]));
    }

    private function storedResult(string $number, string $subject): ?AssessmentResult
    {
        return AssessmentResult::where([
            'student_id' => $this->student($number)->id,
            'subject_id' => $this->subject($subject)->id,
        ])->first();
    }

    public function test_a_student_is_recorded_as_not_assessed_without_a_mark(): void
    {
        $this->save($this->mathTeacher, 'MATH', 'S-0001', ['mark' => null, 'not_assessed' => true])
            ->assertOk()
            ->assertJsonPath('data.students.0.mark', null)
            ->assertJsonPath('data.students.0.not_assessed', true)
            ->assertJsonPath('data.students.0.entered_by', 'Demo Math Teacher')
            // Nothing recorded for Student Two: neither a mark nor not assessed.
            ->assertJsonPath('data.students.1.mark', null)
            ->assertJsonPath('data.students.1.not_assessed', false);

        $result = $this->storedResult('S-0001', 'MATH');
        $this->assertNull($result->mark);
        $this->assertTrue($result->not_assessed);
        $this->assertNull($this->storedResult('S-0002', 'MATH'));
    }

    public function test_zero_is_a_score_not_a_missing_value(): void
    {
        $this->save($this->mathTeacher, 'MATH', 'S-0001', ['mark' => 0])
            ->assertOk()
            ->assertJsonPath('data.students.0.mark', 0)
            ->assertJsonPath('data.students.0.not_assessed', false);

        $this->assertFalse($this->storedResult('S-0001', 'MATH')->not_assessed);
    }

    public function test_a_not_assessed_student_cannot_also_have_a_mark(): void
    {
        $this->save($this->mathTeacher, 'MATH', 'S-0001', ['mark' => 40, 'not_assessed' => true])
            ->assertUnprocessable()
            ->assertJsonPath('error_codes', ['records.0.mark' => ['not_assessed_with_mark']]);

        $this->assertNull($this->storedResult('S-0001', 'MATH'));
    }

    public function test_not_assessed_can_become_a_mark_and_be_cleared(): void
    {
        $this->save($this->mathTeacher, 'MATH', 'S-0001', ['mark' => null, 'not_assessed' => true])->assertOk();

        // The version reflects the state, so a client that loaded "not assessed" must send it back.
        $version = $this->sheet($this->mathTeacher, 'MATH')->json('data.students.0.version');
        $this->assertNotNull($version);

        $this->save($this->mathTeacher, 'MATH', 'S-0001', ['mark' => 65, 'version' => $version])
            ->assertOk()
            ->assertJsonPath('data.students.0.mark', 65)
            ->assertJsonPath('data.students.0.not_assessed', false);

        $this->save($this->mathTeacher, 'MATH', 'S-0001', ['mark' => null, 'not_assessed' => true])->assertOk();
        $this->save($this->mathTeacher, 'MATH', 'S-0001', ['mark' => null, 'not_assessed' => false])
            ->assertOk()
            ->assertJsonPath('data.students.0.not_assessed', false);
        $this->assertNull($this->storedResult('S-0001', 'MATH'));
    }

    public function test_history_keeps_the_not_assessed_state(): void
    {
        $this->save($this->mathTeacher, 'MATH', 'S-0001', ['mark' => null, 'not_assessed' => true])->assertOk();
        $this->travelTo('2026-12-03 09:00:00');
        $this->save($this->mathTeacher, 'MATH', 'S-0001', ['mark' => 70], ['reason' => 'Sat the paper late'])->assertOk();

        $this->actingAs($this->mathTeacher)->getJson('/api/v1/results/history?'.http_build_query([
            'section_id' => $this->section7A->id,
            'subject_id' => $this->subject('MATH')->id,
            'exam_period_id' => $this->november->id,
            'student_id' => $this->student('S-0001')->public_id,
        ]))
            ->assertOk()
            ->assertJsonPath('data.0.action', 'changed')
            ->assertJsonPath('data.0.old', ['mark' => null, 'not_assessed' => true, 'comment' => null])
            ->assertJsonPath('data.0.new.mark', 70)
            ->assertJsonPath('data.0.new.not_assessed', false)
            ->assertJsonPath('data.0.reason', 'Sat the paper late')
            ->assertJsonPath('data.1.action', 'recorded');
    }

    public function test_a_report_with_a_not_assessed_subject_can_be_submitted_and_published(): void
    {
        $this->save($this->mathTeacher, 'MATH', 'S-0001', ['mark' => 88])->assertOk();
        $this->save($this->englishTeacher, 'ENG', 'S-0001', ['mark' => null, 'not_assessed' => true, 'comment' => 'Away for the exam week.'])->assertOk();
        $report = MonthlyReport::where('student_id', $this->student('S-0001')->id)->firstOrFail();

        $this->actingAs($this->mathTeacher)
            ->getJson("/api/v1/monthly-reports?section_id={$this->section7A->id}&exam_period_id={$this->november->id}")
            ->assertJsonPath('data.students.0.marks_entered', 2);

        $this->actingAs($this->mathTeacher)->getJson("/api/v1/monthly-reports/{$report->public_id}")
            ->assertOk()
            ->assertJsonPath('data.subjects.0.subject.code', 'ENG')
            ->assertJsonPath('data.subjects.0.mark', null)
            ->assertJsonPath('data.subjects.0.not_assessed', true)
            ->assertJsonPath('data.subjects.1.not_assessed', false)
            ->assertJsonPath('data.missing_subjects', [])
            ->assertJsonPath('data.can.submit', true);

        $this->actingAs($this->mathTeacher)->postJson("/api/v1/monthly-reports/{$report->public_id}/submit")->assertOk();
        $this->actingAs($this->admin)->postJson("/api/v1/monthly-reports/{$report->public_id}/publish")->assertOk();

        $snapshot = ReportPublication::sole()->snapshot;
        $this->assertNull($snapshot['subjects'][0]['mark']);
        $this->assertTrue($snapshot['subjects'][0]['not_assessed']);

        $this->actingAs($this->guardianOne)
            ->getJson("/api/v1/my/children/{$this->student('S-0001')->public_id}/reports/{$report->public_id}")
            ->assertOk()
            ->assertJsonPath('data.subjects.0.not_assessed', true)
            ->assertJsonPath('data.subjects.0.comment', 'Away for the exam week.')
            ->assertJsonPath('data.subjects.1.not_assessed', false);
    }

    public function test_reports_published_before_not_assessed_existed_read_as_assessed(): void
    {
        $this->save($this->mathTeacher, 'MATH', 'S-0001', ['mark' => 88])->assertOk();
        $this->save($this->englishTeacher, 'ENG', 'S-0001', ['mark' => 74])->assertOk();
        $report = MonthlyReport::where('student_id', $this->student('S-0001')->id)->firstOrFail();
        $this->actingAs($this->mathTeacher)->postJson("/api/v1/monthly-reports/{$report->public_id}/submit")->assertOk();
        $this->actingAs($this->admin)->postJson("/api/v1/monthly-reports/{$report->public_id}/publish")->assertOk();

        // An older snapshot has no `not_assessed` key.
        $publication = ReportPublication::sole();
        $snapshot = $publication->snapshot;
        $snapshot['subjects'] = array_map(function (array $row) {
            unset($row['not_assessed']);

            return $row;
        }, $snapshot['subjects']);
        $publication->update(['snapshot' => $snapshot]);

        $this->actingAs($this->guardianOne)
            ->getJson("/api/v1/my/children/{$this->student('S-0001')->public_id}/reports/{$report->public_id}")
            ->assertOk()
            ->assertJsonPath('data.subjects.0.not_assessed', false)
            ->assertJsonPath('data.subjects.0.mark', 74);
    }
}
