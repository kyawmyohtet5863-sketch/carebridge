<?php

namespace Tests\Feature\Api\V1;

use App\Enums\Capability;
use App\Models\AccessGrant;
use App\Models\AttendanceRecord;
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
 * Planning report v1.1, sections 4 and 11: a Sub-admin granted Grade 7 A can
 * neither read nor change Grade 7 B, and has nothing that was not granted.
 *
 * Demo data: "Demo Grade 7 A Office" holds students.manage and
 * attendance.correct for Grade 7 A only.
 */
class ScopedAccessTest extends TestCase
{
    use RefreshDatabase;
    use SendsRecordVersions;

    private User $mainAdmin;

    private User $office7A;

    private Section $section7A;  // S-0001, S-0002

    private Section $section7B;  // S-0004, S-0005

    protected function setUp(): void
    {
        parent::setUp();
        $this->seed(DemoSeeder::class);
        $this->travelTo('2026-12-01 09:00:00');

        $this->mainAdmin = User::where('email', 'admin@carebridge.test')->first();
        $this->office7A = User::where('email', 'office.7a@carebridge.test')->first();
        $this->section7A = Section::whereHas('schoolClass', fn ($q) => $q->where('grade_level', 7))->where('name', 'A')->first();
        $this->section7B = Section::whereHas('schoolClass', fn ($q) => $q->where('grade_level', 7))->where('name', 'B')->first();
    }

    private function student(string $number): Student
    {
        return Student::where('student_number', $number)->first();
    }

    private function grant(User $user, Capability $capability, ?Section $section, array $extra = []): AccessGrant
    {
        return AccessGrant::create([
            'user_id' => $user->id,
            'capability' => $capability,
            'section_id' => $section?->id,
            'reason' => 'Test',
            'granted_by' => $this->mainAdmin->id,
        ] + $extra);
    }

    // --- What the clients are told -----------------------------------------

    public function test_me_lists_the_sub_admins_capabilities_and_scope(): void
    {
        $this->actingAs($this->office7A)->getJson('/api/v1/me')
            ->assertOk()
            ->assertJsonPath('data.role', 'sub_admin')
            ->assertJsonPath('data.access', [
                'students.manage' => [$this->section7A->id],
                'guardian_links.verify' => [$this->section7A->id],
                'attendance.correct' => [$this->section7A->id],
            ]);

        // Capability names contain dots, so compare the whole map.
        $access = $this->actingAs($this->mainAdmin)->getJson('/api/v1/me')->json('data.access');
        $this->assertSame('school', $access['reports.publish']);
        $this->assertSame('school', $access['settings.academic']);
        $this->assertCount(count(Capability::cases()), $access);
    }

    // --- Students: 7A yes, 7B no ---------------------------------------------

    public function test_the_student_list_only_contains_the_granted_section(): void
    {
        $this->actingAs($this->office7A)->getJson('/api/v1/students')
            ->assertOk()
            ->assertJsonPath('meta.total', 2)
            ->assertJsonPath('data.0.student_number', 'S-0001')
            ->assertJsonPath('data.1.student_number', 'S-0002');

        // Asking for 7B by filter still returns nothing from 7B.
        $this->actingAs($this->office7A)->getJson("/api/v1/students?section_id={$this->section7B->id}")
            ->assertOk()
            ->assertJsonPath('meta.total', 0);
    }

    public function test_a_7b_student_cannot_be_read_changed_or_deleted(): void
    {
        $student7B = $this->student('S-0004');

        $this->actingAs($this->office7A)->getJson("/api/v1/students/{$student7B->public_id}")->assertForbidden();
        $this->actingAs($this->office7A)->patchJson("/api/v1/students/{$student7B->public_id}", ['name' => 'Changed'])->assertForbidden();
        $this->actingAs($this->office7A)->deleteJson("/api/v1/students/{$student7B->public_id}")->assertForbidden();

        $this->assertSame('Demo Student Four', $student7B->fresh()->name);
    }

