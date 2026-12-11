<?php

namespace Tests\Feature\Api\V1;

use App\Enums\Locale;
use App\Models\AccessGrant;
use App\Models\AuditLog;
use App\Models\ExamPeriod;
use App\Models\GuardianLink;
use App\Models\MonthlyReport;
use App\Models\ReportPublication;
use App\Models\SchoolSetting;
use App\Models\Section;
use App\Models\Student;
use App\Models\User;
use App\Services\ReportPdf;
use App\Services\SchoolClock;
use Database\Seeders\DemoSeeder;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Testing\TestResponse;
use Tests\TestCase;

/** The school's timezone as a setting (planning report v1.1, section 6). */
class SchoolTimezoneTest extends TestCase
{
    use RefreshDatabase;

    private User $admin;

    private User $office7A;

    private User $mathTeacher;

    private Section $section7A;

    protected function setUp(): void
    {
        parent::setUp();
        $this->seed(DemoSeeder::class);
        $this->travelTo('2026-11-09 20:00:00'); // 10 November, 02:30 in Yangon

        $this->admin = User::where('email', 'admin@carebridge.test')->first();
        $this->office7A = User::where('email', 'office.7a@carebridge.test')->first();
        $this->mathTeacher = User::where('email', 'math.teacher@carebridge.test')->first();
        $this->section7A = Section::where('name', 'A')->whereHas('schoolClass', fn ($q) => $q->where('grade_level', 7))->first();
    }

    private function change(string $timezone, ?User $user = null): TestResponse
    {
        return $this->actingAs($user ?? $this->admin)->putJson('/api/v1/school/timezone', ['timezone' => $timezone]);
    }

    private function registerDate(): string
    {
        return $this->actingAs($this->mathTeacher)->getJson("/api/v1/attendance?section_id={$this->section7A->id}")->json('data.date');
    }

    public function test_changing_the_timezone_changes_what_today_is(): void
    {
        $this->assertSame('2026-11-09', $this->registerDate());

        $this->change('Asia/Yangon')->assertOk()->assertJsonPath('data.timezone', 'Asia/Yangon');

        $this->assertSame('2026-11-10', $this->registerDate());
        $this->getJson('/api/v1/school')->assertJsonPath('data.timezone', 'Asia/Yangon');
        $log = AuditLog::where('action', 'school_setting.updated')->sole();
        $this->assertSame('UTC', $log->old_values['timezone']);
        $this->assertSame('Asia/Yangon', $log->new_values['timezone']);
    }

    public function test_every_timezone_comes_with_its_time_now(): void
    {
        $options = collect($this->actingAs($this->admin)->getJson('/api/v1/school/timezone')->assertOk()
            ->assertJsonPath('data.timezone', 'UTC')->json('data.options'))->pluck('now', 'id');

        $this->assertSame('2026-11-10T02:30:00+06:30', $options['Asia/Yangon']);
        $this->assertSame('2026-11-09T20:00:00+00:00', $options['UTC']);
    }

    public function test_an_unknown_timezone_is_refused_and_saving_the_same_one_records_nothing(): void
    {
        foreach (['Asia/Nowhere', '+06:30', ''] as $timezone) {
            $this->change($timezone)->assertUnprocessable()->assertJsonValidationErrors('timezone');
        }
        $this->change('UTC')->assertOk();
        $this->assertSame(0, AuditLog::where('action', 'school_setting.updated')->count());
    }

    public function test_only_the_main_admin_changes_it(): void
    {
        $guardian = User::where('email', 'guardian.one@carebridge.test')->first();
        foreach ([$this->office7A, $this->mathTeacher, $guardian] as $user) {
            $this->change('Asia/Yangon', $user)->assertForbidden();
            $this->actingAs($user)->getJson('/api/v1/school/timezone')->assertForbidden();
        }
        $this->assertSame('UTC', SchoolSetting::current()->timezone);
    }

