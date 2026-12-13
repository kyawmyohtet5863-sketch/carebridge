<?php

namespace Tests\Feature\Api\V1;

use App\Enums\Capability;
use App\Models\AccessGrant;
use App\Models\AuditLog;
use App\Models\PortfolioEntry;
use App\Models\Student;
use App\Models\Subject;
use App\Models\User;
use Database\Seeders\DemoSeeder;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Testing\TestResponse;
use Tests\TestCase;

/**
 * The audit log viewer (planning report v1.1, sections 3 and 4): governance
 * events for the Main Admin, a limited part for a Sub-admin with `audit.read`,
 * and nothing that is private to its author.
 */
class AuditLogTest extends TestCase
{
    use RefreshDatabase;

    private User $admin;

    protected function setUp(): void
    {
        parent::setUp();
        $this->seed(DemoSeeder::class);
        $this->admin = User::where('email', 'admin@carebridge.test')->first();
        AuditLog::query()->delete(); // only what each test does
    }

    private function log(string $query = ''): TestResponse
    {
        return $this->actingAs($this->admin)->getJson("/api/v1/audit-log{$query}");
    }

    public function test_governance_events_are_listed_newest_first_with_who_and_what(): void
    {
        $this->travelTo('2026-12-07 09:00:00');
        $id = $this->actingAs($this->admin)->postJson('/api/v1/subjects', ['code' => 'ART', 'name' => 'Art'])->assertCreated()->json('data.id');
        $this->travel(1)->minutes();
        $this->actingAs($this->admin)->putJson("/api/v1/subjects/{$id}", ['code' => 'ART', 'name' => 'Visual art'])->assertOk();
        $this->travel(1)->minutes();
        $this->actingAs($this->admin)->patchJson('/api/v1/school', ['default_locale' => 'my'])->assertOk();

        $rows = $this->log()->assertOk()->json('data');

        $this->assertSame(['school_setting.updated', 'subject.updated', 'subject.created'], array_column($rows, 'action'));
        $this->assertSame(['name' => 'Demo Administrator', 'role' => 'main_admin'], $rows[1]['actor']);
        $this->assertSame('school', $rows[1]['category']);
        $this->assertSame('Visual art', $rows[1]['record']);
        $this->assertSame(['name' => 'Art'], $rows[1]['old_values']);
        $this->assertSame(['name' => 'Visual art'], $rows[1]['new_values']);
        $this->assertSame('2026-12-07T09:01:00+00:00', $rows[1]['at']);
        $this->assertArrayNotHasKey('ip_address', $rows[0]);
        $this->assertArrayNotHasKey('user_agent', $rows[0]);

        // A deleted record keeps the name it had.
        $this->actingAs($this->admin)->deleteJson("/api/v1/subjects/{$id}")->assertNoContent();
        $this->assertSame(['subject.deleted', 'Visual art'], [$this->log()->json('data.0.action'), $this->log()->json('data.0.record')]);
    }

    public function test_private_and_day_to_day_records_stay_out(): void
    {
        $student = Student::first();
        foreach (['portfolio_entry.created', 'portfolio_entry.shared', 'attendance.updated', 'assessment_result.updated', 'report_comment.created', 'support_goal.agreed', 'family_request.submitted'] as $action) {
            AuditLog::create(['action' => $action, 'auditable_type' => $student->getMorphClass(), 'auditable_id' => $student->id, 'new_values' => ['note' => 'private']]);
        }
        AuditLog::create(['action' => 'student.updated', 'auditable_type' => $student->getMorphClass(), 'auditable_id' => $student->id, 'new_values' => ['name' => $student->name]]);

        $rows = $this->log()->json('data');
        $this->assertSame(['student.updated'], array_column($rows, 'action'));
        $this->assertSame("{$student->name} ({$student->student_number})", $rows[0]['record']);
        $this->assertSame(0, PortfolioEntry::count());
    }