    public function test_students_cannot_be_moved_or_added_outside_the_grant(): void
    {
        $student7A = $this->student('S-0001');

        // Moving a 7A student into 7B would hand them to a section the Sub-admin does not hold.
        $this->actingAs($this->office7A)->patchJson("/api/v1/students/{$student7A->public_id}", ['section_id' => $this->section7B->id])
            ->assertForbidden();
        $this->assertSame($this->section7A->id, $student7A->fresh()->currentEnrollment->section_id);

        $this->actingAs($this->office7A)->postJson('/api/v1/students', ['student_number' => 'S-0100', 'name' => 'New', 'section_id' => $this->section7B->id])
            ->assertForbidden();
        // A student without a section would be outside every section grant.
        $this->actingAs($this->office7A)->postJson('/api/v1/students', ['student_number' => 'S-0101', 'name' => 'New'])
            ->assertForbidden();

        $this->actingAs($this->office7A)->postJson('/api/v1/students', ['student_number' => 'S-0102', 'name' => 'New', 'section_id' => $this->section7A->id])
            ->assertCreated();
        $this->actingAs($this->office7A)->patchJson("/api/v1/students/{$student7A->public_id}", ['name' => 'Renamed'])
            ->assertOk();
    }

    public function test_the_audit_log_records_whoever_made_each_request(): void
    {
        // Two users through the same (reused) controller: each change must be attributed correctly.
        $this->actingAs($this->mainAdmin)->postJson('/api/v1/students', ['student_number' => 'S-0200', 'name' => 'By admin', 'section_id' => $this->section7A->id])
            ->assertCreated();
        $this->actingAs($this->office7A)->postJson('/api/v1/students', ['student_number' => 'S-0201', 'name' => 'By office', 'section_id' => $this->section7A->id])
            ->assertCreated();

        $creators = AuditLog::where('action', 'student.created')->orderBy('id')->pluck('user_id')->all();
        $this->assertSame([$this->mainAdmin->id, $this->office7A->id], $creators);
    }

    // --- Attendance: 7A any date, 7B never -----------------------------------

    public function test_attendance_is_correctable_in_7a_only(): void
    {
        // Older than the 7-day teacher window: attendance.correct allows any date in the year.
        $this->actingAs($this->office7A)->postJson('/api/v1/attendance/bulk', $this->withAttendanceVersions([
            'section_id' => $this->section7A->id,
            'date' => '2026-09-01',
            'records' => [['student_id' => $this->student('S-0001')->public_id, 'status' => 'late']],
        ]))->assertOk();

        $this->actingAs($this->office7A)->getJson("/api/v1/attendance?section_id={$this->section7B->id}")->assertForbidden();
        $this->actingAs($this->office7A)->postJson('/api/v1/attendance/bulk', $this->withAttendanceVersions([
            'section_id' => $this->section7B->id,
            'date' => '2026-12-01',
            'records' => [['student_id' => $this->student('S-0004')->public_id, 'status' => 'absent']],
        ]))->assertForbidden();
        $this->actingAs($this->office7A)->getJson("/api/v1/attendance/summary?section_id={$this->section7B->id}&from=2026-11-01&to=2026-11-30")
            ->assertForbidden();

        $this->assertDatabaseMissing('attendance_records', ['student_id' => $this->student('S-0004')->id]);
    }

    // --- Nothing that was not granted ----------------------------------------

