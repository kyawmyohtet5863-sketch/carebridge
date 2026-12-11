<?php

namespace Tests\Feature\Api\V1;

use App\Models\SchoolSetting;
use App\Models\Student;
use App\Models\User;
use Database\Seeders\DemoSeeder;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Testing\TestResponse;
use Tests\TestCase;

/**
 * Practical support goals (planning report v1.1, section 5; Phase 4 exit
 * evidence: "goal revision tested"): proposed -> agreed -> active -> reviewed
 * -> completed, or revised / closed, shared with the student's circle.
 */
class SupportGoalsTest extends TestCase
{
    use RefreshDatabase;

    private User $admin;

    private User $mathTeacher;     // Grade 7 A and Grade 8 A

    private User $englishTeacher;  // Grade 7 A only

    private User $guardianOne;     // mother of S-0001 (Grade 7 A)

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
    private function propose(array $overrides = []): string
    {
        return $this->actingAs($this->mathTeacher)->postJson("/api/v1/support/students/{$this->studentOne->public_id}/goals", [
            'title' => 'Read aloud with confidence',
            'student_preference' => 'She wants to read football stories.',
            'action' => 'Read one short football story aloud at home three evenings a week.',
            'responsible' => $this->guardianOne->public_id,
            'follow_up_on' => '2026-12-19',
            ...$overrides,
        ])->assertCreated()->json('data.id');
    }

    /** @param array<string, mixed> $body */
    private function step(User $user, string $goal, string $step, array $body = []): TestResponse
    {
        return $this->actingAs($user)->postJson("/api/v1/support/goals/{$goal}/{$step}", $body);
    }

    private function goalsFor(User $user): TestResponse
    {
        return $this->actingAs($user)->getJson("/api/v1/support/students/{$this->studentOne->public_id}");
    }

    /** @return array<string, mixed> the guardian's card for S-0001 on GET /my/children */
    private function card(User $guardian, string $number = 'S-0001'): array
    {
        return collect($this->actingAs($guardian)->getJson('/api/v1/my/children')->assertOk()->json('data'))
            ->firstWhere('student_number', $number);
    }

    public function test_the_family_home_shows_agreed_next_steps_and_goals_to_answer(): void
    {
        $reading = $this->propose();
        $this->assertSame([[], 1], [$this->card($this->guardianOne)['next_steps'], $this->card($this->guardianOne)['goals_to_answer']]);

        $this->step($this->guardianOne, $reading, 'agree', ['revision' => 1])->assertOk();
        $card = $this->card($this->guardianOne);
        $this->assertSame(0, $card['goals_to_answer']);
        $this->assertSame([[
            'id' => $reading,
            'title' => 'Read aloud with confidence',
            'action' => 'Read one short football story aloud at home three evenings a week.',
            'responsible' => 'Demo Guardian One',
            'responsible_is_you' => true,
            'follow_up_on' => '2026-12-19',
            'status' => 'agreed',
        ]], $card['next_steps']);

        $spelling = $this->propose(['title' => 'Spelling games', 'responsible' => $this->englishTeacher->public_id, 'follow_up_on' => '2026-12-12']);
        $this->step($this->mathTeacher, $reading, 'start')->assertOk();
        $this->assertSame(1, $this->card($this->guardianOne)['goals_to_answer']);
        $this->step($this->guardianOne, $spelling, 'agree', ['revision' => 1])->assertOk();
        // Soonest follow-up first.
        $this->assertSame(['Spelling games', 'Read aloud with confidence'], array_column($this->card($this->guardianOne)['next_steps'], 'title'));

        $this->step($this->mathTeacher, $reading, 'close', ['reason' => 'She prefers drawing now.'])->assertOk();
        $this->assertSame(['Spelling games'], array_column($this->card($this->guardianOne)['next_steps'], 'title'));

        // Another family never sees this child's goals.
        $this->assertSame([[], 0], [$this->card($this->guardianTwo, 'S-0002')['next_steps'], $this->card($this->guardianTwo, 'S-0002')['goals_to_answer']]);
    }

