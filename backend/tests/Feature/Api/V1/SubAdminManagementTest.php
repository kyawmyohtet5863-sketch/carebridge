<?php

namespace Tests\Feature\Api\V1;

use App\Models\AccessGrant;
use App\Models\AuditLog;
use App\Models\Section;
use App\Models\User;
use Database\Seeders\DemoSeeder;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Testing\TestResponse;
use Tests\TestCase;

/**
 * Administration > People and access > Sub-admin access (planning report
 * v1.1, section 6): only the Main Admin gives or removes access, always with
 * a reason, and nobody can give access to themselves.
 */
class SubAdminManagementTest extends TestCase
{
    use RefreshDatabase;

    private User $mainAdmin;

    private User $office7A;

    private Section $section7A;

    protected function setUp(): void
    {
        parent::setUp();
        $this->seed(DemoSeeder::class);
        $this->mainAdmin = User::where('email', 'admin@carebridge.test')->first();
        $this->office7A = User::where('email', 'office.7a@carebridge.test')->first();
        $this->section7A = Section::where('name', 'A')->whereHas('schoolClass', fn ($q) => $q->where('grade_level', 7))->first();
    }

    private function grant(User $actor, User $subAdmin, array $data): TestResponse
    {
        return $this->actingAs($actor)->postJson("/api/v1/sub-admins/{$subAdmin->public_id}/grants", $data + [
            'section_id' => $this->section7A->id,
            'reason' => 'Covering exam season.',
        ]);
    }

    public function test_the_main_admin_creates_a_sub_admin_with_no_access(): void
    {
        $this->actingAs($this->mainAdmin)->postJson('/api/v1/sub-admins', [
            'name' => 'Exam Office', 'email' => 'Exams@Example.TEST', 'password' => 'long-enough',
        ])
            ->assertCreated()
            ->assertJsonPath('data.email', 'exams@example.test')
            ->assertJsonPath('data.grants', []);

        $this->assertSame('sub_admin', User::where('email', 'exams@example.test')->value('role')->value);
    }

    public function test_the_list_shows_current_access(): void
    {
        $this->actingAs($this->mainAdmin)->getJson('/api/v1/sub-admins')
            ->assertOk()
            ->assertJsonCount(1, 'data')
            ->assertJsonPath('data.0.name', 'Demo Grade 7 A Office')
            ->assertJsonCount(3, 'data.0.grants')
            ->assertJsonPath('data.0.grants.0.capability', 'students.manage')
            ->assertJsonPath('data.0.grants.0.section.class.name', 'Grade 7')
            ->assertJsonPath('data.0.grants.0.granted_by', 'Demo Administrator');
    }

    public function test_granting_access_records_who_why_and_until_when(): void
    {
        $this->grant($this->mainAdmin, $this->office7A, ['capability' => 'reports.review', 'expires_at' => '2030-01-31T00:00:00Z'])
            ->assertCreated()
            ->assertJsonPath('data.capability', 'reports.review')
            ->assertJsonPath('data.capability_label', 'Review reports and return them')
            ->assertJsonPath('data.reason', 'Covering exam season.')
            ->assertJsonPath('data.granted_by', 'Demo Administrator')
            ->assertJsonPath('data.active', true);

        $this->assertNotNull(AccessGrant::where('capability', 'reports.review')->value('expires_at'));
        $this->assertDatabaseHas('audit_logs', ['action' => 'access_grant.created', 'user_id' => $this->mainAdmin->id]);
    }

    public function test_grants_are_validated(): void
    {
        $this->grant($this->mainAdmin, $this->office7A, ['capability' => 'reports.review', 'reason' => ''])
            ->assertUnprocessable()->assertJsonValidationErrors(['reason' => 'Record why this access is being given.']);

        $this->grant($this->mainAdmin, $this->office7A, ['capability' => 'access.delegate'])
            ->assertUnprocessable()->assertJsonValidationErrors('capability');

        $this->grant($this->mainAdmin, $this->office7A, ['capability' => 'settings.academic'])
            ->assertUnprocessable()->assertJsonValidationErrors(['section_id' => 'can only be given for the whole school']);

        $this->grant($this->mainAdmin, $this->office7A, ['capability' => 'reports.review', 'expires_at' => '2020-01-01'])
            ->assertUnprocessable()->assertJsonValidationErrors('expires_at');

        // Already held for Grade 7 A in the demo data.
        $this->grant($this->mainAdmin, $this->office7A, ['capability' => 'students.manage'])
            ->assertUnprocessable()->assertJsonValidationErrors(['capability' => 'already has this access']);
    }

