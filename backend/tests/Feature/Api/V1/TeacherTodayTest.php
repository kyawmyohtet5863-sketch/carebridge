<?php

namespace Tests\Feature\Api\V1;

use App\Models\AttendanceRecord;
use App\Models\ExamPeriod;
use App\Models\MonthlyReport;
use App\Models\SchoolClosure;
use App\Models\Section;
use App\Models\Student;
use App\Models\Subject;
use App\Models\User;
use Database\Seeders\DemoSeeder;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Tests\Concerns\SendsRecordVersions;
use Tests\TestCase;

/**
 * The teacher's Today list (planning report v1.1, section 3): unfinished work
 * in their own classes, with days off never counted as missing.
 */
class TeacherTodayTest extends TestCase
{
    use RefreshDatabase;
    use SendsRecordVersions;

    private User $admin;

    private User $mathTeacher;     // Mathematics in Grade 7 A and Grade 8 A

    private User $englishTeacher;  // English in Grade 7 A

    private Section $section7A;

    protected function setUp(): void
    {
        parent::setUp();
        $this->seed(DemoSeeder::class);
        $this->travelTo('2026-11-13 09:00:00'); // a Friday

        $this->admin = User::where('email', 'admin@carebridge.test')->first();
        $this->mathTeacher = User::where('email', 'math.teacher@carebridge.test')->first();
        $this->englishTeacher = User::where('email', 'english.teacher@carebridge.test')->first();
        $this->section7A = Section::whereHas('schoolClass', fn ($q) => $q->where('grade_level', 7))->where('name', 'A')->first();
    }

    /** @return array<string, mixed> */
    private function today(User $teacher): array
    {
        return $this->actingAs($teacher)->getJson('/api/v1/my/today')->assertOk()->json('data');
    }

    private function attend(string $number, string $date): void
    {
        AttendanceRecord::forceCreate([
            'student_id' => Student::where('student_number', $number)->value('id'),
            'section_id' => $this->section7A->id,
            'attendance_date' => $date,
            'status' => 'present',
            'recorded_by' => $this->mathTeacher->id,
        ]);
    }

    private function mark(User $teacher, string $subject, string $number): void
    {
        $this->actingAs($teacher)->postJson('/api/v1/results/bulk', $this->withMarkVersions([
            'section_id' => $this->section7A->id,
            'subject_id' => Subject::where('code', $subject)->value('id'),
            'exam_period_id' => ExamPeriod::first()->id,
            'records' => [['student_id' => Student::where('student_number', $number)->value('public_id'), 'mark' => 70]],
        ]))->assertOk();
    }

    public function test_missing_attendance_counts_school_days_only(): void
    {
        // Grade 7 A: everything taken except one student on Thursday.
        foreach (['2026-11-06', '2026-11-09', '2026-11-10', '2026-11-11', '2026-11-12', '2026-11-13'] as $date) {
            $this->attend('S-0001', $date);
            if ($date !== '2026-11-12') {
                $this->attend('S-0002', $date);
            }
        }
        SchoolClosure::create(['name' => 'Holiday', 'starts_on' => '2026-11-10', 'ends_on' => '2026-11-10']);

        $data = $this->today($this->mathTeacher);

        $this->assertSame(['2026-11-13', null], [$data['date'], $data['day_off']]);
        $byGrade = collect($data['attendance'])->keyBy('section.class.grade_level');
        $this->assertSame([['date' => '2026-11-12', 'missing' => 1]], $byGrade[7]['days']);
        // Grade 8 A: nothing taken. The weekend and the holiday are not missing.
        $this->assertSame(['2026-11-06', '2026-11-09', '2026-11-11', '2026-11-12', '2026-11-13'], array_column($byGrade[8]['days'], 'date'));
        $this->assertSame(1, $byGrade[8]['days'][0]['missing']);
    }

    public function test_marks_and_reports_waiting_for_the_teacher(): void
    {
        $this->mark($this->mathTeacher, 'MATH', 'S-0001');
        $this->mark($this->englishTeacher, 'ENG', 'S-0001');

        $data = $this->today($this->mathTeacher);
        $marks = collect($data['marks'])->keyBy('section.class.grade_level');
        $this->assertSame(['Mathematics', 'November 2026', 1], [$marks[7]['subject']['name'], $marks[7]['exam_period']['name'], $marks[7]['missing']]);
        $this->assertSame(1, $marks[8]['missing']);
        $this->assertSame([['kind' => 'ready', 'count' => 1]], array_map(fn ($r) => ['kind' => $r['kind'], 'count' => $r['count']], $data['reports']));

        // Each teacher sees only their own subjects and classes.
        $english = $this->today($this->englishTeacher);
        $this->assertSame(['English'], array_column(array_column($english['marks'], 'subject'), 'name'));
        $this->assertSame([7], array_column(array_column(array_column($english['attendance'], 'section'), 'class'), 'grade_level'));

        // Submitted and then returned: a correction to make, no longer ready.
        $report = MonthlyReport::where('student_id', Student::where('student_number', 'S-0001')->value('id'))->first();
        $this->actingAs($this->mathTeacher)->postJson("/api/v1/monthly-reports/{$report->public_id}/submit")->assertOk();
        $this->assertSame([], $this->today($this->mathTeacher)['reports']);
        $this->actingAs($this->admin)->postJson("/api/v1/monthly-reports/{$report->public_id}/return", ['reason' => 'Check the comment.'])->assertOk();
        $this->assertSame([['kind' => 'returned', 'count' => 1]], array_map(
            fn ($r) => ['kind' => $r['kind'], 'count' => $r['count']],
            $this->today($this->mathTeacher)['reports'],
        ));
    }

    public function test_it_says_when_today_is_a_day_off(): void
    {
        $this->travelTo('2026-11-14 09:00:00'); // Saturday
        $this->assertSame(['type' => 'weekly', 'name' => null], $this->today($this->mathTeacher)['day_off']);
    }

    public function test_only_teachers_have_a_today_list(): void
    {
        $this->getJson('/api/v1/my/today')->assertUnauthorized();
        foreach (['admin', 'guardian.one'] as $email) {
            $this->actingAs(User::where('email', "{$email}@carebridge.test")->first())->getJson('/api/v1/my/today')->assertForbidden();
        }
    }
}