    public function test_a_goal_goes_from_proposal_to_completion_with_the_family(): void
    {
        $goal = $this->propose();

        // The family sees the proposal and can agree, but not move it on.
        $this->goalsFor($this->guardianOne)->assertOk()
            ->assertJsonPath('data.can_propose', false)
            ->assertJsonPath('data.goals.0.status', 'proposed')
            ->assertJsonPath('data.goals.0.responsible.name', 'Demo Guardian One')
            ->assertJsonPath('data.goals.0.student_preference', 'She wants to read football stories.')
            ->assertJsonPath('data.goals.0.can.agree', true)
            ->assertJsonPath('data.goals.0.can.start', false);
        $this->step($this->mathTeacher, $goal, 'start')->assertConflict();

        $this->step($this->guardianOne, $goal, 'agree', ['revision' => 1, 'note' => 'Evenings suit us.'])->assertOk()
            ->assertJsonPath('data.status', 'agreed')
            ->assertJsonPath('data.can.agree', false);
        $this->step($this->guardianOne, $goal, 'agree', ['revision' => 1])->assertConflict();

        $this->step($this->englishTeacher, $goal, 'start')->assertOk()->assertJsonPath('data.status', 'active');

        // A review needs evidence of progress; completion needs a reflection.
        $this->step($this->mathTeacher, $goal, 'review')->assertUnprocessable()->assertJsonValidationErrors('evidence');
        $this->step($this->mathTeacher, $goal, 'review', ['evidence' => 'Read four stories; asked for longer ones.'])
            ->assertOk()->assertJsonPath('data.status', 'reviewed');
        $this->step($this->mathTeacher, $goal, 'complete')->assertUnprocessable()->assertJsonValidationErrors('reflection');
        $this->step($this->mathTeacher, $goal, 'complete', ['reflection' => 'Choosing her own stories helped most.'])
            ->assertOk()
            ->assertJsonPath('data.status', 'completed')
            ->assertJsonPath('data.can', [
                'agree' => false, 'comment' => false, 'start' => false, 'review' => false,
                'continue' => false, 'complete' => false, 'revise' => false, 'close' => false,
            ]);

        // The whole timeline is visible to the circle.
        $this->goalsFor($this->guardianOne)
            ->assertJsonPath('data.goals.0.events.*.type', ['proposed', 'agreed', 'started', 'reviewed', 'completed'])
            ->assertJsonPath('data.goals.0.events.1.body', 'Evenings suit us.')
            ->assertJsonPath('data.goals.0.events.1.by.role', 'guardian')
            ->assertJsonPath('data.goals.0.events.4.body', 'Choosing her own stories helped most.');

        $this->assertDatabaseHas('audit_logs', ['action' => 'support_goal.completed', 'user_id' => $this->mathTeacher->id]);
        $this->step($this->guardianOne, $goal, 'comment', ['body' => 'Thank you.'])->assertConflict();
    }

    public function test_only_the_circle_sees_goals_and_only_teachers_move_them_on(): void
    {
        $goal = $this->propose();

        $this->goalsFor($this->guardianTwo)->assertNotFound();
        $this->step($this->guardianTwo, $goal, 'comment', ['body' => 'Hello'])->assertNotFound();
        $this->goalsFor($this->admin)->assertForbidden();
        $this->goalsFor($this->englishTeacher)->assertOk()->assertJsonPath('data.can_propose', true);

        // Guardians agree and comment; they do not propose or move goals on.
        $this->actingAs($this->guardianOne)->postJson("/api/v1/support/students/{$this->studentOne->public_id}/goals", [
            'title' => 'x', 'action' => 'y', 'responsible' => $this->guardianOne->public_id, 'follow_up_on' => '2026-12-19',
        ])->assertForbidden();
        $this->step($this->guardianOne, $goal, 'close', ['reason' => 'No.'])->assertForbidden();

        // Disagreeing respectfully is a comment; it does not agree.
        $this->step($this->guardianOne, $goal, 'comment', ['body' => 'Three evenings is too many during exams.'])
            ->assertOk()->assertJsonPath('data.status', 'proposed');

        // The responsible adult must be in the circle.
        $this->actingAs($this->mathTeacher)->postJson("/api/v1/support/students/{$this->studentOne->public_id}/goals", [
            'title' => 'x', 'action' => 'y', 'responsible' => $this->guardianTwo->public_id, 'follow_up_on' => '2026-12-19',
        ])->assertUnprocessable()->assertJsonPath('error_codes.responsible', ['support_responsible_not_allowed']);
    }

    public function test_a_teacher_records_an_agreement_given_in_person_with_a_note(): void
    {
        $goal = $this->propose();

        $this->step($this->mathTeacher, $goal, 'agree', ['revision' => 1])
            ->assertUnprocessable()
            ->assertJsonPath('error_codes.note', ['support_agreement_note_required']);
        $this->step($this->mathTeacher, $goal, 'agree', ['revision' => 1, 'note' => 'Agreed with her mother at the meeting on 4 December.'])
            ->assertOk()
            ->assertJsonPath('data.status', 'agreed')
            ->assertJsonPath('data.events.1.by.role', 'teacher');
    }

