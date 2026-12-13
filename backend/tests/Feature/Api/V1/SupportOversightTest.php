<?php

namespace Tests\Feature\Api\V1;

use App\Enums\Capability;
use App\Models\AccessGrant;
use App\Models\Section;
use App\Models\Student;
use App\Models\SupportGoal;
use App\Models\User;
use Database\Seeders\DemoSeeder;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Tests\TestCase;

/**
 * Support oversight (planning report v1.1, section 3): administrators with
 * `support.manage` read the goals of students in their sections, see which
 * follow-ups are overdue, and take no part in the goals themselves.
 */
class SupportOversightTest extends TestCase
{
    use RefreshDatabase;

    private User $admin;

    private User $office7A;

    private User $mathTeacher;

    private User $guardianOne;

    protected function setUp(): void
    {
        parent::setUp();
        $this->seed(DemoSeeder::class);
        $this->travelTo('2026-12-07 09:00:00');

        $this->admin = User::where('email', 'admin@carebridge.test')->first();
        $this->office7A = User::where('email', 'office.7a@carebridge.test')->first();
        $this->mathTeacher = User::where('email', 'math.teacher@carebridge.test')->first();
        $this->guardianOne = User::where('email', 'guardian.one@carebridge.test')->first();
    }

    private function section(int $grade, string $name): Section
    {
        return Section::whereHas('schoolClass', fn ($q) => $q->where('grade_level', $grade))->where('name', $name)->first();
    }

    private function goal(string $number, string $title, string $status, string $followUpOn): SupportGoal
    {
        return SupportGoal::forceCreate([
            'student_id' => Student::where('student_number', $number)->value('id'),
            'proposed_by' => $this->mathTeacher->id,
            'responsible_user_id' => $this->guardianOne->id,
            'title' => $title,
            'action' => 'One small step.',
            'follow_up_on' => $followUpOn,
            'status' => $status,
            'revision' => 1,
        ]);
    }

    private function grant(Capability $capability, ?Section $section): void
    {
        AccessGrant::forceCreate([
            'user_id' => $this->office7A->id,
            'capability' => $capability,
            'section_id' => $section?->id,
            'granted_by' => $this->admin->id,
            'reason' => 'Test',
        ]);
    }

    /** @return list<string> titles */
    private function titles(User $user, string $query = ''): array
    {
        return array_column($this->actingAs($user)->getJson('/api/v1/support-goals'.$query)->assertOk()->json('data'), 'title');
    }

    public function test_past_follow_up_lists_agreed_unfinished_goals_whose_date_has_passed_earliest_first(): void
    {
        $this->goal('S-0001', 'Active, late', 'active', '2026-12-03');
        $this->goal('S-0003', 'Agreed, never started', 'agreed', '2026-11-28');
        $this->goal('S-0002', 'Reviewed, no decision', 'reviewed', '2026-12-06');
        $this->goal('S-0001', 'Due today', 'active', '2026-12-07');
        $this->goal('S-0002', 'Still proposed', 'proposed', '2026-11-20');
        $this->goal('S-0004', 'Completed', 'completed', '2026-11-20');
        $this->goal('S-0005', 'Closed', 'closed', '2026-11-21');

        $this->assertSame(['Agreed, never started', 'Active, late', 'Reviewed, no decision'], $this->titles($this->admin));

        $first = $this->actingAs($this->admin)->getJson('/api/v1/support-goals')->json('data.0');
        $this->assertTrue($first['past_follow_up']);
        $this->assertSame('S-0003', $first['student']['student_number']);
        $this->assertSame('Grade 8', $first['student']['section']['class']['name']);
        $this->assertSame(['name' => 'Demo Guardian One', 'role' => 'guardian'], $first['responsible']);

        $this->assertSame(
            ['Still proposed', 'Agreed, never started', 'Active, late', 'Reviewed, no decision', 'Due today'],
            $this->titles($this->admin, '?show=open'),
        );
        $this->assertSame(['Closed', 'Completed'], $this->titles($this->admin, '?show=finished'));
        $this->assertSame(['Active, late', 'Reviewed, no decision'], $this->titles($this->admin, '?section_id='.$this->section(7, 'A')->id));
        $this->actingAs($this->admin)->getJson('/api/v1/support-goals?show=everything')->assertUnprocessable();
    }

