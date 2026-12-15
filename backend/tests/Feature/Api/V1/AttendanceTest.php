<?php

namespace Tests\Feature\Api\V1;

use App\Enums\UserRole;
use App\Models\AttendanceRecord;
use App\Models\AuditLog;
use App\Models\SchoolSetting;
use App\Models\Section;
use App\Models\Student;
use App\Models\TeacherAssignment;
use App\Models\User;
use Database\Seeders\DemoSeeder;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Testing\TestResponse;
use Tests\Concerns\SendsRecordVersions;
use Tests\TestCase;

class AttendanceTest extends TestCase
{
    use RefreshDatabase;
    use SendsRecordVersions;

    private User $admin;

    private User $mathTeacher;     // teaches Grade 7 A and Grade 8 A

    private User $englishTeacher;  // teaches Grade 7 A only

    private Section $section7A;    // Demo Student One and Two

    private Section $section8A;    // Demo Student Three

    protected function setUp(): void
    {
        parent::setUp();
        $this->seed(DemoSeeder::class);
        // Demo academic year: 2026-06-01 to 2027-03-31. Freeze "now" inside it.
        $this->travelTo('2026-11-10 09:00:00');

        $this->admin = User::where('email', 'admin@carebridge.test')->first();
        $this->mathTeacher = User::where('email', 'math.teacher@carebridge.test')->first();
        $this->englishTeacher = User::where('email', 'english.teacher@carebridge.test')->first();
        $this->section7A = Section::where('name', 'A')->whereHas('schoolClass', fn ($q) => $q->where('grade_level', 7))->first();
        $this->section8A = Section::whereHas('schoolClass', fn ($q) => $q->where('grade_level', 8))->first();
    }

    private function student(string $number): Student
    {
        return Student::where('student_number', $number)->first();
    }

    /** @param array<string, string> $statuses student number => status */
    private function save(User $user, string $date, array $statuses, ?Section $section = null): TestResponse
    {
        $records = [];
        foreach ($statuses as $number => $status) {
            $records[] = ['student_id' => $this->student($number)->public_id, 'status' => $status];
        }

        return $this->actingAs($user)->postJson('/api/v1/attendance/bulk', $this->withAttendanceVersions([
            'section_id' => ($section ?? $this->section7A)->id,
            'date' => $date,
            'records' => $records,
        ]));
    }

    // --- Who may take attendance ----------------------------------------

    public function test_a_teacher_sees_the_register_for_a_section_they_teach(): void
    {
        $this->actingAs($this->mathTeacher)->getJson("/api/v1/attendance?section_id={$this->section7A->id}&date=2026-11-10")
            ->assertOk()
            ->assertJsonPath('data.date', '2026-11-10')
            ->assertJsonPath('data.today', '2026-11-10')
            ->assertJsonPath('data.editable', true)
            ->assertJsonPath('data.section.class.name', 'Grade 7')
            ->assertJsonCount(2, 'data.students')
            ->assertJsonPath('data.students.0.name', 'Demo Student One')
            ->assertJsonPath('data.students.0.status', null);
    }

    public function test_any_subject_assignment_in_the_section_allows_attendance(): void
    {
        $this->actingAs($this->englishTeacher)->getJson("/api/v1/attendance?section_id={$this->section7A->id}")->assertOk();
    }

    public function test_a_teacher_cannot_take_attendance_for_a_section_they_do_not_teach(): void
    {
        $this->actingAs($this->englishTeacher)->getJson("/api/v1/attendance?section_id={$this->section8A->id}")
            ->assertForbidden()
            ->assertJsonPath('message', 'You are not assigned to this section.');

        $this->save($this->englishTeacher, '2026-11-10', ['S-0003' => 'present'], $this->section8A)->assertForbidden();
        $this->assertSame(0, AttendanceRecord::count());
    }