    public function test_capabilities_that_were_not_granted_are_refused_even_in_7a(): void
    {
        $period = ExamPeriod::first();
        $math = Subject::where('code', 'MATH')->first();

        $this->actingAs($this->office7A)->getJson("/api/v1/results?section_id={$this->section7A->id}&subject_id={$math->id}&exam_period_id={$period->id}")
            ->assertForbidden();
        $this->actingAs($this->office7A)->getJson("/api/v1/monthly-reports?section_id={$this->section7A->id}&exam_period_id={$period->id}")
            ->assertForbidden();
        $this->actingAs($this->office7A)->getJson('/api/v1/teacher-assignments')->assertForbidden();
        $this->actingAs($this->office7A)->getJson('/api/v1/teachers')->assertForbidden();
        $this->actingAs($this->office7A)->postJson('/api/v1/subjects', ['code' => 'ART', 'name' => 'Art'])->assertForbidden();

        // Main Admin only, whatever is granted.
        $this->actingAs($this->office7A)->getJson('/api/v1/guardians')->assertForbidden();

        // Guardian links are granted for 7A only: 7B is refused before validation.
        $guardian = User::where('email', 'guardian.two@carebridge.test')->first();
        $this->actingAs($this->office7A)->postJson("/api/v1/students/{$this->student('S-0004')->public_id}/guardians", [
            'guardian_id' => $guardian->public_id, 'relationship' => 'uncle',
        ])->assertForbidden();
    }

    public function test_school_structure_can_be_read_by_any_administrator(): void
    {
        $this->actingAs($this->office7A)->getJson('/api/v1/sections')->assertOk()->assertJsonCount(3, 'data');
        $this->actingAs($this->office7A)->getJson('/api/v1/subjects')->assertOk();
    }

    public function test_a_school_wide_grant_covers_every_section(): void
    {
        $this->grant($this->office7A, Capability::AttendanceCorrect, null);

        $this->actingAs($this->office7A)->getJson("/api/v1/attendance?section_id={$this->section7B->id}")->assertOk();
    }

    public function test_school_structure_needs_a_school_wide_settings_grant(): void
    {
        $this->grant($this->office7A, Capability::SettingsAcademic, null);

        $this->actingAs($this->office7A)->postJson('/api/v1/subjects', ['code' => 'ART', 'name' => 'Art'])->assertCreated();
    }

    // --- Review and publication are separate ----------------------------------

    public function test_reviewing_and_publishing_are_separate_capabilities(): void
    {
        $report = $this->submittedReport();
        $reviewer = User::factory()->subAdmin()->create();
        $publisher = User::factory()->subAdmin()->create();
        $this->grant($reviewer, Capability::ReportsReview, $this->section7A);
        $this->grant($publisher, Capability::ReportsPublish, $this->section7A);

        $this->actingAs($reviewer)->getJson("/api/v1/monthly-reports/{$report->public_id}")
            ->assertOk()
            ->assertJsonPath('data.can.return', true)
            ->assertJsonPath('data.can.publish', false)
            ->assertJsonPath('data.can.edit', false);
        $this->actingAs($reviewer)->postJson("/api/v1/monthly-reports/{$report->public_id}/publish")->assertForbidden();

        $this->actingAs($publisher)->postJson("/api/v1/monthly-reports/{$report->public_id}/return", ['reason' => 'No'])->assertForbidden();
        $this->actingAs($publisher)->postJson("/api/v1/monthly-reports/{$report->public_id}/publish")->assertOk();
    }

    public function test_a_7a_reviewer_cannot_see_7b_reports(): void
    {
        $reviewer = User::factory()->subAdmin()->create();
        $this->grant($reviewer, Capability::ReportsReview, $this->section7A);
        $period = ExamPeriod::first();

        $this->actingAs($reviewer)->getJson("/api/v1/monthly-reports?section_id={$this->section7B->id}&exam_period_id={$period->id}")
            ->assertForbidden();
    }

    // --- Recording and correcting attendance are separate ---------------------

    /** @param array<string, string> $statuses student number => status */
    private function saveAttendance(User $user, string $date, array $statuses, ?string $reason = null): TestResponse
    {
        return $this->actingAs($user)->postJson('/api/v1/attendance/bulk', $this->withAttendanceVersions([
            'section_id' => $this->section7A->id,
            'date' => $date,
            'records' => collect($statuses)->map(fn ($status, $number) => ['student_id' => $this->student($number)->public_id, 'status' => $status])->values()->all(),
            ...($reason ? ['reason' => $reason] : []),
        ]));
    }