    public function test_revising_a_goal_needs_a_reason_and_agreement_again(): void
    {
        $goal = $this->propose();
        $this->step($this->guardianOne, $goal, 'agree', ['revision' => 1])->assertOk();
        $this->step($this->mathTeacher, $goal, 'start')->assertOk();

        $this->step($this->mathTeacher, $goal, 'revise', ['action' => 'Two evenings a week.'])
            ->assertUnprocessable()->assertJsonValidationErrors('reason');
        $this->step($this->mathTeacher, $goal, 'revise', ['action' => 'Read one short football story aloud at home three evenings a week.', 'reason' => 'x'])
            ->assertUnprocessable()->assertJsonPath('error_codes.plan', ['support_revision_unchanged']);

        $this->step($this->mathTeacher, $goal, 'revise', [
            'action' => 'Read one short football story aloud at home two evenings a week.',
            'responsible' => $this->englishTeacher->public_id,
            'reason' => 'Exams this month: the family asked for fewer evenings.',
        ])->assertOk()
            ->assertJsonPath('data.status', 'proposed')
            ->assertJsonPath('data.revision', 2)
            ->assertJsonPath('data.responsible.name', 'Demo English Teacher')
            ->assertJsonPath('data.events.3.type', 'revised')
            ->assertJsonPath('data.events.3.details.before.action', 'Read one short football story aloud at home three evenings a week.')
            ->assertJsonPath('data.events.3.details.before.responsible', 'Demo Guardian One');

        // Agreeing to the first version does not count for the new one.
        $this->goalsFor($this->guardianOne)->assertJsonPath('data.goals.0.can.agree', true);
        $this->step($this->mathTeacher, $goal, 'start')->assertConflict();
        // Nor does agreeing from a page opened before the revision.
        $this->step($this->guardianOne, $goal, 'agree', ['revision' => 1])->assertConflict();
        $this->step($this->guardianOne, $goal, 'agree', ['revision' => 2])->assertOk()->assertJsonPath('data.status', 'agreed');
    }

    public function test_continuing_sets_a_new_follow_up_and_due_goals_are_flagged(): void
    {
        $goal = $this->propose(['follow_up_on' => '2026-12-07']);
        $this->step($this->guardianOne, $goal, 'agree', ['revision' => 1])->assertOk();
        $this->step($this->mathTeacher, $goal, 'start')->assertOk()->assertJsonPath('data.follow_up_due', false);

        $this->travelTo('2026-12-07 10:00:00');
        $this->goalsFor($this->mathTeacher)->assertJsonPath('data.goals.0.follow_up_due', true);

        $this->step($this->mathTeacher, $goal, 'review', ['evidence' => 'Read twice.'])->assertOk();
        $this->step($this->mathTeacher, $goal, 'continue', ['follow_up_on' => '2026-12-01'])
            ->assertUnprocessable()->assertJsonValidationErrors('follow_up_on');
        $this->step($this->mathTeacher, $goal, 'continue', ['follow_up_on' => '2026-12-21', 'note' => 'Keep going over the holiday.'])
            ->assertOk()
            ->assertJsonPath('data.status', 'active')
            ->assertJsonPath('data.follow_up_on', '2026-12-21')
            ->assertJsonPath('data.follow_up_due', false)
            ->assertJsonPath('data.events.4.details.follow_up_on', ['from' => '2026-12-07', 'to' => '2026-12-21']);
    }

    public function test_closing_a_goal_needs_a_reason_and_ends_it(): void
    {
        $goal = $this->propose();
        $this->step($this->mathTeacher, $goal, 'close')->assertUnprocessable()->assertJsonValidationErrors('reason');
        $this->step($this->mathTeacher, $goal, 'close', ['reason' => 'She is more interested in drawing now.'])
            ->assertOk()->assertJsonPath('data.status', 'closed');

        $this->step($this->guardianOne, $goal, 'agree', ['revision' => 1])->assertConflict();
        $this->step($this->mathTeacher, $goal, 'revise', ['title' => 'Again', 'reason' => 'x'])->assertConflict();

        // Open goals are listed before finished ones.
        $second = $this->propose(['title' => 'Draw a comic each week']);
        $this->goalsFor($this->guardianOne)->assertJsonPath('data.goals.*.id', [$second, $goal]);
    }

    public function test_a_malformed_goal_id_is_not_found(): void
    {
        $this->step($this->mathTeacher, 'not-a-uuid', 'start')->assertNotFound();
    }

    public function test_follow_ups_use_the_schools_day_not_the_servers(): void
    {
        SchoolSetting::current()->forceFill(['timezone' => 'Asia/Yangon'])->save();
        $goal = $this->propose(['follow_up_on' => '2026-12-06']);
        $this->step($this->guardianOne, $goal, 'agree', ['revision' => 1])->assertOk();
        $this->step($this->mathTeacher, $goal, 'start')->assertOk()->assertJsonPath('data.follow_up_due', false);

        // 02:30 on 6 December in Yangon, still 5 December in UTC.
        $this->travelTo('2026-12-05 20:00:00');
        $this->goalsFor($this->mathTeacher)->assertJsonPath('data.goals.0.follow_up_due', true);
        $this->step($this->mathTeacher, $goal, 'revise', ['follow_up_on' => '2026-12-05', 'reason' => 'Sooner.'])
            ->assertUnprocessable()->assertJsonValidationErrors('follow_up_on');
    }
}
