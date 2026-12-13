<?php

namespace Tests\Feature\Api\V1;

use App\Models\ExamPeriod;
use App\Models\MonthlyReport;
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
 * Once a later year is current, earlier years are closed: their reports are
 * archived, teachers and Sub-admins no longer change their attendance or
 * marks, the Main Admin corrects attendance with a reason, and marks change
 * only for a report the Main Admin reopened.
 */
class ClosedYearsTest extends TestCase
{
    use RefreshDatabase;
    use SendsRecordVersions;

    private User $admin;

    private User $office7A;   // Sub-admin with attendance.correct for 7A

    private User $mathTeacher;

    private User $englishTeacher;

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
        $this->section7A = Section::where('name', 'A')->whereHas('schoolClass', fn ($q) => $q->where('grade_level', 7))->first();
    }

    private function student(string $number): Student
    {
        return Student::where('student_number', $number)->first();
    }

    private function startNextYear(): void
    {
        $this->actingAs($this->admin)->postJson('/api/v1/academic-years', [
            'name' => '2027-2028', 'starts_on' => '2027-06-01', 'ends_on' => '2028-03-31', 'is_current' => true,
        ])->assertCreated();
    }

    private function attendance(User $user, string $status, ?string $reason = null): TestResponse
    {
        return $this->actingAs($user)->postJson('/api/v1/attendance/bulk', $this->withAttendanceVersions([
            'section_id' => $this->section7A->id,
            'date' => '2026-11-30',
            'records' => [['student_id' => $this->student('S-0001')->public_id, 'status' => $status]],
            ...($reason ? ['reason' => $reason] : []),
        ]));
    }

    private function sheet(User $user): TestResponse
    {
        return $this->actingAs($user)->getJson("/api/v1/attendance?section_id={$this->section7A->id}&date=2026-11-30");
    }

    private function mark(User $teacher, string $subject, float $mark, string $student = 'S-0001', ?string $reason = null): TestResponse
    {
        return $this->actingAs($teacher)->postJson('/api/v1/results/bulk', $this->withMarkVersions([
            'section_id' => $this->section7A->id,
            'subject_id' => Subject::where('code', $subject)->value('id'),
            'exam_period_id' => ExamPeriod::first()->id,
            'records' => [['student_id' => $this->student($student)->public_id, 'mark' => $mark]],
            ...($reason ? ['reason' => $reason] : []),
        ]));
    }

    private function marksSheet(User $teacher): TestResponse
    {
        $math = Subject::where('code', 'MATH')->value('id');

        return $this->actingAs($teacher)->getJson('/api/v1/results?section_id='.$this->section7A->id."&subject_id={$math}&exam_period_id=".ExamPeriod::first()->id);
    }

    private function url(MonthlyReport $report, string $action = ''): string
    {
        return "/api/v1/monthly-reports/{$report->public_id}".($action ? "/{$action}" : '');
    }

    private function row(TestResponse $sheet, string $number): array
    {
        return collect($sheet->json('data.students'))->firstWhere('student_number', $number);
    }

    public function test_teachers_and_sub_admins_no_longer_change_attendance_of_a_closed_year(): void
    {
        $this->attendance($this->mathTeacher, 'present')->assertOk();
        $this->sheet($this->mathTeacher)->assertJsonPath('data.year_closed', false)->assertJsonPath('data.editable', true);

        $this->startNextYear();

        $this->sheet($this->mathTeacher)->assertOk()
            ->assertJsonPath('data.year_closed', true)
            ->assertJsonPath('data.editable', false);
        foreach ([$this->mathTeacher, $this->office7A] as $user) {
            $this->attendance($user, 'late', 'Arrived late')
                ->assertUnprocessable()
                ->assertJsonPath('error_codes.date', ['year_closed']);
        }
        $this->assertDatabaseHas('attendance_records', ['student_id' => $this->student('S-0001')->id, 'status' => 'present']);
    }

    public function test_the_main_admin_corrects_attendance_of_a_closed_year_with_a_reason(): void
    {
        $this->startNextYear();

        $this->sheet($this->admin)->assertOk()
            ->assertJsonPath('data.year_closed', true)
            ->assertJsonPath('data.editable', true)
            ->assertJsonPath('data.students.0.needs_reason', true);

        // Even a day nobody recorded is a correction now.
        $this->attendance($this->admin, 'absent')
            ->assertUnprocessable()
            ->assertJsonPath('error_codes.reason', ['correction_reason_required']);
        $this->attendance($this->admin, 'absent', 'Paper register from November, entered late.')->assertOk();

        $this->assertDatabaseHas('attendance_records', ['student_id' => $this->student('S-0001')->id, 'status' => 'absent']);
    }

    public function test_marks_of_a_closed_year_are_locked(): void
    {
        $this->mark($this->mathTeacher, 'MATH', 70)->assertOk();   // a draft report
        $report = MonthlyReport::where('student_id', $this->student('S-0001')->id)->firstOrFail();

        $this->startNextYear();

        $sheet = $this->marksSheet($this->mathTeacher)->assertOk()->assertJsonPath('data.year_closed', true);
        $this->assertFalse($this->row($sheet, 'S-0001')['editable']);
        $this->assertFalse($this->row($sheet, 'S-0002')['editable']);

        $this->mark($this->mathTeacher, 'MATH', 75, reason: 'Typing mistake')
            ->assertUnprocessable()
            ->assertJsonPath('error_codes', ['records.0.student_id' => ['year_closed']]);
        $this->mark($this->mathTeacher, 'MATH', 60, 'S-0002')->assertUnprocessable();

        // The unfinished draft cannot be finished either.
        $this->mark($this->englishTeacher, 'ENG', 74)->assertUnprocessable();
        $this->actingAs($this->mathTeacher)->getJson($this->url($report))
            ->assertJsonPath('data.can.edit', false)
            ->assertJsonPath('data.can.submit', false);
        $this->actingAs($this->mathTeacher)->putJson($this->url($report, 'comment'), ['body' => 'Late note'])->assertConflict();
        $this->actingAs($this->mathTeacher)->postJson($this->url($report, 'submit'))->assertUnprocessable();
    }

    public function test_marks_open_again_only_on_a_report_the_main_admin_reopened(): void
    {
        $this->mark($this->mathTeacher, 'MATH', 88)->assertOk();
        $this->mark($this->englishTeacher, 'ENG', 74)->assertOk();
        $report = MonthlyReport::where('student_id', $this->student('S-0001')->id)->firstOrFail();
        $this->actingAs($this->mathTeacher)->postJson($this->url($report, 'submit'))->assertOk();
        $this->actingAs($this->admin)->postJson($this->url($report, 'publish'))->assertOk();

        $this->startNextYear();
        $this->actingAs($this->admin)->postJson($this->url($report, 'reopen'), ['reason' => 'Mathematics was 68.'])->assertOk();

        // The teacher is told, and can still reach last year's class for it.
        $this->actingAs($this->mathTeacher)->getJson('/api/v1/my/today')
            ->assertJsonPath('data.reports.0.kind', 'returned')
            ->assertJsonPath('data.reports.0.section.academic_year.name', '2026-2027')
            ->assertJsonPath('data.reports.0.count', 1);
        $this->actingAs($this->mathTeacher)->getJson('/api/v1/my/assignments')->assertJsonCount(0, 'data');
        $this->assertNotEmpty($this->actingAs($this->mathTeacher)->getJson('/api/v1/my/assignments?years=all')->json('data'));

        $sheet = $this->marksSheet($this->mathTeacher);
        $this->assertTrue($this->row($sheet, 'S-0001')['editable']);
        $this->assertFalse($this->row($sheet, 'S-0002')['editable']);

        $this->mark($this->mathTeacher, 'MATH', 68, reason: 'Typing mistake')->assertOk();
        $this->mark($this->mathTeacher, 'MATH', 60, 'S-0002')->assertUnprocessable();
        $this->actingAs($this->mathTeacher)->getJson($this->url($report))->assertJsonPath('data.can.submit', true);
        $this->actingAs($this->mathTeacher)->postJson($this->url($report, 'submit'))->assertOk();
        $this->actingAs($this->admin)->postJson($this->url($report, 'publish'))->assertOk()->assertJsonPath('data.status', 'archived');

        // Published again: closed again.
        $this->mark($this->mathTeacher, 'MATH', 69, reason: 'Again')->assertUnprocessable();
    }

    public function test_the_year_in_effect_stays_open(): void
    {
        $this->mark($this->mathTeacher, 'MATH', 70)->assertOk();
        $this->attendance($this->mathTeacher, 'present')->assertOk();

        $this->assertTrue($this->row($this->marksSheet($this->mathTeacher), 'S-0001')['editable']);
        $this->sheet($this->mathTeacher)->assertJsonPath('data.students.0.needs_reason', false);
    }
}
