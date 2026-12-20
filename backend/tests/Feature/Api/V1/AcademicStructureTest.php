<?php

namespace Tests\Feature\Api\V1;

use App\Models\AcademicYear;
use App\Models\AuditLog;
use App\Models\SchoolClass;
use App\Models\Section;
use App\Models\Subject;
use App\Models\User;
use Database\Seeders\DemoSeeder;
use Illuminate\Foundation\Testing\RefreshDatabase;
use PHPUnit\Framework\Attributes\DataProvider;
use Tests\TestCase;

class AcademicStructureTest extends TestCase
{
    use RefreshDatabase;

    private User $admin;

    protected function setUp(): void
    {
        parent::setUp();
        $this->admin = User::factory()->admin()->create();
    }

    /** @return array<string, array{string}> */
    public static function endpoints(): array
    {
        return [
            'academic years' => ['/api/v1/academic-years'],
            'classes' => ['/api/v1/classes'],
            'sections' => ['/api/v1/sections'],
            'subjects' => ['/api/v1/subjects'],
        ];
    }

    // --- Access control -------------------------------------------------

    #[DataProvider('endpoints')]
    public function test_guests_are_rejected(string $url): void
    {
        $this->getJson($url)->assertUnauthorized();
    }

    #[DataProvider('endpoints')]
    public function test_teachers_and_guardians_are_forbidden(string $url): void
    {
        $this->actingAs(User::factory()->teacher()->create())->getJson($url)->assertForbidden();
        $this->actingAs(User::factory()->guardian()->create())->postJson($url, [])->assertForbidden();
    }

    #[DataProvider('endpoints')]
    public function test_admin_can_list(string $url): void
    {
        $this->actingAs($this->admin)->getJson($url)->assertOk()->assertJsonStructure(['data']);
    }

    // --- Academic years -------------------------------------------------

    public function test_admin_creates_an_academic_year_and_it_is_audited(): void
    {
        $response = $this->actingAs($this->admin)->postJson('/api/v1/academic-years', [
            'name' => '2027-2028',
            'starts_on' => '2027-06-01',
            'ends_on' => '2028-03-31',
        ]);

        $response->assertCreated()
            ->assertJsonPath('data.name', '2027-2028')
            ->assertJsonPath('data.starts_on', '2027-06-01')
            ->assertJsonPath('data.is_current', false);

        $log = AuditLog::sole();
        $this->assertSame('academic_year.created', $log->action);
        $this->assertSame($this->admin->id, $log->user_id);
        $this->assertSame('2027-2028', $log->new_values['name']);
    }

    public function test_academic_year_must_end_after_it_starts(): void
    {
        $this->actingAs($this->admin)->postJson('/api/v1/academic-years', [
            'name' => '2027-2028',
            'starts_on' => '2027-06-01',
            'ends_on' => '2027-01-01',
        ])->assertUnprocessable()->assertJsonValidationErrors(['ends_on']);
    }

    public function test_only_one_academic_year_is_current(): void
    {
        $old = AcademicYear::create(['name' => '2026-2027', 'starts_on' => '2026-06-01', 'ends_on' => '2027-03-31', 'is_current' => true]);

        $this->actingAs($this->admin)->postJson('/api/v1/academic-years', [
            'name' => '2027-2028',
            'starts_on' => '2027-06-01',
            'ends_on' => '2028-03-31',
            'is_current' => true,
        ])->assertCreated();

        $this->assertFalse($old->fresh()->is_current);
        $this->assertSame(1, AcademicYear::where('is_current', true)->count());
    }

    public function test_update_records_only_changed_fields_in_the_audit_log(): void
    {
        $year = AcademicYear::create(['name' => '2026-2027', 'starts_on' => '2026-06-01', 'ends_on' => '2027-03-31']);

        $this->actingAs($this->admin)->putJson("/api/v1/academic-years/{$year->id}", [
            'name' => '2026-2027',
            'starts_on' => '2026-06-01',
            'ends_on' => '2027-04-30',
        ])->assertOk()->assertJsonPath('data.ends_on', '2027-04-30');

        $log = AuditLog::where('action', 'academic_year.updated')->sole();
        $this->assertSame(['ends_on'], array_keys($log->new_values));
    }

    // --- Classes --------------------------------------------------------

