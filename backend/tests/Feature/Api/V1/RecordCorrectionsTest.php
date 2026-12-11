<?php

namespace Tests\Feature\Api\V1;

use App\Models\AttendanceRecord;
use App\Models\ExamPeriod;
use App\Models\RecordChange;
use App\Models\Section;
use App\Models\Student;
use App\Models\Subject;
use App\Models\User;
use Database\Seeders\DemoSeeder;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Testing\TestResponse;
use Tests\TestCase;

/**
 * Planning report v1.1, section 5 and phase 2 exit evidence: a concurrent
 * change produces a conflict requiring review, not a silent overwrite; later
 * corrections preserve prior value, reason, actor and time.
 */
class RecordCorrectionsTest extends TestCase
{
    use RefreshDatabase;

    private User $admin;

    private User $mathTeacher;     // teaches Grade 7 A and Grade 8 A

    private User $englishTeacher;  // teaches Grade 7 A only

    private Section $section7A;

    private Section $section8A;

    private Subject $math;

    private ExamPeriod $november;

    protected function setUp(): void
    {
        parent::setUp();
        $this->seed(DemoSeeder::class);
        $this->travelTo('2026-11-10 09:00:00');

        $this->admin = User::where('email', 'admin@carebridge.test')->first();
        $this->mathTeacher = User::where('email', 'math.teacher@carebridge.test')->first();
        $this->englishTeacher = User::where('email', 'english.teacher@carebridge.test')->first();
        $this->section7A = Section::where('name', 'A')->whereHas('schoolClass', fn ($q) => $q->where('grade_level', 7))->first();
        $this->section8A = Section::whereHas('schoolClass', fn ($q) => $q->where('grade_level', 8))->first();
        $this->math = Subject::where('code', 'MATH')->first();
        $this->november = ExamPeriod::first();
    }

    private function student(string $number): Student
    {
        return Student::where('student_number', $number)->first();
    }

    /** @return array<string, array<string, mixed>> register rows keyed by student number */
    private function register(User $user, string $date = '2026-11-10'): array
    {
        $rows = $this->actingAs($user)
            ->getJson("/api/v1/attendance?section_id={$this->section7A->id}&date={$date}")
            ->assertOk()
            ->json('data.students');

        return collect($rows)->keyBy('student_number')->all();
    }

    /**
     * @param  list<array<string, mixed>>  $records
     * @param  array<string, mixed>  $extra
     */
    private function saveAttendance(User $user, array $records, array $extra = [], string $date = '2026-11-10'): TestResponse
    {
        return $this->actingAs($user)->postJson('/api/v1/attendance/bulk', [
            'section_id' => $this->section7A->id,
            'date' => $date,
            'records' => $records,
        ] + $extra);
    }

    /** @return array<string, array<string, mixed>> mark sheet rows keyed by student number */
    private function sheet(User $user): array
    {
        $rows = $this->actingAs($user)->getJson('/api/v1/results?'.http_build_query([
            'section_id' => $this->section7A->id,
            'subject_id' => $this->math->id,
            'exam_period_id' => $this->november->id,
        ]))->assertOk()->json('data.students');

        return collect($rows)->keyBy('student_number')->all();
    }

    /**
     * @param  list<array<string, mixed>>  $records
     * @param  array<string, mixed>  $extra
     */
    private function saveMarks(User $user, array $records, array $extra = []): TestResponse
    {
        return $this->actingAs($user)->postJson('/api/v1/results/bulk', [
            'section_id' => $this->section7A->id,
            'subject_id' => $this->math->id,
            'exam_period_id' => $this->november->id,
            'records' => $records,
        ] + $extra);
    }

    // --- Versions and conflicts: attendance ----------------------------------

    public function test_the_register_gives_each_row_a_version(): void
    {
        $rows = $this->register($this->mathTeacher);
        $this->assertNull($rows['S-0001']['version']);
        $this->assertFalse($rows['S-0001']['needs_reason']);
        $this->assertFalse($rows['S-0001']['has_history']);

        $one = $this->student('S-0001')->public_id;
        $this->saveAttendance($this->mathTeacher, [['student_id' => $one, 'status' => 'present', 'version' => null]])->assertOk();

        $rows = $this->register($this->mathTeacher);
        $this->assertIsString($rows['S-0001']['version']);
        $this->assertTrue($rows['S-0001']['has_history']);
    }

