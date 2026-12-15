<?php

namespace Tests\Feature\Api\V1;

use App\Enums\Capability;
use App\Models\AccessGrant;
use App\Models\AttendanceRecord;
use App\Models\AuditLog;
use App\Models\SchoolClosure;
use App\Models\Section;
use App\Models\Student;
use App\Models\User;
use Database\Seeders\DemoSeeder;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Testing\TestResponse;
use Tests\Concerns\SendsRecordVersions;
use Tests\TestCase;

/**
 * School calendar (planning report v1.1, section 6): non-school days are told
 * apart from missing attendance and from absence.
 */
class SchoolCalendarTest extends TestCase
{
    use RefreshDatabase;
    use SendsRecordVersions;

    private User $admin;

    private User $office7A;

    private User $mathTeacher;

    private Section $section7A;

    protected function setUp(): void
    {
        parent::setUp();
        $this->seed(DemoSeeder::class);
        $this->travelTo('2026-11-13 09:00:00'); // a Friday

        $this->admin = User::where('email', 'admin@carebridge.test')->first();
        $this->office7A = User::where('email', 'office.7a@carebridge.test')->first();
        $this->mathTeacher = User::where('email', 'math.teacher@carebridge.test')->first();
        $this->section7A = Section::whereHas('schoolClass', fn ($q) => $q->where('grade_level', 7))->where('name', 'A')->first();
    }

    private function save(User $user, string $date): TestResponse
    {
        return $this->actingAs($user)->postJson('/api/v1/attendance/bulk', $this->withAttendanceVersions([
            'section_id' => $this->section7A->id,
            'date' => $date,
            'records' => [['student_id' => Student::where('student_number', 'S-0001')->value('public_id'), 'status' => 'present']],
        ]));
    }

    private function register(User $user, string $date): TestResponse
    {
        return $this->actingAs($user)->getJson("/api/v1/attendance?section_id={$this->section7A->id}&date={$date}")->assertOk();
    }

    private function close(string $name, string $from, string $to): TestResponse
    {
        return $this->actingAs($this->admin)->postJson('/api/v1/calendar/closures', ['name' => $name, 'starts_on' => $from, 'ends_on' => $to]);
    }

    public function test_weekends_are_days_off_by_default_and_the_school_can_change_them(): void
    {
        $this->actingAs($this->office7A)->getJson('/api/v1/calendar')->assertOk()
            ->assertJsonPath('data.weekly_days_off', [6, 7])->assertJsonPath('data.closures', []);

        // Saturday 7 November
        $this->register($this->mathTeacher, '2026-11-07')
            ->assertJsonPath('data.editable', false)
            ->assertJsonPath('data.day_off', ['type' => 'weekly', 'name' => null]);
        $this->save($this->mathTeacher, '2026-11-07')->assertUnprocessable()
            ->assertJsonPath('error_codes.date', ['not_a_school_day']);
        $this->save($this->admin, '2026-11-07')->assertUnprocessable();

        // A school with Saturday classes.
        $this->actingAs($this->admin)->putJson('/api/v1/calendar/weekly-days-off', ['days' => [7]])->assertOk()
            ->assertJsonPath('data.weekly_days_off', [7]);
        $this->register($this->mathTeacher, '2026-11-07')->assertJsonPath('data.day_off', null)->assertJsonPath('data.editable', true);
        $this->save($this->mathTeacher, '2026-11-07')->assertOk();
        $this->assertTrue(AuditLog::where('action', 'school_setting.updated')->exists());

        // At least one school day, and real weekdays only.
        $this->actingAs($this->admin)->putJson('/api/v1/calendar/weekly-days-off', ['days' => [1, 2, 3, 4, 5, 6, 7]])->assertUnprocessable();
        $this->actingAs($this->admin)->putJson('/api/v1/calendar/weekly-days-off', ['days' => [0]])->assertUnprocessable();
        $this->actingAs($this->admin)->putJson('/api/v1/calendar/weekly-days-off', ['days' => []])->assertOk();
    }

