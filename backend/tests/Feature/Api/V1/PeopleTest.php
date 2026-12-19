<?php

namespace Tests\Feature\Api\V1;

use App\Enums\UserRole;
use App\Models\AttendanceRecord;
use App\Models\AuditLog;
use App\Models\Enrollment;
use App\Models\FamilyRequest;
use App\Models\Guardian;
use App\Models\Section;
use App\Models\Student;
use App\Models\Teacher;
use App\Models\User;
use Database\Seeders\DemoSeeder;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Facades\Hash;
use Illuminate\Support\Str;
use Tests\TestCase;

class PeopleTest extends TestCase
{
    use RefreshDatabase;

    private User $admin;

    protected function setUp(): void
    {
        parent::setUp();
        $this->seed(DemoSeeder::class);
        $this->admin = User::where('email', 'admin@carebridge.test')->first();
    }

    private function section(int $gradeLevel, string $name = 'A'): Section
    {
        return Section::whereHas('schoolClass', fn ($q) => $q->where('grade_level', $gradeLevel))->where('name', $name)->first();
    }

    private function guardianUser(string $email): User
    {
        return User::where('email', $email)->first();
    }

    // --- Access control -------------------------------------------------

    public function test_only_administrators_can_manage_people(): void
    {
        $teacher = User::where('role', UserRole::Teacher)->first();
        $guardian = User::where('role', UserRole::Guardian)->first();

        foreach (['/api/v1/students', '/api/v1/teachers', '/api/v1/guardians'] as $url) {
            $this->actingAs($teacher)->getJson($url)->assertForbidden();
            $this->actingAs($guardian)->getJson($url)->assertForbidden();
        }
    }

    // --- Students -------------------------------------------------------

    public function test_creating_a_student_with_a_section_enrolls_them_for_that_year(): void
    {
        $section = $this->section(7);

        $response = $this->actingAs($this->admin)->postJson('/api/v1/students', [
            'student_number' => 'S-0100',
            'name' => 'New Student',
            'date_of_birth' => '2014-02-03',
            'section_id' => $section->id,
        ]);

        $response->assertCreated()
            ->assertJsonPath('data.student_number', 'S-0100')
            ->assertJsonPath('data.section.id', $section->id)
            ->assertJsonPath('data.section.class.name', 'Grade 7')
            ->assertJsonPath('data.guardians', []);

        $this->assertTrue(Str::isUuid($response->json('data.id')));
        $student = Student::where('student_number', 'S-0100')->first();
        $this->assertDatabaseHas('enrollments', [
            'student_id' => $student->id,
            'section_id' => $section->id,
            'academic_year_id' => $section->academic_year_id,
        ]);
        $this->assertTrue(AuditLog::where('action', 'student.created')->exists());
        $this->assertTrue(AuditLog::where('action', 'enrollment.created')->exists());
    }

    public function test_student_number_must_be_unique(): void
    {
        $this->actingAs($this->admin)->postJson('/api/v1/students', ['student_number' => 'S-0001', 'name' => 'Copy'])
            ->assertUnprocessable()->assertJsonValidationErrors(['student_number']);
    }

    public function test_moving_a_student_within_a_year_updates_the_single_enrollment(): void
    {
        $student = Student::where('student_number', 'S-0001')->first(); // Grade 7 A
        $section7B = Section::where('name', 'B')->firstOrFail(); // in the demo data

        $this->actingAs($this->admin)->patchJson("/api/v1/students/{$student->public_id}", ['section_id' => $section7B->id])
            ->assertOk()->assertJsonPath('data.section.name', 'B');

        $this->assertSame(1, Enrollment::where('student_id', $student->id)->count());
        $this->assertSame($section7B->id, Enrollment::where('student_id', $student->id)->value('section_id'));
    }

    public function test_partial_update_keeps_other_fields(): void
    {
        $student = Student::where('student_number', 'S-0002')->first();

        $this->actingAs($this->admin)->patchJson("/api/v1/students/{$student->public_id}", ['is_active' => false])
            ->assertOk()
            ->assertJsonPath('data.is_active', false)
            ->assertJsonPath('data.name', 'Demo Student Two');
    }

    public function test_students_are_paginated_searchable_and_filterable(): void
    {
        $this->actingAs($this->admin)->getJson('/api/v1/students?per_page=2')
            ->assertOk()
            ->assertJsonCount(2, 'data')
            ->assertJsonPath('meta.total', 5)
            ->assertJsonPath('meta.last_page', 3);

        $this->actingAs($this->admin)->getJson('/api/v1/students?q=three')
            ->assertOk()->assertJsonCount(1, 'data')->assertJsonPath('data.0.student_number', 'S-0003');

        $this->actingAs($this->admin)->getJson('/api/v1/students?section_id='.$this->section(7)->id)
            ->assertOk()->assertJsonCount(2, 'data');
    }

    public function test_students_are_addressed_by_uuid_not_integer_id(): void
    {
        $student = Student::first();

        $this->actingAs($this->admin)->getJson("/api/v1/students/{$student->id}")->assertNotFound();
        $this->actingAs($this->admin)->getJson("/api/v1/students/{$student->public_id}")
            ->assertOk()->assertJsonPath('data.id', $student->public_id);
    }