    public function test_grade_level_must_be_unique(): void
    {
        SchoolClass::create(['name' => 'Grade 7', 'grade_level' => 7]);

        $this->actingAs($this->admin)->postJson('/api/v1/classes', ['name' => 'Seventh', 'grade_level' => 7])
            ->assertUnprocessable()->assertJsonValidationErrors(['grade_level']);
    }

    public function test_updating_a_class_may_keep_its_own_grade_level(): void
    {
        $class = SchoolClass::create(['name' => 'Grade 7', 'grade_level' => 7]);

        $this->actingAs($this->admin)->putJson("/api/v1/classes/{$class->id}", ['name' => 'Year 7', 'grade_level' => 7])
            ->assertOk()->assertJsonPath('data.name', 'Year 7');
    }

    // --- Sections -------------------------------------------------------

    public function test_section_name_is_unique_per_class_and_year(): void
    {
        $this->seed(DemoSeeder::class); // has Grade 7 section A in 2026-2027
        $grade7 = SchoolClass::where('grade_level', 7)->first();
        $year = AcademicYear::first();

        $this->actingAs($this->admin)->postJson('/api/v1/sections', [
            'class_id' => $grade7->id, 'academic_year_id' => $year->id, 'name' => 'A',
        ])->assertUnprocessable()->assertJsonValidationErrors(['name']);

        $this->actingAs($this->admin)->postJson('/api/v1/sections', [
            'class_id' => $grade7->id, 'academic_year_id' => $year->id, 'name' => 'C',
        ])->assertCreated()
            ->assertJsonPath('data.name', 'C')
            ->assertJsonPath('data.class.name', 'Grade 7')
            ->assertJsonPath('data.academic_year.name', '2026-2027');
    }

    public function test_sections_can_be_filtered_by_class(): void
    {
        $this->seed(DemoSeeder::class);
        $grade8 = SchoolClass::where('grade_level', 8)->first();

        $this->actingAs($this->admin)->getJson("/api/v1/sections?class_id={$grade8->id}")
            ->assertOk()
            ->assertJsonCount(1, 'data')
            ->assertJsonPath('data.0.class.grade_level', 8);
    }

    public function test_section_requires_an_existing_class_and_year(): void
    {
        $this->actingAs($this->admin)->postJson('/api/v1/sections', [
            'class_id' => 999, 'academic_year_id' => 999, 'name' => 'A',
        ])->assertUnprocessable()->assertJsonValidationErrors(['class_id', 'academic_year_id']);
    }

    // --- Subjects -------------------------------------------------------

    public function test_subject_code_is_stored_in_upper_case_and_must_be_unique(): void
    {
        $this->actingAs($this->admin)->postJson('/api/v1/subjects', ['code' => ' hist ', 'name' => 'History'])
            ->assertCreated()->assertJsonPath('data.code', 'HIST');

        $this->actingAs($this->admin)->postJson('/api/v1/subjects', ['code' => 'Hist', 'name' => 'World History'])
            ->assertUnprocessable()->assertJsonValidationErrors(['code']);
    }

    // --- Deleting -------------------------------------------------------

    public function test_records_in_use_cannot_be_deleted(): void
    {
        $this->seed(DemoSeeder::class);
        $this->actingAs($this->admin);

        $year = AcademicYear::first();
        $class = SchoolClass::where('grade_level', 7)->first();
        $section = Section::where('class_id', $class->id)->first();
        $math = Subject::where('code', 'MATH')->first();

        $this->deleteJson("/api/v1/academic-years/{$year->id}")->assertConflict();
        $this->deleteJson("/api/v1/classes/{$class->id}")->assertConflict();
        $this->deleteJson("/api/v1/sections/{$section->id}")->assertConflict();
        $this->deleteJson("/api/v1/subjects/{$math->id}")
            ->assertConflict()
            ->assertJsonPath('message', 'This subject has teacher assignments, results or covered lessons and cannot be deleted.');

        $this->assertModelExists($math);
    }

    public function test_unused_records_can_be_deleted_and_the_deletion_is_audited(): void
    {
        $subject = Subject::create(['code' => 'ART', 'name' => 'Art']);

        $this->actingAs($this->admin)->deleteJson("/api/v1/subjects/{$subject->id}")->assertNoContent();

        $this->assertModelMissing($subject);
        $log = AuditLog::where('action', 'subject.deleted')->sole();
        $this->assertSame('ART', $log->old_values['code']);
    }

    public function test_unknown_record_returns_404(): void
    {
        $this->actingAs($this->admin)->getJson('/api/v1/classes/999')->assertNotFound();
    }
}