    public function test_a_closure_stops_new_attendance_and_keeps_what_was_recorded(): void
    {
        $this->save($this->mathTeacher, '2026-11-12')->assertOk();

        $this->close('Tazaungdaing holiday', '2026-11-12', '2026-11-13')->assertCreated()
            ->assertJsonPath('data.closures.0.name', 'Tazaungdaing holiday');
        $this->assertTrue(AuditLog::where('action', 'school_closure.created')->exists());

        $this->register($this->mathTeacher, '2026-11-12')
            ->assertJsonPath('data.day_off', ['type' => 'closure', 'name' => 'Tazaungdaing holiday'])
            ->assertJsonPath('data.editable', false)
            ->assertJsonPath('data.students.0.status', 'present');
        $this->save($this->mathTeacher, '2026-11-13')->assertUnprocessable()->assertJsonPath('error_codes.date', ['not_a_school_day']);
        $this->assertSame(1, AttendanceRecord::count());

        // Overlapping, backwards and over-long closures are refused.
        $this->close('Other', '2026-11-13', '2026-11-16')->assertUnprocessable()->assertJsonPath('error_codes.starts_on', ['closure_overlap']);
        $this->close('Other', '2026-11-20', '2026-11-19')->assertUnprocessable()->assertJsonPath('error_codes.ends_on', ['after_or_equal']);
        $this->close('Other', '2026-11-20', '2027-12-01')->assertUnprocessable()->assertJsonPath('error_codes.ends_on', ['closure_too_long']);

        $id = SchoolClosure::first()->id;
        $this->actingAs($this->admin)->deleteJson("/api/v1/calendar/closures/{$id}")->assertNoContent();
        $this->save($this->mathTeacher, '2026-11-13')->assertOk();
        $this->assertTrue(AuditLog::where('action', 'school_closure.deleted')->exists());
    }

    public function test_families_see_the_months_closures(): void
    {
        $this->close('Tazaungdaing holiday', '2026-11-12', '2026-11-13')->assertCreated();
        $this->close('December break', '2026-12-24', '2027-01-02')->assertCreated();
        $guardian = User::where('email', 'guardian.one@carebridge.test')->first();
        $child = Student::where('student_number', 'S-0001')->value('public_id');

        $this->actingAs($guardian)->getJson("/api/v1/my/children/{$child}/attendance?month=2026-11")
            ->assertJsonPath('data.closures', [['name' => 'Tazaungdaing holiday', 'starts_on' => '2026-11-12', 'ends_on' => '2026-11-13']]);
        $this->actingAs($guardian)->getJson("/api/v1/my/children/{$child}/attendance?month=2027-01")
            ->assertJsonPath('data.closures.0.name', 'December break');
    }

    public function test_changing_the_calendar_needs_settings_academic(): void
    {
        $this->actingAs($this->mathTeacher)->getJson('/api/v1/calendar')->assertForbidden();
        $this->actingAs($this->office7A)->putJson('/api/v1/calendar/weekly-days-off', ['days' => [7]])->assertForbidden();
        $this->actingAs($this->office7A)->postJson('/api/v1/calendar/closures', ['name' => 'X', 'starts_on' => '2026-11-20', 'ends_on' => '2026-11-20'])->assertForbidden();

        AccessGrant::forceCreate([
            'user_id' => $this->office7A->id, 'capability' => Capability::SettingsAcademic, 'section_id' => null,
            'granted_by' => $this->admin->id, 'reason' => 'Test',
        ]);
        $this->actingAs($this->office7A)->postJson('/api/v1/calendar/closures', ['name' => 'X', 'starts_on' => '2026-11-20', 'ends_on' => '2026-11-20'])->assertCreated();
        $this->actingAs($this->office7A)->deleteJson('/api/v1/calendar/closures/abc')->assertNotFound();
    }
}
