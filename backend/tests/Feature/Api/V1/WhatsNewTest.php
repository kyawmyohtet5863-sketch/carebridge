<?php

namespace Tests\Feature\Api\V1;

use App\Models\Student;
use App\Models\User;
use Database\Seeders\DemoSeeder;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Tests\TestCase;

/**
 * The family overview says what is new (planning report v1.1, section 3):
 * growth entries shared since the guardian last opened the portfolio, and
 * answers since they last opened their requests.
 */
class WhatsNewTest extends TestCase
{
    use RefreshDatabase;

    private User $admin;

    private User $mathTeacher;

    private User $guardianOne;   // mother of S-0001 and S-0003

    private User $guardianTwo;   // father of S-0002

    private Student $studentOne;

    protected function setUp(): void
    {
        parent::setUp();
        $this->seed(DemoSeeder::class);
        $this->travelTo('2026-12-10 09:00:00');
        $this->admin = User::where('email', 'admin@carebridge.test')->first();
        $this->mathTeacher = User::where('email', 'math.teacher@carebridge.test')->first();
        $this->guardianOne = User::where('email', 'guardian.one@carebridge.test')->first();
        $this->guardianTwo = User::where('email', 'guardian.two@carebridge.test')->first();
        $this->studentOne = Student::where('student_number', 'S-0001')->first();
    }

    private function sharedEntry(string $title): string
    {
        $id = $this->actingAs($this->mathTeacher)->postJson("/api/v1/portfolio/students/{$this->studentOne->public_id}/entries", [
            'kind' => 'activity', 'context' => 'school', 'occurred_on' => '2026-12-09', 'title' => $title, 'observation' => 'Practised passing.',
        ])->assertCreated()->json('data.id');
        $this->actingAs($this->mathTeacher)->postJson("/api/v1/portfolio/entries/{$id}/share", [
            'audience' => [$this->guardianOne->public_id], 'student_agreed' => true,
        ])->assertOk();

        return $id;
    }

    /** @return array{0: int, 1: int} new entries and new answers on S-0001's card */
    private function card(): array
    {
        $child = collect($this->actingAs($this->guardianOne)->getJson('/api/v1/my/children')->assertOk()->json('data'))
            ->firstWhere('student_number', 'S-0001');

        return [$child['new_entries'], $child['new_answers']];
    }

    private function portfolio(User $user): array
    {
        return $this->actingAs($user)->getJson("/api/v1/portfolio/students/{$this->studentOne->public_id}")->assertOk()->json('data');
    }

    private function seen(User $user, array $body)
    {
        return $this->actingAs($user)->postJson('/api/v1/seen', $body);
    }

    public function test_shared_entries_are_new_until_the_guardian_has_looked(): void
    {
        $this->assertSame([0, 0], $this->card());
        $entry = $this->sharedEntry('Football practice');
        $this->assertSame([1, 0], $this->card());

        $data = $this->portfolio($this->guardianOne);
        $this->assertTrue($data['entries'][0]['is_new']);
        $this->assertFalse($this->portfolio($this->mathTeacher)['entries'][0]['is_new']);  // the author's own

        $this->travel(5)->minutes();
        $this->seen($this->guardianOne, ['topic' => 'portfolio', 'student' => $this->studentOne->public_id, 'as_of' => $data['seen_as_of']])->assertNoContent();
        $this->assertSame([0, 0], $this->card());
        $this->assertFalse($this->portfolio($this->guardianOne)['entries'][0]['is_new']);

        // A revision is news again.
        $this->travel(1)->hours();
        $this->actingAs($this->mathTeacher)->patchJson("/api/v1/portfolio/entries/{$entry}", ['title' => 'Football club', 'reason' => 'Name.'])->assertOk();
        $this->assertSame([1, 0], $this->card());
    }