    public function test_taking_attendance_does_not_include_correcting_it(): void
    {
        $clerk = User::factory()->subAdmin()->create();
        $this->grant($clerk, Capability::AttendanceRecord, $this->section7A);

        // A register can be taken, and a slip fixed on the same day.
        $this->saveAttendance($clerk, '2026-12-01', ['S-0001' => 'absent'])->assertOk();
        $this->saveAttendance($clerk, '2026-12-01', ['S-0001' => 'late'])->assertOk()
            ->assertJsonPath('data.students.0.locked', false);

        // The next day it is locked, with or without a reason; a missing entry is not.
        $this->travelTo('2026-12-02 09:00:00');
        $this->actingAs($clerk)->getJson("/api/v1/attendance?section_id={$this->section7A->id}&date=2026-12-01")->assertOk()
            ->assertJsonPath('data.editable', true)
            ->assertJsonPath('data.students.0.locked', true)
            ->assertJsonPath('data.students.1.locked', false);
        $this->saveAttendance($clerk, '2026-12-01', ['S-0001' => 'present'], 'Was there.')
            ->assertUnprocessable()->assertJsonPath('error_codes.records.0', 'attendance_correction_not_allowed');
        $this->saveAttendance($clerk, '2026-12-01', ['S-0002' => 'present'])->assertOk();

        // All or nothing: a locked change refuses the rest of the save too.
        $this->saveAttendance($clerk, '2026-12-01', ['S-0001' => 'present', 'S-0002' => 'absent'], 'x')->assertUnprocessable();
        $this->assertSame(['late', 'present'], AttendanceRecord::orderBy('id')->get()->map(fn ($r) => $r->status->value)->all());
    }

    public function test_taking_attendance_is_for_recent_days_in_the_granted_section(): void
    {
        $clerk = User::factory()->subAdmin()->create();
        $this->grant($clerk, Capability::AttendanceRecord, $this->section7A);

        $this->saveAttendance($clerk, '2026-11-20', ['S-0001' => 'present'])->assertUnprocessable()->assertJsonValidationErrors('date');
        $this->actingAs($clerk)->getJson("/api/v1/attendance?section_id={$this->section7A->id}&date=2026-11-20")
            ->assertOk()->assertJsonPath('data.editable', false);
        $this->actingAs($clerk)->getJson("/api/v1/attendance?section_id={$this->section7B->id}")->assertForbidden();
    }

    public function test_correcting_includes_taking_attendance_and_teachers_can_still_correct(): void
    {
        $this->saveAttendance($this->office7A, '2026-12-01', ['S-0001' => 'absent'])->assertOk();
        $this->travelTo('2026-12-02 09:00:00');

        $this->saveAttendance($this->office7A, '2026-12-01', ['S-0001' => 'late'], 'Came at ten.')->assertOk()
            ->assertJsonPath('data.students.0.locked', false);
        $this->travelTo('2026-12-03 09:00:00');
        $teacher = User::where('email', 'math.teacher@carebridge.test')->first();
        $this->saveAttendance($teacher, '2026-12-01', ['S-0001' => 'present'], 'Wrong row.')->assertOk();
    }

    // --- Downloading reports is separate from reading them --------------------