    public function test_a_stale_save_is_refused_for_review_and_nothing_is_saved(): void
    {
        $one = $this->student('S-0001')->public_id;
        $two = $this->student('S-0002')->public_id;

        // Both teachers open the empty register.
        $loaded = $this->register($this->mathTeacher);

        // The English teacher saves first.
        $this->saveAttendance($this->englishTeacher, [['student_id' => $one, 'status' => 'absent', 'version' => null]])->assertOk();

        // The math teacher saves what they loaded: refused, not overwritten.
        $this->saveAttendance($this->mathTeacher, [
            ['student_id' => $one, 'status' => 'present', 'version' => $loaded['S-0001']['version']],
            ['student_id' => $two, 'status' => 'present', 'version' => $loaded['S-0002']['version']],
        ])
            ->assertConflict()
            ->assertJsonPath('code', 'record_changed')
            ->assertJsonCount(1, 'conflicts')
            ->assertJsonPath('conflicts.0.student_id', $one)
            ->assertJsonPath('conflicts.0.current.status', 'absent')
            ->assertJsonPath('conflicts.0.changed_by', 'Demo English Teacher');

        // All or nothing: Student Two was not saved either, Student One is still absent.
        $this->assertSame('absent', AttendanceRecord::where('student_id', $this->student('S-0001')->id)->first()->status->value);
        $this->assertDatabaseMissing('attendance_records', ['student_id' => $this->student('S-0002')->id]);
    }

    public function test_after_reviewing_a_conflict_the_user_can_save_with_the_new_version(): void
    {
        $one = $this->student('S-0001')->public_id;
        $this->saveAttendance($this->englishTeacher, [['student_id' => $one, 'status' => 'absent', 'version' => null]])->assertOk();

        $conflict = $this->saveAttendance($this->mathTeacher, [['student_id' => $one, 'status' => 'present', 'version' => null]])
            ->assertConflict()
            ->json('conflicts.0');

        $this->saveAttendance($this->mathTeacher, [['student_id' => $one, 'status' => 'present', 'version' => $conflict['version']]])
            ->assertOk()
            ->assertJsonPath('data.students.0.status', 'present');
    }

    public function test_a_version_must_be_sent(): void
    {
        $this->saveAttendance($this->mathTeacher, [['student_id' => $this->student('S-0001')->public_id, 'status' => 'present']])
            ->assertUnprocessable()
            ->assertJsonValidationErrors(['records.0.version']);
    }

    // --- Reasons and history: attendance ------------------------------------

    public function test_fixing_attendance_on_the_same_day_needs_no_reason(): void
    {
        $one = $this->student('S-0001')->public_id;
        $this->saveAttendance($this->mathTeacher, [['student_id' => $one, 'status' => 'present', 'version' => null]])->assertOk();

        $version = $this->register($this->mathTeacher)['S-0001']['version'];
        $this->saveAttendance($this->mathTeacher, [['student_id' => $one, 'status' => 'late', 'version' => $version]])->assertOk();
    }

    public function test_correcting_attendance_saved_on_an_earlier_day_needs_a_reason_and_keeps_history(): void
    {
        $one = $this->student('S-0001')->public_id;
        $this->saveAttendance($this->mathTeacher, [['student_id' => $one, 'status' => 'absent', 'version' => null, 'remarks' => 'No word']])->assertOk();

        $this->travelTo('2026-11-12 08:00:00');
        $row = $this->register($this->mathTeacher)['S-0001'];
        $this->assertTrue($row['needs_reason']);

        $correction = [['student_id' => $one, 'status' => 'leave', 'version' => $row['version'], 'remarks' => 'No word']];
        $this->saveAttendance($this->mathTeacher, $correction)
            ->assertUnprocessable()
            ->assertJsonPath('error_codes.reason', ['correction_reason_required']);

        $this->saveAttendance($this->mathTeacher, $correction, ['reason' => 'Parent sent a medical note'])->assertOk();

        $history = $this->actingAs($this->mathTeacher)->getJson('/api/v1/attendance/history?'.http_build_query([
            'section_id' => $this->section7A->id,
            'date' => '2026-11-10',
            'student_id' => $one,
        ]))->assertOk()->json('data');

        $this->assertCount(2, $history);
        $this->assertSame('changed', $history[0]['action']);
        $this->assertSame(['status' => 'absent', 'remarks' => 'No word'], $history[0]['old']);
        $this->assertSame(['status' => 'leave', 'remarks' => 'No word'], $history[0]['new']);
        $this->assertSame('Parent sent a medical note', $history[0]['reason']);
        $this->assertSame('Demo Math Teacher', $history[0]['changed_by']);
        $this->assertSame('recorded', $history[1]['action']);
        $this->assertNull($history[1]['reason']);
    }

    public function test_first_entry_for_an_earlier_date_needs_no_reason(): void
    {
        $this->saveAttendance(
            $this->mathTeacher,
            [['student_id' => $this->student('S-0001')->public_id, 'status' => 'present', 'version' => null]],
            date: '2026-11-06',
        )->assertOk();
    }

    public function test_saving_an_unchanged_register_adds_no_history(): void
    {
        $one = $this->student('S-0001')->public_id;
        $this->saveAttendance($this->mathTeacher, [['student_id' => $one, 'status' => 'present', 'version' => null]])->assertOk();
        $this->travelTo('2026-11-12 08:00:00');

        // Unchanged rows are not corrections: no reason needed, nothing written.
        $version = $this->register($this->mathTeacher)['S-0001']['version'];
        $this->saveAttendance($this->mathTeacher, [['student_id' => $one, 'status' => 'present', 'version' => $version]])->assertOk();

        $this->assertSame(1, RecordChange::count());
    }

