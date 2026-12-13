<?php

namespace Tests\Feature\Api\V1;

use App\Models\AuditLog;
use App\Models\PortfolioPolicy;
use App\Models\Student;
use App\Models\User;
use Database\Seeders\DemoSeeder;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Testing\TestResponse;
use Tests\TestCase;

/**
 * The school's portfolio sharing rule (planning report v1.1, section 6:
 * "Portfolio audiences and sharing defaults"): the Main Admin decides whom
 * authors may share with and who is ticked in advance, for sharing from then
 * on. It reads nothing and overrides nobody.
 */
class PortfolioSharingRuleTest extends TestCase
{
    use RefreshDatabase;

    private User $admin;

    private User $mathTeacher;

    private User $englishTeacher;

    private User $guardianOne;

    private Student $studentOne;

    protected function setUp(): void
    {
        parent::setUp();
        $this->seed(DemoSeeder::class);
        $this->travelTo('2026-12-05 09:00:00');

        $this->admin = User::where('email', 'admin@carebridge.test')->first();
        $this->mathTeacher = User::where('email', 'math.teacher@carebridge.test')->first();
        $this->englishTeacher = User::where('email', 'english.teacher@carebridge.test')->first();
        $this->guardianOne = User::where('email', 'guardian.one@carebridge.test')->first();
        $this->studentOne = Student::where('student_number', 'S-0001')->first();
    }

    /** @param array<string, mixed> $rule */
    private function setRule(array $rule): TestResponse
    {
        return $this->actingAs($this->admin)->putJson('/api/v1/portfolio-policy', [
            'share_with_guardians' => true, 'share_with_teachers' => true, 'preselect' => 'none', 'reason' => 'Agreed with staff.',
            ...$rule,
        ]);
    }

    private function draft(): string
    {
        return $this->actingAs($this->mathTeacher)->postJson("/api/v1/portfolio/students/{$this->studentOne->public_id}/entries", [
            'kind' => 'activity', 'context' => 'school', 'occurred_on' => '2026-12-03',
            'title' => 'Football practice', 'observation' => 'Practised passing with teammates twice.',
        ])->assertCreated()->json('data.id');
    }

    /** @param list<User> $people */
    private function share(string $entry, array $people): TestResponse
    {
        return $this->actingAs($this->mathTeacher)->postJson("/api/v1/portfolio/entries/{$entry}/share", [
            'audience' => array_map(fn (User $u) => $u->public_id, $people),
            'student_agreed' => true,
        ]);
    }

    public function test_the_main_admin_changes_the_rule_with_a_reason_and_it_is_kept(): void
    {
        $this->actingAs($this->admin)->getJson('/api/v1/portfolio-policy')->assertOk()
            ->assertJsonPath('data.guardians', true)
            ->assertJsonPath('data.teachers', true)
            ->assertJsonPath('data.preselect', 'none')
            ->assertJsonPath('data.changes', []);

        $this->setRule(['share_with_teachers' => false, 'preselect' => 'family'])->assertOk()
            ->assertJsonPath('data.teachers', false)
            ->assertJsonPath('data.preselect', 'family')
            ->assertJsonPath('data.changes.0.reason', 'Agreed with staff.')
            ->assertJsonPath('data.changes.0.changed_by', 'Demo Administrator');
        $this->assertSame(1, AuditLog::where('action', 'portfolio_policy.created')->count());

        $this->setRule(['share_with_teachers' => false, 'preselect' => 'family'])->assertUnprocessable()
            ->assertJsonPath('error_codes.preselect', ['portfolio_policy_unchanged']);
        $this->setRule(['share_with_guardians' => false, 'preselect' => 'family'])->assertUnprocessable()
            ->assertJsonPath('error_codes.preselect', ['portfolio_preselect_not_allowed']);
        $this->setRule(['reason' => ''])->assertUnprocessable()->assertJsonValidationErrors('reason');

        // Pausing: nobody to tick in advance.
        $this->setRule(['share_with_guardians' => false, 'share_with_teachers' => false, 'preselect' => 'everyone'])->assertOk()
            ->assertJsonPath('data.preselect', 'none');
        $this->assertSame(3, PortfolioPolicy::count());
    }

    public function test_only_the_main_admin_sets_it(): void
    {
        foreach (['office.7a', 'math.teacher', 'guardian.one'] as $email) {
            $user = User::where('email', "{$email}@carebridge.test")->first();
            $this->actingAs($user)->getJson('/api/v1/portfolio-policy')->assertForbidden();
            $this->actingAs($user)->putJson('/api/v1/portfolio-policy', [])->assertForbidden();
        }
    }

    public function test_authors_share_only_with_the_people_the_rule_allows(): void
    {
        $this->setRule(['share_with_guardians' => false]);
        $entry = $this->draft();

        $this->actingAs($this->mathTeacher)->getJson("/api/v1/portfolio/students/{$this->studentOne->public_id}")
            ->assertJsonPath('data.sharing', ['guardians' => false, 'teachers' => true, 'preselect' => 'none']);
        $this->share($entry, [$this->guardianOne, $this->englishTeacher])->assertUnprocessable()
            ->assertJsonPath('error_codes.audience', ['portfolio_audience_guardian_not_allowed']);
        $this->share($entry, [$this->englishTeacher])->assertOk();

        $this->setRule(['share_with_guardians' => false, 'share_with_teachers' => false]);
        $this->share($entry, [$this->englishTeacher])->assertUnprocessable()
            ->assertJsonPath('error_codes.audience', ['portfolio_sharing_paused']);
    }

    public function test_entries_already_shared_keep_their_audience(): void
    {
        $entry = $this->draft();
        $this->share($entry, [$this->guardianOne])->assertOk();

        $this->setRule(['share_with_guardians' => false]);

        $this->actingAs($this->guardianOne)->getJson("/api/v1/portfolio/students/{$this->studentOne->public_id}")
            ->assertJsonPath('data.entries.0.title', 'Football practice');
        // The author can still withdraw it.
        $this->actingAs($this->mathTeacher)->postJson("/api/v1/portfolio/entries/{$entry}/withdraw")->assertOk();

        // The rule does not open portfolios to administrators.
        $this->actingAs($this->admin)->getJson("/api/v1/portfolio/students/{$this->studentOne->public_id}")->assertForbidden();
    }
}