    public function test_it_filters_by_category_and_pages(): void
    {
        $subject = Subject::first();
        foreach (['user.created', 'access_grant.revoked', 'guardian_link.revoked', 'monthly_report.published', 'monthly_report.created'] as $action) {
            AuditLog::create(['action' => $action, 'auditable_type' => $subject->getMorphClass(), 'auditable_id' => $subject->id]);
        }

        $this->assertSame(['access_grant.revoked', 'user.created'], array_column($this->log('?category=accounts')->json('data'), 'action'));
        $this->assertSame(['guardian_link.revoked'], array_column($this->log('?category=families')->json('data'), 'action'));
        // Creating a report happens with the first mark: not a governance event.
        $this->assertSame(['monthly_report.published'], array_column($this->log('?category=reports')->json('data'), 'action'));
        $this->log('?category=attendance')->assertUnprocessable()->assertJsonPath('error_codes.category', ['in']);

        for ($i = 0; $i < 30; $i++) {
            AuditLog::create(['action' => 'subject.updated', 'auditable_type' => $subject->getMorphClass(), 'auditable_id' => $subject->id]);
        }
        $this->log('?page=2')->assertJsonPath('meta.total', 34)->assertJsonPath('meta.last_page', 2)->assertJsonCount(9, 'data');
    }

    public function test_a_sub_admin_with_audit_read_reads_school_setup_and_reports_only(): void
    {
        $office = User::where('email', 'office.7a@carebridge.test')->first();
        $subject = Subject::first();
        foreach (['user.created', 'access_grant.created', 'guardian_link_request.approved', 'guardian_link.revoked', 'subject.updated', 'student.updated', 'monthly_report.published'] as $action) {
            AuditLog::create(['action' => $action, 'auditable_type' => $subject->getMorphClass(), 'auditable_id' => $subject->id, 'new_values' => ['evidence_note' => 'Birth certificate seen']]);
        }
        AccessGrant::forceCreate(['user_id' => $office->id, 'capability' => Capability::AuditRead, 'section_id' => null, 'granted_by' => $this->admin->id, 'reason' => 'Test']);

        $all = $this->actingAs($office)->getJson('/api/v1/audit-log')->assertOk();
        $this->assertEqualsCanonicalizing(['subject.updated', 'student.updated', 'monthly_report.published'], array_column($all->json('data'), 'action'));
        $this->assertSame(['school', 'reports'], $all->json('meta.categories'));
        $this->assertSame(['monthly_report.published'], array_column($this->actingAs($office)->getJson('/api/v1/audit-log?category=reports')->json('data'), 'action'));
        foreach (['accounts', 'families'] as $category) {
            $this->actingAs($office)->getJson("/api/v1/audit-log?category={$category}")->assertForbidden();
        }

        // The Main Admin reads everything.
        $this->assertCount(7, $this->log()->json('data'));
        $this->assertSame(['accounts', 'families', 'school', 'reports'], $this->log()->json('meta.categories'));
    }

    public function test_audit_read_is_given_for_the_whole_school_only(): void
    {
        $office = User::where('email', 'office.7a@carebridge.test')->first();
        $section = AccessGrant::where('user_id', $office->id)->whereNotNull('section_id')->value('section_id');

        $this->actingAs($this->admin)->postJson("/api/v1/sub-admins/{$office->public_id}/grants", [
            'capability' => 'audit.read', 'section_id' => $section, 'reason' => 'Checks changes.',
        ])->assertUnprocessable()->assertJsonValidationErrors('section_id');
        $this->actingAs($this->admin)->postJson("/api/v1/sub-admins/{$office->public_id}/grants", [
            'capability' => 'audit.read', 'section_id' => null, 'reason' => 'Checks changes.',
        ])->assertCreated();
        $this->actingAs($office)->getJson('/api/v1/audit-log')->assertOk();
    }

    public function test_nobody_else_can_read_it(): void
    {
        $this->getJson('/api/v1/audit-log')->assertUnauthorized();
        foreach (['office.7a', 'math.teacher', 'guardian.one'] as $email) {
            $this->actingAs(User::where('email', "{$email}@carebridge.test")->first())->getJson('/api/v1/audit-log')->assertForbidden();
        }
    }
}