    public function test_a_section_grant_already_covered_by_a_school_wide_one_is_refused(): void
    {
        $this->grant($this->mainAdmin, $this->office7A, ['capability' => 'reports.review', 'section_id' => null])->assertCreated();

        $this->grant($this->mainAdmin, $this->office7A, ['capability' => 'reports.review'])
            ->assertUnprocessable()->assertJsonValidationErrors('capability');
    }

    public function test_revoking_needs_a_reason_and_keeps_the_history(): void
    {
        $grant = AccessGrant::where('user_id', $this->office7A->id)->where('capability', 'students.manage')->first();

        $this->actingAs($this->mainAdmin)->postJson("/api/v1/access-grants/{$grant->id}/revoke", [])
            ->assertUnprocessable()->assertJsonValidationErrors('reason');

        $this->actingAs($this->mainAdmin)->postJson("/api/v1/access-grants/{$grant->id}/revoke", ['reason' => 'Term ended.'])
            ->assertOk()
            ->assertJsonPath('data.active', false)
            ->assertJsonPath('data.revoked_by', 'Demo Administrator')
            ->assertJsonPath('data.revoke_reason', 'Term ended.');

        $this->actingAs($this->mainAdmin)->postJson("/api/v1/access-grants/{$grant->id}/revoke", ['reason' => 'Again'])
            ->assertUnprocessable();

        // Still in the history, but no longer current.
        $this->actingAs($this->mainAdmin)->getJson("/api/v1/sub-admins/{$this->office7A->public_id}/grants")
            ->assertJsonCount(3, 'data');
        $this->actingAs($this->mainAdmin)->getJson('/api/v1/sub-admins')
            ->assertJsonCount(2, 'data.0.grants');
        $this->assertSame(1, AuditLog::where('action', 'access_grant.revoked')->count());
    }

    public function test_a_sub_admin_cannot_change_access_for_themselves_or_anyone_else(): void
    {
        $other = User::factory()->subAdmin()->create();
        $grant = AccessGrant::where('user_id', $this->office7A->id)->first();

        $this->grant($this->office7A, $this->office7A, ['capability' => 'reports.publish'])->assertForbidden();
        $this->grant($this->office7A, $other, ['capability' => 'reports.publish'])->assertForbidden();
        $this->actingAs($this->office7A)->postJson("/api/v1/access-grants/{$grant->id}/revoke", ['reason' => 'x'])->assertForbidden();
        $this->actingAs($this->office7A)->postJson('/api/v1/sub-admins', ['name' => 'X', 'email' => 'x@example.test', 'password' => 'long-enough'])->assertForbidden();
        $this->actingAs($this->office7A)->patchJson("/api/v1/sub-admins/{$other->public_id}", ['is_active' => false])->assertForbidden();
        $this->actingAs($this->office7A)->getJson('/api/v1/sub-admins')->assertForbidden();

        $this->assertSame(0, AccessGrant::where('capability', 'reports.publish')->count());
    }

    public function test_only_sub_admin_accounts_can_receive_grants(): void
    {
        $teacher = User::where('email', 'math.teacher@carebridge.test')->first();

        $this->grant($this->mainAdmin, $teacher, ['capability' => 'reports.publish'])->assertNotFound();
        $this->grant($this->mainAdmin, $this->mainAdmin, ['capability' => 'reports.publish'])->assertNotFound();
    }

    public function test_teachers_and_guardians_cannot_manage_access(): void
    {
        foreach (['math.teacher@carebridge.test', 'guardian.one@carebridge.test'] as $email) {
            $this->actingAs(User::where('email', $email)->first())->getJson('/api/v1/sub-admins')->assertForbidden();
        }
    }
}