    public function test_a_student_with_attendance_cannot_be_deleted(): void
    {
        $student = Student::where('student_number', 'S-0001')->first();
        AttendanceRecord::create([
            'student_id' => $student->id,
            'section_id' => $this->section(7)->id,
            'attendance_date' => '2026-11-02',
            'status' => 'present',
            'recorded_by' => User::where('role', UserRole::Teacher)->value('id'),
        ]);

        $this->actingAs($this->admin)->deleteJson("/api/v1/students/{$student->public_id}")
            ->assertConflict()->assertJsonPath('message', fn ($m) => str_contains($m, 'Deactivate'));
    }

    public function test_deleting_a_student_removes_enrollment_and_guardian_links(): void
    {
        $student = Student::where('student_number', 'S-0002')->first();

        $this->actingAs($this->admin)->deleteJson("/api/v1/students/{$student->public_id}")->assertNoContent();

        $this->assertModelMissing($student);
        $this->assertDatabaseMissing('enrollments', ['student_id' => $student->id]);
        $this->assertDatabaseMissing('guardian_students', ['student_id' => $student->id]);
    }

    // --- Guardian accounts ----------------------------------------------

    public function test_admin_creates_a_guardian_account_that_can_log_in(): void
    {
        $response = $this->actingAs($this->admin)->postJson('/api/v1/guardians', [
            'name' => 'New Guardian',
            'email' => '  New.Guardian@Example.TEST ',
            'phone' => '09-123456',
            'password' => 'first-password',
        ]);

        $response->assertCreated()
            ->assertJsonPath('data.email', 'new.guardian@example.test')
            ->assertJsonPath('data.students', [])
            ->assertJsonMissingPath('data.password');

        $user = User::where('email', 'new.guardian@example.test')->first();
        $this->assertSame(UserRole::Guardian, $user->role);
        $this->assertTrue(Hash::check('first-password', $user->password));

        $audit = AuditLog::where('action', 'user.created')->latest('id')->first();
        $this->assertArrayNotHasKey('password', $audit->new_values);

        $this->app['auth']->forgetGuards();
        $this->postJson('/api/v1/auth/login', ['email' => 'new.guardian@example.test', 'password' => 'first-password'])
            ->assertOk()->assertJsonPath('data.user.role', 'guardian');
    }

    public function test_account_email_must_be_unique_and_password_long_enough(): void
    {
        $this->actingAs($this->admin)->postJson('/api/v1/guardians', [
            'name' => 'Copy', 'email' => 'GUARDIAN.ONE@carebridge.test', 'password' => 'short',
        ])->assertUnprocessable()->assertJsonValidationErrors(['email', 'password']);
    }

    public function test_deactivating_an_account_signs_it_out_everywhere(): void
    {
        $user = $this->guardianUser('guardian.two@carebridge.test');
        $token = $user->createToken('phone')->plainTextToken;

        $this->actingAs($this->admin)->patchJson("/api/v1/guardians/{$user->public_id}", ['is_active' => false])
            ->assertOk()->assertJsonPath('data.is_active', false);

        $this->assertSame(0, $user->tokens()->count());
        $this->app['auth']->forgetGuards();
        $this->withToken($token)->getJson('/api/v1/me')->assertUnauthorized();
    }

    public function test_a_token_of_an_inactive_user_is_rejected_even_if_not_deleted(): void
    {
        $user = $this->guardianUser('guardian.two@carebridge.test');
        $token = $user->createToken('phone')->plainTextToken;
        $user->forceFill(['is_active' => false])->saveQuietly(); // bypasses AccountService

        $this->withToken($token)->getJson('/api/v1/me')->assertUnauthorized();
    }

    public function test_a_password_is_never_changed_with_the_other_details(): void
    {
        $user = $this->guardianUser('guardian.two@carebridge.test');
        $user->createToken('phone');

        $this->actingAs($this->admin)->patchJson("/api/v1/guardians/{$user->public_id}", ['password' => 'a-new-password'])
            ->assertUnprocessable()->assertJsonPath('error_codes.password', ['prohibited']);

        $this->assertSame(1, $user->tokens()->count());
        $this->assertTrue(Hash::check('password', $user->fresh()->password));
    }

    public function test_guardian_detail_lists_linked_children(): void
    {
        $user = $this->guardianUser('guardian.one@carebridge.test');

        $this->actingAs($this->admin)->getJson("/api/v1/guardians/{$user->public_id}")
            ->assertOk()
            ->assertJsonCount(2, 'data.students')
            ->assertJsonPath('data.students.0.relationship', 'mother');
    }

    // --- Guardian-student links -----------------------------------------