    public function test_access_until_a_day_ends_with_that_day_at_the_school(): void
    {
        $this->change('Asia/Yangon')->assertOk();
        $this->actingAs($this->admin)->postJson("/api/v1/sub-admins/{$this->office7A->public_id}/grants", [
            'capability' => 'reports.review', 'section_id' => $this->section7A->id,
            'expires_at' => '2026-11-12 23:59:59', 'reason' => 'Covering exam season.',
        ])->assertCreated()->assertJsonPath('data.expires_at', '2026-11-12T17:29:59+00:00');

        $grant = AccessGrant::where('capability', 'reports.review')->sole();
        $this->travelTo('2026-11-12 17:29:00'); // 23:59 in Yangon
        $this->assertTrue($grant->fresh()->isActive());
        $this->travelTo('2026-11-12 17:30:00'); // 00:00 on 13 November
        $this->assertFalse($grant->fresh()->isActive());
    }

    public function test_a_guardian_link_until_a_day_ends_with_that_day_at_the_school(): void
    {
        $this->change('Asia/Yangon')->assertOk();
        $student = Student::where('student_number', 'S-0002')->first();
        $guardian = User::where('email', 'guardian.one@carebridge.test')->first();
        $this->actingAs($this->admin)->postJson("/api/v1/students/{$student->public_id}/guardians", [
            'guardian_id' => $guardian->public_id, 'verification_method' => 'in_person', 'reason' => 'Looks after the child this month.',
            'expires_at' => '2026-11-30 23:59:59',
        ])->assertSuccessful();

        $link = GuardianLink::where('student_id', $student->id)->where('guardian_id', $guardian->guardian->id)->sole();
        $this->assertSame('2026-11-30T17:29:59+00:00', $link->expires_at->toIso8601String());
    }

    public function test_a_time_with_its_own_timezone_keeps_its_moment(): void
    {
        $this->change('Asia/Yangon')->assertOk();
        $clock = app(SchoolClock::class);
        $this->assertSame('2026-12-31T23:59:59Z', $clock->toUtc('2026-12-31T23:59:59Z'));
        $this->assertSame('2026-12-31T16:59:59Z', $clock->toUtc('2026-12-31T23:59:59+07:00'));
        $this->assertSame('not a date', $clock->toUtc('not a date'));
        $this->assertNull($clock->toUtc(null));
    }

    public function test_the_pdf_shows_the_schools_date_without_changing_the_published_version(): void
    {
        $report = MonthlyReport::create([
            'student_id' => Student::where('student_number', 'S-0001')->value('id'),
            'section_id' => $this->section7A->id,
            'exam_period_id' => ExamPeriod::value('id'),
        ]);
        $snapshot = [
            'revision' => 1, 'published_at' => '2026-11-09T20:00:00+00:00', 'published_by' => 'Demo Administrator',
            'student' => ['id' => 'x', 'student_number' => 'S-0001', 'name' => 'Demo Student One'],
            'section' => ['class' => 'Grade 7', 'name' => 'A', 'academic_year' => '2026-2027'],
            'exam_period' => ['name' => 'November 2026', 'starts_on' => '2026-11-01', 'ends_on' => '2026-11-30'],
            'subjects' => [], 'general_comment' => null,
            'attendance' => ['present' => 0, 'absent' => 0, 'late' => 0, 'leave' => 0],
        ];
        $publication = ReportPublication::create([
            'monthly_report_id' => $report->id, 'revision' => 1, 'published_by' => $this->admin->id,
            'published_at' => now(), 'snapshot' => $snapshot,
        ]);

        $this->assertStringContainsString('9 November 2026', app(ReportPdf::class)->html($publication, Locale::English));
        $this->change('Asia/Yangon')->assertOk();
        $this->assertStringContainsString('10 November 2026', app(ReportPdf::class)->html($publication, Locale::English));
        $this->assertSame('2026-11-09T20:00:00+00:00', $publication->fresh()->snapshot['published_at']);
    }
}
