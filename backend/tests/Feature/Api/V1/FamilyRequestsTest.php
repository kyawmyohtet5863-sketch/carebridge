<?php

namespace Tests\Feature\Api\V1;

use App\Enums\Capability;
use App\Enums\VerificationMethod;
use App\Models\AccessGrant;
use App\Models\AuditLog;
use App\Models\GuardianLink;
use App\Models\Section;
use App\Models\Student;
use App\Models\User;
use Database\Seeders\DemoSeeder;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Testing\TestResponse;
use Tests\TestCase;

/**
 * Family requests (planning report v1.1, section 5): correction request ->
 * assigned reviewer -> response -> accepted change or reasoned decline ->
 * resolved; a conversation request has an owner and a status.
 */
class FamilyRequestsTest extends TestCase
{
    use RefreshDatabase;

    private User $admin;

    private User $office;       // Sub-admin

    private User $guardianOne;  // mother of S-0001 (Grade 7 A) and S-0003 (Grade 8 A)

    private User $guardianTwo;  // father of S-0002

    protected function setUp(): void
    {
        parent::setUp();
        $this->seed(DemoSeeder::class);
        $this->travelTo('2026-12-07 09:00:00');

        $this->admin = User::where('email', 'admin@carebridge.test')->first();
        $this->office = User::where('role', 'sub_admin')->first();
        $this->guardianOne = User::where('email', 'guardian.one@carebridge.test')->first();
        $this->guardianTwo = User::where('email', 'guardian.two@carebridge.test')->first();
    }

    private function student(string $number): Student
    {
        return Student::where('student_number', $number)->first();
    }

    /** @param array<string, mixed> $overrides */
    private function submit(User $guardian, string $number, array $overrides = []): TestResponse
    {
        return $this->actingAs($guardian)->postJson("/api/v1/my/children/{$this->student($number)->public_id}/requests", [
            'type' => 'correction',
            'topic' => 'attendance',
            'related_on' => '2026-12-03',
            'details' => 'She was at school, but is marked absent.',
            ...$overrides,
        ]);
    }

    /** @param array<string, mixed> $body */
    private function step(User $user, string $id, string $step, array $body = []): TestResponse
    {
        return $this->actingAs($user)->postJson("/api/v1/family-requests/{$id}/{$step}", $body);
    }

    private function grantOffice7A(): void
    {
        AccessGrant::forceCreate([
            'user_id' => $this->office->id,
            'capability' => Capability::RequestsManage,
            'section_id' => Section::whereHas('schoolClass', fn ($q) => $q->where('grade_level', 7))->where('name', 'A')->value('id'),
            'granted_by' => $this->admin->id,
            'reason' => 'Test',
        ]);
    }

    public function test_a_correction_request_is_taken_answered_and_resolved(): void
    {
        $id = $this->submit($this->guardianOne, 'S-0001')->assertCreated()
            ->assertJsonPath('data.status', 'submitted')
            ->assertJsonPath('data.owner', null)
            ->json('data.id');

        $answer = ['outcome' => 'corrected', 'response' => 'You are right. It now says present.'];
        $this->step($this->admin, $id, 'resolve', $answer)->assertConflict(); // nobody owns it yet
        $this->step($this->admin, $id, 'take')->assertOk()
            ->assertJsonPath('data.status', 'in_progress')
            ->assertJsonPath('data.is_mine', true)
            ->assertJsonPath('data.outcomes', ['corrected', 'declined']);

        // A response is always needed, and the outcome must fit the request.
        $this->step($this->admin, $id, 'resolve', ['outcome' => 'declined'])
            ->assertUnprocessable()->assertJsonValidationErrors('response');
        $this->step($this->admin, $id, 'resolve', ['outcome' => 'arranged', 'response' => 'x'])
            ->assertUnprocessable()->assertJsonValidationErrors('outcome');
        $this->step($this->admin, $id, 'resolve', $answer)->assertOk()->assertJsonPath('data.status', 'resolved');

        $this->actingAs($this->guardianOne)->getJson('/api/v1/my/requests')->assertOk()
            ->assertJsonPath('data.0.status', 'resolved')
            ->assertJsonPath('data.0.outcome', 'corrected')
            ->assertJsonPath('data.0.owner', $this->admin->name)
            ->assertJsonPath('data.0.response', 'You are right. It now says present.');

        $this->step($this->admin, $id, 'resolve', $answer)->assertConflict();
        $this->actingAs($this->guardianOne)->postJson("/api/v1/my/requests/{$id}/withdraw")->assertConflict();

        // Each step is audited, without what the family wrote.
        $logs = AuditLog::where('action', 'like', 'family_request.%')->orderBy('id')->get();
        $this->assertSame(
            ['family_request.submitted', 'family_request.taken', 'family_request.resolved'],
            $logs->pluck('action')->all(),
        );
        $this->assertStringNotContainsString('marked absent', $logs->toJson());
    }