    public function test_a_deactivated_assignment_removes_access(): void
    {
        TeacherAssignment::where('teacher_id', $this->englishTeacher->teacher->id)->update(['is_active' => false]);

        $this->actingAs($this->englishTeacher)->getJson("/api/v1/attendance?section_id={$this->section7A->id}")->assertForbidden();
    }

    public function test_guardians_cannot_use_attendance_endpoints(): void
    {
        $guardian = User::where('role', UserRole::Guardian)->first();

        $this->actingAs($guardian)->getJson("/api/v1/attendance?section_id={$this->section7A->id}")->assertForbidden();
        $this->save($guardian, '2026-11-10', ['S-0001' => 'present'])->assertForbidden();
    }

    public function test_an_administrator_can_take_attendance_for_any_section(): void
    {
        $this->save($this->admin, '2026-11-10', ['S-0003' => 'late'], $this->section8A)
            ->assertOk()->assertJsonPath('data.students.0.status', 'late');
    }

    public function test_unknown_section_returns_404(): void
    {
        $this->actingAs($this->admin)->getJson('/api/v1/attendance?section_id=999')->assertNotFound();
    }

    // --- Saving and correcting ------------------------------------------

    public function test_saving_a_register_records_every_student_and_who_recorded_it(): void
    {
        $this->save($this->mathTeacher, '2026-11-10', ['S-0001' => 'present', 'S-0002' => 'absent'])
            ->assertOk()
            ->assertJsonPath('data.students.0.status', 'present')
            ->assertJsonPath('data.students.1.status', 'absent')
            ->assertJsonPath('data.students.1.recorded_by', 'Demo Math Teacher');

        $this->assertSame(2, AttendanceRecord::where('recorded_by', $this->mathTeacher->id)->count());
        $this->assertSame(2, AuditLog::where('action', 'attendance.created')->count());
    }

    public function test_correcting_a_record_updates_it_and_audits_only_the_change(): void
    {
        $this->save($this->mathTeacher, '2026-11-10', ['S-0001' => 'present', 'S-0002' => 'absent'])->assertOk();

        $this->save($this->englishTeacher, '2026-11-10', ['S-0001' => 'present', 'S-0002' => 'late'])
            ->assertOk()
            ->assertJsonPath('data.students.1.status', 'late')
            ->assertJsonPath('data.students.1.recorded_by', 'Demo English Teacher')
            ->assertJsonPath('data.students.0.recorded_by', 'Demo Math Teacher'); // unchanged record keeps its recorder

        $this->assertSame(2, AttendanceRecord::count());
        $log = AuditLog::where('action', 'attendance.updated')->sole();
        $this->assertSame('absent', $log->old_values['status']);
        $this->assertSame('late', $log->new_values['status']);
    }

    public function test_resaving_the_same_register_changes_nothing(): void
    {
        $this->save($this->mathTeacher, '2026-11-10', ['S-0001' => 'present'])->assertOk();
        $this->save($this->mathTeacher, '2026-11-10', ['S-0001' => 'present'])->assertOk();

        $this->assertSame(0, AuditLog::where('action', 'attendance.updated')->count());
    }

    public function test_one_bad_student_rejects_the_whole_register(): void
    {
        $this->save($this->mathTeacher, '2026-11-10', ['S-0001' => 'present', 'S-0003' => 'present']) // S-0003 is in 8 A
            ->assertUnprocessable()
            ->assertJsonValidationErrors(['records.1.student_id']);

        $this->assertSame(0, AttendanceRecord::count());
    }

    public function test_status_must_be_valid_and_students_listed_once(): void
    {
        $one = $this->student('S-0001')->public_id;

        $this->actingAs($this->mathTeacher)->postJson('/api/v1/attendance/bulk', $this->withAttendanceVersions([
            'section_id' => $this->section7A->id,
            'date' => '2026-11-10',
            'records' => [
                ['student_id' => $one, 'status' => 'sleeping'],
                ['student_id' => $one, 'status' => 'present'],
            ],
        ]))->assertUnprocessable()->assertJsonValidationErrors(['records.0.status', 'records.0.student_id']);
    }