    public function test_the_goal_is_read_only_with_its_timeline_and_circle(): void
    {
        $id = $this->actingAs($this->mathTeacher)->postJson('/api/v1/support/students/'.Student::where('student_number', 'S-0001')->value('public_id').'/goals', [
            'title' => 'Read aloud with confidence',
            'action' => 'Read one short story aloud at home three evenings a week.',
            'responsible' => $this->guardianOne->public_id,
            'follow_up_on' => '2026-12-19',
        ])->assertCreated()->json('data.id');
        $this->actingAs($this->guardianOne)->postJson("/api/v1/support/goals/{$id}/comment", ['body' => 'She prefers comics.'])->assertOk();

        $data = $this->actingAs($this->admin)->getJson("/api/v1/support-goals/{$id}")->assertOk()->json('data');
        $this->assertSame('Read aloud with confidence', $data['goal']['title']);
        $this->assertSame(['proposed', 'commented'], array_column($data['goal']['events'], 'type'));
        $this->assertSame('She prefers comics.', $data['goal']['events'][1]['body']);
        $this->assertNotContains(true, $data['goal']['can']);
        $this->assertContains('Demo Guardian One', array_column($data['circle'], 'name'));
        $this->assertSame('S-0001', $data['student']['student_number']);

        // Reading is not taking part: administrators are not in the circle.
        $this->actingAs($this->admin)->postJson("/api/v1/support/goals/{$id}/comment", ['body' => 'Hello'])->assertForbidden();
        $this->actingAs($this->admin)->getJson('/api/v1/support-goals/'.fake()->uuid())->assertNotFound();
    }

    public function test_a_sub_admin_sees_only_goals_in_their_sections(): void
    {
        $in = $this->goal('S-0001', 'In 7 A', 'active', '2026-12-01');
        $out = $this->goal('S-0003', 'In 8 A', 'active', '2026-12-01');

        $this->actingAs($this->office7A)->getJson('/api/v1/support-goals')->assertForbidden();
        $this->actingAs($this->office7A)->getJson("/api/v1/support-goals/{$in->public_id}")->assertForbidden();

        $this->grant(Capability::SupportManage, $this->section(7, 'A'));
        $this->assertSame(['In 7 A'], $this->titles($this->office7A));
        $this->assertSame([], $this->titles($this->office7A, '?section_id='.$this->section(8, 'A')->id));
        $this->actingAs($this->office7A)->getJson("/api/v1/support-goals/{$in->public_id}")->assertOk();
        $this->actingAs($this->office7A)->getJson("/api/v1/support-goals/{$out->public_id}")->assertNotFound();

        // Teachers and guardians use their own pages, inside the circle.
        $this->actingAs($this->mathTeacher)->getJson('/api/v1/support-goals')->assertForbidden();
        $this->actingAs($this->guardianOne)->getJson('/api/v1/support-goals')->assertForbidden();
    }

    public function test_the_overview_counts_follow_ups_past_their_date_within_access(): void
    {
        $this->goal('S-0001', 'Late in 7 A', 'active', '2026-12-03');
        $this->goal('S-0003', 'Late in 8 A', 'agreed', '2026-11-28');
        $this->goal('S-0002', 'Due today', 'active', '2026-12-07');

        $this->assertSame(
            ['past_follow_up' => 2, 'earliest_follow_up_on' => '2026-11-28'],
            $this->actingAs($this->admin)->getJson('/api/v1/overview')->json('data.support'),
        );

        $this->assertNull($this->actingAs($this->office7A)->getJson('/api/v1/overview')->json('data.support'));
        $this->grant(Capability::SupportManage, $this->section(7, 'A'));
        $this->assertSame(
            ['past_follow_up' => 1, 'earliest_follow_up_on' => '2026-12-03'],
            $this->actingAs($this->office7A)->getJson('/api/v1/overview')->json('data.support'),
        );
    }

    public function test_the_main_admin_can_grant_it_for_one_section(): void
    {
        $this->actingAs($this->admin)->postJson("/api/v1/sub-admins/{$this->office7A->public_id}/grants", [
            'capability' => 'support.manage',
            'section_id' => $this->section(7, 'A')->id,
            'reason' => 'Coordinates support for 7 A.',
        ])->assertCreated();

        $this->assertSame([$this->section(7, 'A')->id], $this->actingAs($this->office7A)->getJson('/api/v1/me')->json('data.access')['support.manage']);
    }
}