    // --- Marks ---------------------------------------------------------------

    public function test_a_stale_mark_save_is_refused_for_review(): void
    {
        $one = $this->student('S-0001')->public_id;
        $loaded = $this->sheet($this->mathTeacher);

        $this->saveMarks($this->admin, [['student_id' => $one, 'mark' => 55, 'comment' => 'Admin entry', 'version' => null]])->assertOk();

        $this->saveMarks($this->mathTeacher, [['student_id' => $one, 'mark' => 90, 'version' => $loaded['S-0001']['version']]])
            ->assertConflict()
            ->assertJsonPath('code', 'record_changed')
            ->assertJsonPath('conflicts.0.current.mark', 55)
            ->assertJsonPath('conflicts.0.current.comment', 'Admin entry')
            ->assertJsonPath('conflicts.0.changed_by', 'Demo Administrator');

        $this->assertEquals(55, $this->sheet($this->mathTeacher)['S-0001']['mark']);
    }

    public function test_a_comment_change_also_changes_the_version(): void
    {
        $one = $this->student('S-0001')->public_id;
        $this->saveMarks($this->mathTeacher, [['student_id' => $one, 'mark' => 70, 'version' => null]])->assertOk();
        $loaded = $this->sheet($this->mathTeacher)['S-0001']['version'];

        $this->saveMarks($this->admin, [['student_id' => $one, 'mark' => 70, 'comment' => 'Well done', 'version' => $loaded]])->assertOk();

        $this->saveMarks($this->mathTeacher, [['student_id' => $one, 'mark' => 75, 'version' => $loaded]])->assertConflict();
    }

    public function test_removing_a_mark_saved_on_an_earlier_day_needs_a_reason_and_history_survives(): void
    {
        $one = $this->student('S-0001')->public_id;
        $this->saveMarks($this->mathTeacher, [['student_id' => $one, 'mark' => 0, 'version' => null]])->assertOk();

        $this->travelTo('2026-11-13 08:00:00');
        $row = $this->sheet($this->mathTeacher)['S-0001'];
        $this->assertTrue($row['needs_reason']);

        $this->saveMarks($this->mathTeacher, [['student_id' => $one, 'mark' => null, 'version' => $row['version']]])
            ->assertUnprocessable()
            ->assertJsonPath('error_codes.reason', ['correction_reason_required']);
        $this->saveMarks($this->mathTeacher, [['student_id' => $one, 'mark' => null, 'version' => $row['version']]], [
            'reason' => 'Zero was typed for a student who missed the test',
        ])->assertOk();

        // Entered again later: one history for the same student, period and subject.
        $this->saveMarks($this->mathTeacher, [['student_id' => $one, 'mark' => 64, 'version' => null]])->assertOk();

        $history = $this->actingAs($this->mathTeacher)->getJson('/api/v1/results/history?'.http_build_query([
            'section_id' => $this->section7A->id,
            'subject_id' => $this->math->id,
            'exam_period_id' => $this->november->id,
            'student_id' => $one,
        ]))->assertOk()->json('data');

        $this->assertSame(['recorded', 'removed', 'recorded'], array_column($history, 'action'));
        $this->assertSame(['mark' => 0, 'not_assessed' => false, 'comment' => null], $history[1]['old']);
        $this->assertSame('Zero was typed for a student who missed the test', $history[1]['reason']);
    }

    // --- Who may read history -----------------------------------------------

    public function test_history_follows_the_same_access_as_the_register(): void
    {
        $one = $this->student('S-0001')->public_id;
        $three = $this->student('S-0003')->public_id; // Grade 8 A
        $query = fn (Section $section, string $student) => '/api/v1/attendance/history?'.http_build_query([
            'section_id' => $section->id,
            'date' => '2026-11-10',
            'student_id' => $student,
        ]);

        $this->actingAs($this->englishTeacher)->getJson($query($this->section7A, $one))->assertOk();
        $this->actingAs($this->englishTeacher)->getJson($query($this->section8A, $three))->assertForbidden();
        $this->actingAs($this->mathTeacher)->getJson($query($this->section7A, $three))->assertNotFound();

        $guardian = User::where('email', 'guardian.one@carebridge.test')->first();
        $this->actingAs($guardian)->getJson($query($this->section7A, $one))->assertForbidden();

        $marks = '/api/v1/results/history?'.http_build_query([
            'section_id' => $this->section7A->id,
            'subject_id' => $this->math->id,
            'exam_period_id' => $this->november->id,
            'student_id' => $one,
        ]);
        $this->actingAs($this->mathTeacher)->getJson($marks)->assertOk();
        $this->actingAs($this->englishTeacher)->getJson($marks)->assertForbidden();
        $this->actingAs($guardian)->getJson($marks)->assertForbidden();
    }
}