    public function test_inactive_students_are_not_on_the_register(): void
    {
        $this->student('S-0002')->update(['is_active' => false]);

        $this->actingAs($this->mathTeacher)->getJson("/api/v1/attendance?section_id={$this->section7A->id}")
            ->assertOk()->assertJsonCount(1, 'data.students');
    }

    // --- Date rules -----------------------------------------------------

    public function test_attendance_cannot_be_recorded_for_the_future(): void
    {
        $this->save($this->admin, '2026-11-11', ['S-0001' => 'present'])
            ->assertUnprocessable()->assertJsonValidationErrors(['date']);
    }

    public function test_attendance_must_be_within_the_academic_year(): void
    {
        $this->save($this->admin, '2026-05-31', ['S-0001' => 'present'])
            ->assertUnprocessable()
            ->assertJsonPath('errors.date.0', 'The date must be within the 2026-2027 academic year.');
    }

    public function test_teachers_can_correct_only_the_last_seven_days(): void
    {
        $this->save($this->mathTeacher, '2026-11-03', ['S-0001' => 'present'])->assertOk(); // exactly 7 days ago

        $this->save($this->mathTeacher, '2026-11-02', ['S-0001' => 'present'])
            ->assertUnprocessable()
            ->assertJsonPath('errors.date.0', fn ($m) => str_contains($m, 'last 7 days'));

        $this->actingAs($this->mathTeacher)->getJson("/api/v1/attendance?section_id={$this->section7A->id}&date=2026-11-02")
            ->assertOk()->assertJsonPath('data.editable', false);
    }

    public function test_administrators_can_correct_older_dates(): void
    {
        $this->save($this->admin, '2026-09-01', ['S-0001' => 'leave'])->assertOk();
    }

    public function test_today_follows_the_school_timezone(): void
    {
        SchoolSetting::current()->forceFill(['timezone' => 'Asia/Yangon'])->save(); // UTC+06:30
        $this->travelTo('2026-11-09 20:00:00');        // already 10 Nov, 02:30 in Yangon

        $this->actingAs($this->mathTeacher)->getJson("/api/v1/attendance?section_id={$this->section7A->id}")
            ->assertOk()->assertJsonPath('data.date', '2026-11-10');

        $this->save($this->mathTeacher, '2026-11-10', ['S-0001' => 'present'])->assertOk();
    }

    // --- Summary --------------------------------------------------------

    public function test_summary_counts_each_status_per_student(): void
    {
        $this->save($this->mathTeacher, '2026-11-06', ['S-0001' => 'present', 'S-0002' => 'absent'])->assertOk();
        $this->save($this->mathTeacher, '2026-11-09', ['S-0001' => 'late', 'S-0002' => 'absent'])->assertOk();
        $this->save($this->mathTeacher, '2026-11-10', ['S-0001' => 'present', 'S-0002' => 'leave'])->assertOk();

        $this->actingAs($this->mathTeacher)
            ->getJson("/api/v1/attendance/summary?section_id={$this->section7A->id}&from=2026-11-01&to=2026-11-09")
            ->assertOk()
            ->assertJsonPath('data.students.0.name', 'Demo Student One')
            ->assertJsonPath('data.students.0.present', 1)
            ->assertJsonPath('data.students.0.late', 1)
            ->assertJsonPath('data.students.1.absent', 2)
            ->assertJsonPath('data.students.1.leave', 0); // 10 Nov is outside the range
    }

    public function test_summary_is_restricted_like_the_register(): void
    {
        $this->actingAs($this->englishTeacher)
            ->getJson("/api/v1/attendance/summary?section_id={$this->section8A->id}&from=2026-11-01&to=2026-11-30")
            ->assertForbidden();
    }
}