    public function test_guardians_ask_only_about_their_children_and_see_only_their_own_requests(): void
    {
        $this->submit($this->guardianTwo, 'S-0001')->assertNotFound();
        $id = $this->submit($this->guardianOne, 'S-0001')->assertCreated()->json('data.id');

        // Another verified guardian of the same child does not see it either.
        GuardianLink::forceCreate([
            'guardian_id' => $this->guardianTwo->guardian->id,
            'student_id' => $this->student('S-0001')->id,
            'relationship' => 'uncle',
            'verification_method' => VerificationMethod::EnrollmentRecords,
            'verification_reason' => 'Test',
            'verified_by' => $this->admin->id,
            'verified_at' => now(),
        ]);
        $this->submit($this->guardianTwo, 'S-0001')->assertCreated();
        $this->actingAs($this->guardianTwo)->getJson('/api/v1/my/requests')->assertOk()->assertJsonCount(1, 'data');
        $this->actingAs($this->guardianTwo)->postJson("/api/v1/my/requests/{$id}/withdraw")->assertNotFound();

        // A removed link ends access to the request.
        GuardianLink::where('guardian_id', $this->guardianOne->guardian->id)->update(['revoked_at' => now()]);
        $this->actingAs($this->guardianOne)->getJson('/api/v1/my/requests')->assertOk()->assertJsonCount(0, 'data');
        $this->submit($this->guardianOne, 'S-0001')->assertNotFound();
    }

    public function test_only_administrators_with_the_capability_for_the_section_handle_requests(): void
    {
        $in7A = $this->submit($this->guardianOne, 'S-0001')->json('data.id');
        $in8A = $this->submit($this->guardianOne, 'S-0003')->json('data.id');

        $teacher = User::where('email', 'math.teacher@carebridge.test')->first();
        foreach ([$this->office, $this->guardianOne, $teacher] as $user) {
            $this->actingAs($user)->getJson('/api/v1/family-requests')->assertForbidden();
        }

        $this->grantOffice7A();
        $this->actingAs($this->office)->getJson('/api/v1/family-requests')->assertOk()->assertJsonPath('data.*.id', [$in7A]);
        $this->actingAs($this->office)->getJson("/api/v1/family-requests/{$in8A}")->assertNotFound();
        $this->step($this->office, $in8A, 'take')->assertNotFound();
        $this->step($this->office, $in7A, 'take')->assertOk();

        // The Main Admin sees both, oldest first.
        $this->actingAs($this->admin)->getJson('/api/v1/family-requests')->assertOk()->assertJsonPath('data.*.id', [$in7A, $in8A]);
        $this->actingAs($this->admin)->getJson('/api/v1/family-requests/not-a-uuid')->assertNotFound();
    }

    public function test_taking_over_from_someone_else_is_deliberate(): void
    {
        $this->grantOffice7A();
        $id = $this->submit($this->guardianOne, 'S-0001', ['type' => 'conversation', 'topic' => 'support', 'related_on' => null])
            ->assertCreated()->json('data.id');
        $this->step($this->office, $id, 'take')->assertOk();

        $this->step($this->admin, $id, 'take')->assertConflict();
        $this->step($this->admin, $id, 'resolve', ['outcome' => 'arranged', 'response' => 'x'])->assertConflict();
        $this->step($this->admin, $id, 'take', ['take_over' => true])->assertOk()->assertJsonPath('data.owner', $this->admin->name);
        $this->step($this->office, $id, 'resolve', ['outcome' => 'arranged', 'response' => 'x'])->assertConflict();
        $this->step($this->admin, $id, 'resolve', ['outcome' => 'arranged', 'response' => 'Thursday at 15:00, in the school office.'])
            ->assertOk()->assertJsonPath('data.outcome', 'arranged');
    }

    public function test_a_guardian_can_withdraw_an_open_request(): void
    {
        $id = $this->submit($this->guardianOne, 'S-0001')->json('data.id');
        $this->actingAs($this->guardianOne)->postJson("/api/v1/my/requests/{$id}/withdraw")
            ->assertOk()->assertJsonPath('data.status', 'withdrawn');

        $this->step($this->admin, $id, 'take')->assertConflict();
        $this->actingAs($this->admin)->getJson('/api/v1/family-requests')->assertJsonCount(0, 'data');
        $this->actingAs($this->admin)->getJson('/api/v1/family-requests?status=withdrawn')->assertJsonCount(1, 'data');
    }

    public function test_the_details_are_checked(): void
    {
        $this->submit($this->guardianOne, 'S-0001', ['details' => '', 'topic' => 'fees', 'related_on' => '2026-12-08'])
            ->assertUnprocessable()->assertJsonValidationErrors(['details', 'topic', 'related_on']);
    }
}