    public function test_downloading_a_report_needs_its_own_grant(): void
    {
        config(['services.gotenberg.url' => 'http://pdf.test']);
        Http::fake(['http://pdf.test/*' => Http::response('%PDF-1.7', 200)]);
        $report = $this->submittedReport();
        $this->actingAs($this->mainAdmin)->postJson("/api/v1/monthly-reports/{$report->public_id}/publish")->assertOk()
            ->assertJsonPath('data.can.export', true);
        $reviewer = User::factory()->subAdmin()->create();
        $this->grant($reviewer, Capability::ReportsReview, $this->section7A);
        $url = "/api/v1/monthly-reports/{$report->public_id}";

        $this->actingAs($reviewer)->getJson($url)->assertOk()->assertJsonPath('data.can.export', false);
        $this->actingAs($reviewer)->getJson("{$url}/pdf")->assertForbidden();

        // For another section it changes nothing here.
        $this->grant($reviewer, Capability::ReportsExport, $this->section7B);
        $this->actingAs($reviewer)->getJson("{$url}/pdf")->assertForbidden();

        $this->grant($reviewer, Capability::ReportsExport, $this->section7A);
        $this->actingAs($reviewer)->getJson($url)->assertJsonPath('data.can.export', true);
        $this->actingAs($reviewer)->get("{$url}/pdf")->assertOk();

        // Downloading alone does not open a report that could not be read.
        $exporter = User::factory()->subAdmin()->create();
        $this->grant($exporter, Capability::ReportsExport, null);
        $this->actingAs($exporter)->getJson($url)->assertForbidden();
        $this->actingAs($exporter)->getJson("{$url}/pdf")->assertForbidden();

        // Teachers of the section keep the access of the screen.
        $this->actingAs(User::where('email', 'english.teacher@carebridge.test')->first())->get("{$url}/pdf")->assertOk();
    }

    // --- Revocation and expiry apply on the next request ---------------------

    public function test_revoking_access_applies_on_the_next_request(): void
    {
        $url = "/api/v1/attendance?section_id={$this->section7A->id}";
        $this->actingAs($this->office7A)->getJson($url)->assertOk();

        $grant = AccessGrant::where('user_id', $this->office7A->id)->where('capability', 'attendance.correct')->first();
        $this->actingAs($this->mainAdmin)->postJson("/api/v1/access-grants/{$grant->id}/revoke", ['reason' => 'Moved to another role'])
            ->assertOk();

        $this->actingAs($this->office7A)->getJson($url)->assertForbidden();
    }

    public function test_expired_access_stops_working(): void
    {
        $reviewer = User::factory()->subAdmin()->create();
        $this->grant($reviewer, Capability::AttendanceCorrect, $this->section7B, ['expires_at' => '2026-12-05 00:00:00']);
        $url = "/api/v1/attendance?section_id={$this->section7B->id}";

        $this->actingAs($reviewer)->getJson($url)->assertOk();

        $this->travelTo('2026-12-05 00:00:01');
        $this->actingAs($reviewer)->getJson($url)->assertForbidden();
    }

    public function test_a_deactivated_sub_admin_is_signed_out_everywhere(): void
    {
        $token = $this->office7A->createToken('web')->plainTextToken;
        $this->withToken($token)->getJson('/api/v1/me')->assertOk();

        $this->actingAs($this->mainAdmin)->patchJson("/api/v1/sub-admins/{$this->office7A->public_id}", ['is_active' => false])
            ->assertOk();

        $this->app['auth']->forgetGuards();
        $this->withToken($token)->getJson('/api/v1/me')->assertUnauthorized();
    }

    /** Demo Student One's report with both Grade 7 A subjects marked, submitted by the math teacher. */
    private function submittedReport(): MonthlyReport
    {
        $period = ExamPeriod::first();
        foreach (['math.teacher@carebridge.test' => 'MATH', 'english.teacher@carebridge.test' => 'ENG'] as $email => $code) {
            $this->actingAs(User::where('email', $email)->first())->postJson('/api/v1/results/bulk', $this->withMarkVersions([
                'section_id' => $this->section7A->id,
                'subject_id' => Subject::where('code', $code)->value('id'),
                'exam_period_id' => $period->id,
                'records' => [['student_id' => $this->student('S-0001')->public_id, 'mark' => 80]],
            ]))->assertOk();
        }
        $report = MonthlyReport::firstOrFail();
        $this->actingAs(User::where('email', 'math.teacher@carebridge.test')->first())
            ->postJson("/api/v1/monthly-reports/{$report->public_id}/submit")->assertOk();

        return $report;
    }
}
