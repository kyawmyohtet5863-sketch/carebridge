<?php

namespace Tests\Feature\Api\V1;

use App\Enums\Capability;
use App\Models\AccessGrant;
use App\Models\ExamPeriod;
use App\Models\MonthlyReport;
use App\Models\Section;
use App\Models\Student;
use App\Models\User;
use Database\Seeders\DemoSeeder;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Tests\TestCase;

/**
 * The Administration overview (planning report v1.1, section 3): a work queue
 * within each administrator's access, without names or student rankings.
 */
class OverviewTest extends TestCase
{
    use RefreshDatabase;

    private User $admin;

    private User $office7A;   // Sub-admin: students, attendance and guardian links for Grade 7 A

    protected function setUp(): void
    {
        parent::setUp();
        $this->seed(DemoSeeder::class);
        $this->travelTo('2026-12-07 09:00:00');

        $this->admin = User::where('email', 'admin@carebridge.test')->first();
        $this->office7A = User::where('email', 'office.7a@carebridge.test')->first();
    }

    private function section(int $grade, string $name): Section
    {
        return Section::whereHas('schoolClass', fn ($q) => $q->where('grade_level', $grade))->where('name', $name)->first();
    }

    private function submitted(string $number, Section $section, string $at): void
    {
        MonthlyReport::forceCreate([
            'student_id' => Student::where('student_number', $number)->value('id'),
            'section_id' => $section->id,
            'exam_period_id' => ExamPeriod::first()->id,
            'status' => 'submitted',
            'submitted_at' => $at,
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

    private function overview(User $user): array
    {
        return $this->actingAs($user)->getJson('/api/v1/overview')->assertOk()->json('data');
    }

    public function test_the_main_admin_sees_everything_waiting_oldest_first(): void
    {
        $this->submitted('S-0004', $this->section(7, 'B'), '2026-12-05 10:00:00');
        $this->submitted('S-0001', $this->section(7, 'A'), '2026-12-03 10:00:00');
        $this->submitted('S-0002', $this->section(7, 'A'), '2026-12-06 10:00:00');
        MonthlyReport::forceCreate([
            'student_id' => Student::where('student_number', 'S-0003')->value('id'),
            'section_id' => $this->section(8, 'A')->id,
            'exam_period_id' => ExamPeriod::first()->id,
            'status' => 'returned',
        ]);

        $data = $this->overview($this->admin);

        $this->assertSame(3, $data['link_requests']['waiting']);
        $this->assertNotNull($data['link_requests']['oldest_at']);
        $this->assertSame(['new' => 0, 'mine' => 0, 'oldest_at' => null], $data['family_requests']);
        // Returned reports are the teachers' work, not the reviewer's.
        $this->assertSame([[7, 'A', 2, '2026-12-03T10:00:00+00:00'], [7, 'B', 1, '2026-12-05T10:00:00+00:00']], array_map(
            fn ($row) => [$row['section']['class']['grade_level'], $row['section']['name'], $row['submitted'], $row['oldest_at']],
            $data['reports'],
        ));
        $this->assertArrayNotHasKey('students', $data['reports'][0]);
    }

    public function test_family_requests_count_new_ones_and_the_users_own(): void
    {
        $guardian = User::where('email', 'guardian.one@carebridge.test')->first();
        $ids = [];
        foreach (['S-0001', 'S-0003', 'S-0001'] as $number) {
            $this->travel(1)->hours();
            $ids[] = $this->actingAs($guardian)->postJson('/api/v1/my/children/'.Student::where('student_number', $number)->value('public_id').'/requests', [
                'type' => 'conversation', 'topic' => 'other', 'details' => 'Could we talk about the trip?',
            ])->assertCreated()->json('data.id');
        }
        $this->actingAs($this->admin)->postJson("/api/v1/family-requests/{$ids[0]}/take")->assertOk();
        $this->grant(Capability::RequestsManage, $this->section(7, 'A'));
        $this->actingAs($this->office7A)->postJson("/api/v1/family-requests/{$ids[2]}/take")->assertOk();

        $mine = $this->overview($this->admin)['family_requests'];
        $this->assertSame([1, 1, '2026-12-07T10:00:00+00:00'], [$mine['new'], $mine['mine'], $mine['oldest_at']]);

        // Grade 7 A only: the Grade 8 request is not theirs to see.
        $office = $this->overview($this->office7A)['family_requests'];
        $this->assertSame([0, 1], [$office['new'], $office['mine']]);
    }

    public function test_a_sub_admin_sees_only_their_own_sections_and_capabilities(): void
    {
        $this->submitted('S-0001', $this->section(7, 'A'), '2026-12-03 10:00:00');
        $this->submitted('S-0004', $this->section(7, 'B'), '2026-12-04 10:00:00');

        $data = $this->overview($this->office7A);
        $this->assertSame(1, $data['link_requests']['waiting']);
        $this->assertNull($data['family_requests']);
        $this->assertNull($data['reports']);

        $this->grant(Capability::ReportsPublish, $this->section(7, 'A'));
        $this->assertSame(['A'], array_column(array_column($this->overview($this->office7A)['reports'], 'section'), 'name'));

        $this->grant(Capability::ReportsReview, null);
        $this->assertCount(2, $this->overview($this->office7A)['reports']);
    }

    public function test_only_administrators_have_an_overview(): void
    {
        $this->getJson('/api/v1/overview')->assertUnauthorized();
        foreach (['math.teacher', 'guardian.one'] as $email) {
            $this->actingAs(User::where('email', "{$email}@carebridge.test")->first())->getJson('/api/v1/overview')->assertForbidden();
        }
    }
}