    public function test_what_arrives_after_the_page_was_built_stays_new(): void
    {
        $this->sharedEntry('First');
        $asOf = $this->portfolio($this->guardianOne)['seen_as_of'];

        $this->travel(1)->minutes();
        $this->sharedEntry('Second');
        $this->travel(1)->minutes();
        $this->seen($this->guardianOne, ['topic' => 'portfolio', 'student' => $this->studentOne->public_id, 'as_of' => $asOf])->assertNoContent();

        $this->assertSame([1, 0], $this->card());
        // An older look never moves the marker back.
        $this->seen($this->guardianOne, ['topic' => 'portfolio', 'student' => $this->studentOne->public_id, 'as_of' => '2026-01-01T00:00:00+00:00'])->assertNoContent();
        $this->assertSame([1, 0], $this->card());
    }

    public function test_answers_are_new_until_the_guardian_opens_their_requests(): void
    {
        $id = $this->actingAs($this->guardianOne)->postJson("/api/v1/my/children/{$this->studentOne->public_id}/requests", [
            'type' => 'conversation', 'topic' => 'report', 'details' => 'Could we talk?',
        ])->assertCreated()->json('data.id');
        $this->actingAs($this->admin)->postJson("/api/v1/family-requests/{$id}/take", ['take_over' => false])->assertOk();
        $this->assertSame([0, 0], $this->card());

        $this->actingAs($this->admin)->postJson("/api/v1/family-requests/{$id}/resolve", ['outcome' => 'arranged', 'response' => 'Friday at 3pm.'])->assertOk();
        $this->assertSame([0, 1], $this->card());

        $list = $this->actingAs($this->guardianOne)->getJson('/api/v1/my/requests')->assertOk();
        $this->assertTrue($list->json('data.0.is_new'));
        $this->seen($this->guardianOne, ['topic' => 'requests', 'as_of' => $list->json('seen_as_of')])->assertNoContent();

        $this->assertSame([0, 0], $this->card());
        $this->assertFalse($this->actingAs($this->guardianOne)->getJson('/api/v1/my/requests')->json('data.0.is_new'));
    }

    public function test_teachers_see_entries_shared_with_them_as_new(): void
    {
        $newFor = fn () => collect($this->actingAs($this->mathTeacher)->getJson('/api/v1/portfolio/students')->assertOk()->json('data'))
            ->pluck('new_entries', 'student_number')->all();
        $this->assertSame(0, $newFor()['S-0001']);

        $id = $this->actingAs($this->guardianOne)->postJson("/api/v1/portfolio/students/{$this->studentOne->public_id}/entries", [
            'kind' => 'interest', 'context' => 'home', 'occurred_on' => '2026-12-09', 'title' => 'Building a kite', 'observation' => 'Built a kite with her uncle.',
        ])->assertCreated()->json('data.id');
        $this->actingAs($this->guardianOne)->postJson("/api/v1/portfolio/entries/{$id}/share", [
            'audience' => [$this->mathTeacher->public_id], 'student_agreed' => true,
        ])->assertOk();

        $this->assertSame(1, $newFor()['S-0001']);
        $this->assertSame(0, $newFor()['S-0002']);
        $data = $this->portfolio($this->mathTeacher);
        $this->assertTrue(collect($data['entries'])->firstWhere('id', $id)['is_new']);

        $this->seen($this->mathTeacher, ['topic' => 'portfolio', 'student' => $this->studentOne->public_id, 'as_of' => $data['seen_as_of']])->assertNoContent();
        $this->assertSame(0, $newFor()['S-0001']);
    }

    public function test_marking_seen_is_limited_to_the_readers_own_lists(): void
    {
        $now = now()->toIso8601String();
        $this->seen($this->guardianTwo, ['topic' => 'portfolio', 'student' => $this->studentOne->public_id, 'as_of' => $now])->assertNotFound();
        $this->seen($this->mathTeacher, ['topic' => 'requests', 'as_of' => $now])->assertForbidden();
        $this->seen($this->admin, ['topic' => 'requests', 'as_of' => $now])->assertForbidden();
        $this->seen($this->guardianOne, ['topic' => 'portfolio', 'as_of' => $now])->assertUnprocessable();
        $this->seen($this->mathTeacher, ['topic' => 'portfolio', 'student' => $this->studentOne->public_id, 'as_of' => $now])->assertNoContent();
    }
}
