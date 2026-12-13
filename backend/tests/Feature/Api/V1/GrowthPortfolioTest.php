<?php

namespace Tests\Feature\Api\V1;

use App\Models\AuditLog;
use App\Models\GuardianLink;
use App\Models\PortfolioEntry;
use App\Models\SchoolSetting;
use App\Models\Student;
use App\Models\TeacherAssignment;
use App\Models\User;
use Database\Seeders\DemoSeeder;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Testing\TestResponse;
use Tests\TestCase;

/**
 * Growth portfolio (planning report v1.1, section 5; Phase 4 exit evidence:
 * "Private draft boundaries, withdrawal ... tested"). Drafts are private to
 * their author, sharing reaches only the people chosen from the student's
 * verified guardians and current teachers, and revision and withdrawal are
 * recorded.
 */
class GrowthPortfolioTest extends TestCase
{
    use RefreshDatabase;

    private User $admin;

    private User $mathTeacher;     // Grade 7 A and Grade 8 A

    private User $englishTeacher;  // Grade 7 A only

    private User $guardianOne;     // mother of S-0001 (Grade 7 A) and S-0003 (Grade 8 A)

    private User $guardianTwo;     // father of S-0002 (Grade 7 A)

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
        $this->guardianTwo = User::where('email', 'guardian.two@carebridge.test')->first();
        $this->studentOne = Student::where('student_number', 'S-0001')->first();
    }

    /** @param array<string, mixed> $overrides */
    private function draft(User $author, array $overrides = []): string
    {
        return $this->actingAs($author)->postJson("/api/v1/portfolio/students/{$this->studentOne->public_id}/entries", [
            'kind' => 'activity',
            'context' => 'school',
            'occurred_on' => '2026-12-03',
            'title' => 'Football practice',
            'observation' => 'Practised passing with teammates twice.',
            'interpretation' => 'Showed persistence in this activity.',
            'student_words' => 'I like it when we pass instead of running alone.',
            ...$overrides,
        ])->assertCreated()->json('data.id');
    }

    /** @param list<User> $people */
    private function share(User $author, string $entry, array $people): TestResponse
    {
        return $this->actingAs($author)->postJson("/api/v1/portfolio/entries/{$entry}/share", [
            'audience' => array_map(fn (User $u) => $u->public_id, $people),
            'student_agreed' => true,
        ]);
    }

    /** @return list<string> the titles of the entries the user can read */
    private function titlesFor(User $user): array
    {
        return $this->actingAs($user)->getJson("/api/v1/portfolio/students/{$this->studentOne->public_id}")
            ->assertOk()->json('data.entries.*.title');
    }

    public function test_a_draft_is_private_to_its_author(): void
    {
        $id = $this->draft($this->mathTeacher);

        $this->actingAs($this->mathTeacher)->getJson("/api/v1/portfolio/students/{$this->studentOne->public_id}")
            ->assertOk()
            ->assertJsonPath('data.entries.0.title', 'Football practice')
            ->assertJsonPath('data.entries.0.status', 'draft')
            ->assertJsonPath('data.entries.0.is_mine', true)
            ->assertJsonPath('data.entries.0.student_words', 'I like it when we pass instead of running alone.');

        // Everyone else in the circle: not listed, not reachable.
        $this->assertSame([], $this->titlesFor($this->englishTeacher));
        $this->assertSame([], $this->titlesFor($this->guardianOne));
        $this->actingAs($this->guardianOne)->patchJson("/api/v1/portfolio/entries/{$id}", ['title' => 'x'])->assertNotFound();
        $this->actingAs($this->englishTeacher)->postJson("/api/v1/portfolio/entries/{$id}/withdraw")->assertNotFound();

        // No administrator override, and no portfolio access for administrators at all.
        $this->actingAs($this->admin)->getJson("/api/v1/portfolio/students/{$this->studentOne->public_id}")->assertForbidden();
        $this->actingAs($this->admin)->getJson('/api/v1/portfolio/students')->assertForbidden();

        // The audit log records that a draft was written, not what it says.
        $log = AuditLog::where('action', 'portfolio_entry.created')->sole();
        $this->assertStringNotContainsString('Football', json_encode($log->new_values));
    }

    public function test_only_people_in_the_students_circle_can_open_their_portfolio(): void
    {
        $url = "/api/v1/portfolio/students/{$this->studentOne->public_id}";

        $this->actingAs($this->guardianTwo)->getJson($url)->assertNotFound();
        $outsider = User::factory()->create(['role' => 'teacher']);
        $this->actingAs($outsider)->getJson($url)->assertNotFound();
        $this->actingAs($this->guardianTwo)->postJson("{$url}/entries", [
            'kind' => 'interest', 'context' => 'home', 'occurred_on' => '2026-12-01',
            'title' => 'Drawing', 'observation' => 'Drew a map.',
        ])->assertNotFound();

        // The circle: verified guardians and current teachers, never the reader themself.
        $this->actingAs($this->mathTeacher)->getJson($url)->assertOk()
            ->assertJsonPath('data.circle', [
                ['id' => $this->guardianOne->public_id, 'name' => 'Demo Guardian One', 'role' => 'guardian', 'detail' => 'mother'],
                ['id' => $this->englishTeacher->public_id, 'name' => 'Demo English Teacher', 'role' => 'teacher', 'detail' => 'English'],
            ]);

        // Who each user may write about.
        $this->actingAs($this->guardianOne)->getJson('/api/v1/portfolio/students')->assertOk()
            ->assertJsonPath('data.*.student_number', ['S-0001', 'S-0003']);
        $this->actingAs($this->englishTeacher)->getJson('/api/v1/portfolio/students')->assertOk()
            ->assertJsonPath('data.*.student_number', ['S-0001', 'S-0002']);
    }

    public function test_sharing_needs_the_students_agreement_and_an_audience_from_the_circle(): void
    {
        $id = $this->draft($this->mathTeacher);
        $url = "/api/v1/portfolio/entries/{$id}/share";

        $this->actingAs($this->mathTeacher)->postJson($url, ['audience' => [$this->guardianOne->public_id]])
            ->assertUnprocessable()->assertJsonValidationErrors('student_agreed');
        $this->actingAs($this->mathTeacher)->postJson($url, ['audience' => [], 'student_agreed' => true])
            ->assertUnprocessable()->assertJsonValidationErrors('audience');

        // Not the whole school: another child's guardian, a teacher of another
        // section, or the author themself are refused.
        $other = User::factory()->create(['role' => 'teacher']);
        foreach ([$this->guardianTwo, $other, $this->mathTeacher] as $person) {
            $this->share($this->mathTeacher, $id, [$this->guardianOne, $person])
                ->assertUnprocessable()
                ->assertJsonPath('error_codes.audience', ['portfolio_audience_not_allowed']);
        }
        $this->assertDatabaseHas('portfolio_entries', ['public_id' => $id, 'status' => 'draft']);
        $this->assertSame(0, PortfolioEntry::where('public_id', $id)->sole()->audience()->count());
    }

    public function test_a_shared_entry_reaches_only_the_people_chosen(): void
    {
        $id = $this->draft($this->mathTeacher);

        $this->share($this->mathTeacher, $id, [$this->guardianOne])->assertOk()
            ->assertJsonPath('data.status', 'shared')
            ->assertJsonPath('data.audience.0.name', 'Demo Guardian One');

        $reader = $this->actingAs($this->guardianOne)->getJson("/api/v1/portfolio/students/{$this->studentOne->public_id}")
            ->assertOk()
            ->assertJsonPath('data.entries.0.title', 'Football practice')
            ->assertJsonPath('data.entries.0.author', ['name' => 'Demo Math Teacher', 'role' => 'teacher'])
            ->assertJsonPath('data.entries.0.is_mine', false)
            ->json('data.entries.0');
        // Who else it went to, and its draft history, are the author's business.
        $this->assertArrayNotHasKey('audience', $reader);
        $this->assertArrayNotHasKey('status', $reader);

        // Not chosen: the English teacher, though in the circle.
        $this->assertSame([], $this->titlesFor($this->englishTeacher));

        // A reader cannot change it.
        $this->actingAs($this->guardianOne)->patchJson("/api/v1/portfolio/entries/{$id}", ['title' => 'x'])->assertForbidden();
        $this->actingAs($this->guardianOne)->postJson("/api/v1/portfolio/entries/{$id}/withdraw")->assertForbidden();

        $this->assertDatabaseHas('audit_logs', ['action' => 'portfolio_entry.shared', 'user_id' => $this->mathTeacher->id]);
    }

    public function test_changing_a_shared_entry_is_a_revision_with_a_reason(): void
    {
        $id = $this->draft($this->mathTeacher);
        // Before sharing, a draft changes freely and the log keeps no content.
        $this->actingAs($this->mathTeacher)->patchJson("/api/v1/portfolio/entries/{$id}", ['title' => 'Football club'])
            ->assertOk()->assertJsonPath('data.revision', 1);
        $this->assertSame(['fields' => ['title']], AuditLog::where('action', 'portfolio_entry.updated')->sole()->new_values);

        $this->share($this->mathTeacher, $id, [$this->guardianOne])->assertOk();

        $this->actingAs($this->mathTeacher)->patchJson("/api/v1/portfolio/entries/{$id}", ['observation' => 'Practised passing three times.'])
            ->assertUnprocessable()
            ->assertJsonPath('error_codes.reason', ['portfolio_revision_reason_required']);

        $this->travelTo('2026-12-06 10:00:00');
        $this->actingAs($this->mathTeacher)->patchJson("/api/v1/portfolio/entries/{$id}", [
            'observation' => 'Practised passing three times.',
            'reason' => 'I miscounted the sessions.',
        ])->assertOk()->assertJsonPath('data.revision', 2);

        $this->actingAs($this->guardianOne)->getJson("/api/v1/portfolio/students/{$this->studentOne->public_id}")
            ->assertJsonPath('data.entries.0.observation', 'Practised passing three times.')
            ->assertJsonPath('data.entries.0.revision', 2)
            ->assertJsonPath('data.entries.0.revision_reason', 'I miscounted the sessions.');

        // The log keeps what the shared version said.
        $log = AuditLog::where('action', 'portfolio_entry.revised')->sole();
        $this->assertSame('Practised passing with teammates twice.', $log->old_values['observation']);
    }

    public function test_readers_can_open_the_earlier_shared_versions(): void
    {
        $entry = $this->draft($this->mathTeacher);
        $edit = fn (array $change, ?string $reason = null) => $this->actingAs($this->mathTeacher)
            ->patchJson("/api/v1/portfolio/entries/{$entry}", [...$change, 'reason' => $reason])->assertOk();
        $revisions = fn (User $user) => $this->actingAs($user)->getJson("/api/v1/portfolio/entries/{$entry}/revisions");

        // Draft wording that nobody else saw is not kept.
        $edit(['observation' => 'Draft wording.']);
        $this->share($this->mathTeacher, $entry, [$this->guardianOne])->assertOk();
        $revisions($this->guardianOne)->assertOk()->assertExactJson(['data' => []]);

        $this->travel(1)->days();
        $edit(['observation' => 'Practised passing three times.'], 'I miscounted the sessions.');
        $this->travel(1)->days();
        $edit(['title' => 'Football club'], 'The club has a name.');

        $list = $revisions($this->guardianOne)->assertOk()->json('data');
        $this->assertSame([2, 1], array_column($list, 'revision'));
        $this->assertSame('Practised passing three times.', $list[0]['observation']);
        $this->assertSame('I miscounted the sessions.', $list[0]['reason']);
        $this->assertSame('Draft wording.', $list[1]['observation']);
        $this->assertSame('Football practice', $list[1]['title']);
        $this->assertNull($list[1]['reason']);
        $this->assertSame('2026-12-05', substr($list[1]['made_at'], 0, 10));
        $this->assertSame('2026-12-06', substr($list[1]['replaced_at'], 0, 10));
        $this->assertSame('2026-12-03', $list[1]['occurred_on']);

        $this->actingAs($this->guardianOne)->getJson("/api/v1/portfolio/students/{$this->studentOne->public_id}")
            ->assertJsonPath('data.entries.0.earlier_versions', 2);
    }

    public function test_earlier_versions_follow_who_may_read_the_entry(): void
    {
        $entry = $this->draft($this->mathTeacher);
        $this->share($this->mathTeacher, $entry, [$this->guardianOne])->assertOk();
        $this->actingAs($this->mathTeacher)->patchJson("/api/v1/portfolio/entries/{$entry}", ['title' => 'Football club', 'reason' => 'Name.'])->assertOk();
        $path = "/api/v1/portfolio/entries/{$entry}/revisions";

        $this->actingAs($this->englishTeacher)->getJson($path)->assertNotFound();  // in the circle, not chosen
        $this->actingAs($this->guardianTwo)->getJson($path)->assertNotFound();     // not in the circle
        $this->actingAs($this->admin)->getJson($path)->assertForbidden();          // no portfolio access
        $this->actingAs($this->guardianOne)->getJson('/api/v1/portfolio/entries/not-an-id/revisions')->assertNotFound();

        $this->actingAs($this->mathTeacher)->postJson("/api/v1/portfolio/entries/{$entry}/withdraw")->assertOk();
        $this->actingAs($this->guardianOne)->getJson($path)->assertNotFound();
        $this->actingAs($this->mathTeacher)->getJson($path)->assertOk()->assertJsonCount(1, 'data');
    }

    public function test_withdrawing_hides_an_entry_until_it_is_shared_again(): void
    {
        $id = $this->draft($this->mathTeacher);
        $this->share($this->mathTeacher, $id, [$this->guardianOne, $this->englishTeacher])->assertOk();

        $this->actingAs($this->mathTeacher)->postJson("/api/v1/portfolio/entries/{$id}/withdraw", ['reason' => 'Shared too early.'])
            ->assertOk()
            ->assertJsonPath('data.status', 'withdrawn')
            ->assertJsonPath('data.withdrawal_reason', 'Shared too early.');

        $this->assertSame([], $this->titlesFor($this->guardianOne));
        $this->assertSame([], $this->titlesFor($this->englishTeacher));
        $this->assertSame(['Football practice'], $this->titlesFor($this->mathTeacher));
        $this->assertDatabaseHas('audit_logs', ['action' => 'portfolio_entry.withdrawn']);

        // Withdrawing twice is not possible; a shared entry cannot be deleted.
        $this->actingAs($this->mathTeacher)->postJson("/api/v1/portfolio/entries/{$id}/withdraw")->assertConflict();
        $this->actingAs($this->mathTeacher)->deleteJson("/api/v1/portfolio/entries/{$id}")->assertConflict();

        // Sharing again, with a smaller audience.
        $this->share($this->mathTeacher, $id, [$this->englishTeacher])->assertOk()->assertJsonPath('data.status', 'shared');
        $this->assertSame([], $this->titlesFor($this->guardianOne));
        $this->assertSame(['Football practice'], $this->titlesFor($this->englishTeacher));
    }

    public function test_leaving_the_circle_ends_access_even_while_listed(): void
    {
        $id = $this->draft($this->mathTeacher);
        $this->share($this->mathTeacher, $id, [$this->guardianOne, $this->englishTeacher])->assertOk();

        GuardianLink::where('guardian_id', $this->guardianOne->guardian->id)
            ->where('student_id', $this->studentOne->id)
            ->update(['revoked_at' => now()]);
        $this->actingAs($this->guardianOne)->getJson("/api/v1/portfolio/students/{$this->studentOne->public_id}")->assertNotFound();

        TeacherAssignment::whereHas('teacher', fn ($q) => $q->where('user_id', $this->englishTeacher->id))->update(['is_active' => false]);
        $this->actingAs($this->englishTeacher)->getJson("/api/v1/portfolio/students/{$this->studentOne->public_id}")->assertNotFound();
    }

    public function test_a_guardian_can_share_a_home_observation_with_a_teacher(): void
    {
        $id = $this->draft($this->guardianOne, [
            'context' => 'home',
            'kind' => 'interest',
            'title' => 'Cooking',
            'observation' => 'Made rice for the family on Saturday.',
            'interpretation' => null,
            'next_step' => 'Ask about the school cooking club.',
        ]);
        $this->assertSame([], $this->titlesFor($this->mathTeacher));

        $this->share($this->guardianOne, $id, [$this->mathTeacher])->assertOk();
        $this->actingAs($this->mathTeacher)->getJson("/api/v1/portfolio/students/{$this->studentOne->public_id}")
            ->assertJsonPath('data.entries.0.title', 'Cooking')
            ->assertJsonPath('data.entries.0.context', 'home')
            ->assertJsonPath('data.entries.0.next_step', 'Ask about the school cooking club.')
            ->assertJsonPath('data.entries.0.author.role', 'guardian');
    }

    public function test_an_unshared_draft_can_be_deleted_and_dates_are_checked(): void
    {
        $id = $this->draft($this->englishTeacher);
        $this->actingAs($this->mathTeacher)->deleteJson("/api/v1/portfolio/entries/{$id}")->assertNotFound();
        $this->actingAs($this->englishTeacher)->deleteJson("/api/v1/portfolio/entries/{$id}")->assertNoContent();
        $this->assertDatabaseMissing('portfolio_entries', ['public_id' => $id]);
        $this->assertDatabaseHas('audit_logs', ['action' => 'portfolio_entry.deleted']);

        $this->actingAs($this->englishTeacher)->postJson("/api/v1/portfolio/students/{$this->studentOne->public_id}/entries", [
            'kind' => 'achievement', 'context' => 'school', 'occurred_on' => '2026-12-09',
            'title' => 'Spelling', 'observation' => 'Not yet.',
        ])->assertUnprocessable()->assertJsonValidationErrors('occurred_on');
    }

    public function test_a_malformed_entry_id_is_not_found(): void
    {
        $this->actingAs($this->mathTeacher)->patchJson('/api/v1/portfolio/entries/not-a-uuid', ['title' => 'x'])->assertNotFound();
    }

    public function test_today_is_the_schools_day_not_the_servers(): void
    {
        SchoolSetting::current()->forceFill(['timezone' => 'Asia/Yangon'])->save();
        // 02:30 on 6 December in Yangon, still 5 December in UTC.
        $this->travelTo('2026-12-05 20:00:00');

        $this->draft($this->mathTeacher, ['occurred_on' => '2026-12-06']);
    }
}