    public function test_admin_links_and_unlinks_a_guardian(): void
    {
        $student = Student::where('student_number', 'S-0002')->first();
        $guardianUser = $this->guardianUser('guardian.one@carebridge.test');

        $this->actingAs($this->admin)->postJson("/api/v1/students/{$student->public_id}/guardians", [
            'guardian_id' => $guardianUser->public_id,
            'relationship' => 'aunt',
            'verification_method' => 'in_person',
            'reason' => 'Met with both parents at the office.',
        ])->assertOk()->assertJsonCount(2, 'data.guardians');

        $this->assertTrue($guardianUser->guardian->isLinkedTo($student));
        $this->assertTrue(AuditLog::where('action', 'guardian_link.created')->exists());

        $this->actingAs($this->admin)->postJson("/api/v1/students/{$student->public_id}/guardians/{$guardianUser->public_id}/revoke", [
            'reason' => 'Entered by mistake.',
        ])->assertOk()->assertJsonPath('data.state', 'revoked');

        $this->assertFalse($guardianUser->guardian->isLinkedTo($student));
        $this->assertTrue(AuditLog::where('action', 'guardian_link.revoked')->exists());
    }

    public function test_the_same_guardian_cannot_be_linked_twice(): void
    {
        $student = Student::where('student_number', 'S-0002')->first();

        $this->actingAs($this->admin)->postJson("/api/v1/students/{$student->public_id}/guardians", [
            'guardian_id' => $this->guardianUser('guardian.two@carebridge.test')->public_id,
            'verification_method' => 'in_person',
            'reason' => 'Again.',
        ])->assertUnprocessable()->assertJsonValidationErrors(['guardian_id']);
    }

    public function test_only_guardian_accounts_can_be_linked(): void
    {
        $student = Student::first();
        $teacher = User::where('role', UserRole::Teacher)->first();

        $this->actingAs($this->admin)->postJson("/api/v1/students/{$student->public_id}/guardians", [
            'guardian_id' => $teacher->public_id,
        ])->assertUnprocessable()->assertJsonValidationErrors(['guardian_id']);
    }

    public function test_unlinking_a_guardian_who_is_not_linked_returns_404(): void
    {
        $student = Student::where('student_number', 'S-0002')->first();
        $other = $this->guardianUser('guardian.one@carebridge.test');

        $this->actingAs($this->admin)->postJson("/api/v1/students/{$student->public_id}/guardians/{$other->public_id}/revoke", ['reason' => 'Test'])
            ->assertNotFound();
    }

    // --- Teacher accounts -----------------------------------------------

    public function test_admin_creates_a_teacher_account(): void
    {
        $this->actingAs($this->admin)->postJson('/api/v1/teachers', [
            'name' => 'New Teacher',
            'email' => 'new.teacher@example.test',
            'password' => 'first-password',
            'staff_number' => 'T-100',
        ])->assertCreated()->assertJsonPath('data.staff_number', 'T-100');

        $this->assertSame(UserRole::Teacher, User::where('email', 'new.teacher@example.test')->value('role'));
    }

    public function test_a_teacher_with_assignments_cannot_be_deleted(): void
    {
        $teacherUser = User::where('email', 'math.teacher@carebridge.test')->first();

        $this->actingAs($this->admin)->deleteJson("/api/v1/teachers/{$teacherUser->public_id}")->assertConflict();
        $this->assertModelExists($teacherUser);
    }

    public function test_people_with_growth_or_family_records_are_deactivated_not_deleted(): void
    {
        $guardian = User::factory()->create();
        $guardian->guardian()->create();
        $teacher = User::factory()->teacher()->create();
        $teacher->teacher()->create();
        $student = Student::create(['student_number' => 'S-900', 'name' => 'Demo Student']);
        $request = new FamilyRequest(['type' => 'correction', 'topic' => 'other', 'details' => 'Demo']);
        $request->forceFill([
            'student_id' => $student->id, 'guardian_id' => $guardian->guardian->id, 'owner_id' => $teacher->id,
        ])->save();

        foreach (["guardians/{$guardian->public_id}", "teachers/{$teacher->public_id}", "students/{$student->public_id}"] as $path) {
            $this->actingAs($this->admin)->deleteJson("/api/v1/{$path}")->assertConflict()->assertJsonPath('code', 'conflict');
        }
        $this->assertNotNull($guardian->guardian->fresh());
        $this->assertNotNull($student->fresh());

        $request->delete();
        $this->actingAs($this->admin)->deleteJson("/api/v1/guardians/{$guardian->public_id}")->assertNoContent();
    }

    public function test_a_teacher_without_history_can_be_deleted(): void
    {
        $user = User::factory()->teacher()->create();
        Teacher::create(['user_id' => $user->id]);

        $this->actingAs($this->admin)->deleteJson("/api/v1/teachers/{$user->public_id}")->assertNoContent();

        $this->assertModelMissing($user);
        $this->assertSame(0, Teacher::where('user_id', $user->id)->count());
    }

    public function test_guardian_and_teacher_urls_do_not_mix(): void
    {
        $guardianUser = $this->guardianUser('guardian.one@carebridge.test');

        // A guardian's id does not resolve as a teacher.
        $this->actingAs($this->admin)->getJson("/api/v1/teachers/{$guardianUser->public_id}")->assertNotFound();
        $this->assertNotNull(Guardian::where('user_id', $guardianUser->id)->first());
    }
}
