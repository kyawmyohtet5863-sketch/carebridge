<?php

namespace Tests\Feature\Api\V1;

use App\Enums\Capability;
use App\Models\AccessGrant;
use App\Models\AuditLog;
use App\Models\SchoolSetting;
use App\Models\User;
use Database\Seeders\DemoSeeder;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Tests\TestCase;

/**
 * English / Myanmar (planning report v1.1, section 7): the school default,
 * each account's own choice, and stable error codes clients can translate.
 */
class LocalisationTest extends TestCase
{
    use RefreshDatabase;

    private User $mainAdmin;

    private User $office7A;

    protected function setUp(): void
    {
        parent::setUp();
        $this->seed(DemoSeeder::class);

        $this->mainAdmin = User::where('email', 'admin@carebridge.test')->first();
        $this->office7A = User::where('email', 'office.7a@carebridge.test')->first();
    }

    // --- School default ------------------------------------------------------

    public function test_anyone_can_read_the_school_language_before_signing_in(): void
    {
        $this->getJson('/api/v1/school')
            ->assertOk()
            ->assertJsonPath('data.default_locale', 'en')
            ->assertJsonPath('data.locales', [['code' => 'en', 'name' => 'English'], ['code' => 'my', 'name' => 'မြန်မာ']]);
    }

    public function test_the_main_admin_changes_the_school_default_and_it_is_audited(): void
    {
        $this->actingAs($this->mainAdmin)->patchJson('/api/v1/school', ['default_locale' => 'my'])
            ->assertOk()->assertJsonPath('data.default_locale', 'my');

        $this->getJson('/api/v1/school')->assertJsonPath('data.default_locale', 'my');
        $this->assertSame($this->mainAdmin->id, SchoolSetting::current()->updated_by);
        $this->assertTrue(AuditLog::where('action', 'school_setting.updated')->exists());

        $this->actingAs($this->mainAdmin)->patchJson('/api/v1/school', ['default_locale' => 'fr'])
            ->assertUnprocessable()
            ->assertJsonPath('code', 'validation_failed')
            ->assertJsonPath('error_codes.default_locale', ['in']);
    }

    public function test_only_an_explicit_language_grant_lets_a_sub_admin_change_it(): void
    {
        $teacher = User::where('email', 'math.teacher@carebridge.test')->first();
        $this->actingAs($teacher)->patchJson('/api/v1/school', ['default_locale' => 'my'])->assertForbidden();
        $this->actingAs($this->office7A)->patchJson('/api/v1/school', ['default_locale' => 'my'])->assertForbidden();

        // School-wide only: a section grant is refused.
        $this->actingAs($this->mainAdmin)->postJson("/api/v1/sub-admins/{$this->office7A->public_id}/grants", [
            'capability' => 'settings.language',
            'section_id' => AccessGrant::where('user_id', $this->office7A->id)->value('section_id'),
            'reason' => 'Test',
        ])->assertUnprocessable();

        AccessGrant::create([
            'user_id' => $this->office7A->id, 'capability' => Capability::SettingsLanguage, 'section_id' => null,
            'reason' => 'Looks after school communications.', 'granted_by' => $this->mainAdmin->id,
        ]);
        $this->actingAs($this->office7A)->patchJson('/api/v1/school', ['default_locale' => 'my'])->assertOk();
    }

    // --- Each account's own choice --------------------------------------------

    public function test_every_account_chooses_its_own_language_without_changing_its_access(): void
    {
        $guardian = User::where('email', 'guardian.one@carebridge.test')->first();

        $this->actingAs($guardian)->getJson('/api/v1/me')
            ->assertJsonPath('data.locale', null)
            ->assertJsonPath('data.school_locale', 'en');
        $this->actingAs($guardian)->patchJson('/api/v1/me', ['locale' => 'my'])
            ->assertOk()
            ->assertJsonPath('data.locale', 'my')
            ->assertJsonPath('data.role', 'guardian');
        $this->assertSame('my', $guardian->fresh()->locale);

        // Back to the school default.
        $this->actingAs($guardian)->patchJson('/api/v1/me', ['locale' => null])->assertJsonPath('data.locale', null);

        // Nothing else can be changed this way.
        $this->actingAs($guardian)->patchJson('/api/v1/me', ['locale' => 'my', 'role' => 'main_admin', 'name' => 'X'])->assertOk();
        $this->assertSame('guardian', $guardian->fresh()->role->value);
        $this->assertNotSame('X', $guardian->fresh()->name);

        $this->actingAs($guardian)->patchJson('/api/v1/me', ['locale' => 'de'])
            ->assertUnprocessable()->assertJsonPath('error_codes.locale', ['in']);
    }

    public function test_light_or_dark_is_a_personal_choice_next_to_the_language(): void
    {
        $guardian = User::where('email', 'guardian.one@carebridge.test')->first();
        $school = $this->getJson('/api/v1/school')->json('data');

        $this->actingAs($guardian)->getJson('/api/v1/me')->assertJsonPath('data.theme', null);
        $this->actingAs($guardian)->patchJson('/api/v1/me', ['locale' => 'my'])->assertOk();
        $this->actingAs($guardian)->patchJson('/api/v1/me', ['theme' => 'dark'])->assertOk()
            ->assertJsonPath('data.theme', 'dark')
            ->assertJsonPath('data.locale', 'my');
        $this->actingAs($guardian)->patchJson('/api/v1/me', ['locale' => null])->assertJsonPath('data.theme', 'dark');

        // Nobody else's screen changes, nor the school's branding.
        $this->assertSame(1, User::whereNotNull('theme')->count());
        $this->assertSame($school, $this->getJson('/api/v1/school')->json('data'));

        $this->actingAs($guardian)->patchJson('/api/v1/me', ['theme' => 'sepia'])
            ->assertUnprocessable()->assertJsonPath('error_codes.theme', ['in']);
        $this->actingAs($guardian)->patchJson('/api/v1/me', ['theme' => null])->assertJsonPath('data.theme', null);
    }

    public function test_language_does_not_change_what_an_administrator_may_do(): void
    {
        $before = $this->actingAs($this->office7A)->getJson('/api/v1/me')->json('data.access');
        $this->actingAs($this->office7A)->patchJson('/api/v1/me', ['locale' => 'my']);

        $this->assertSame($before, $this->actingAs($this->office7A)->getJson('/api/v1/me')->json('data.access'));
    }

    // --- Error codes -----------------------------------------------------------

    public function test_errors_carry_stable_codes_for_clients_to_translate(): void
    {
        $this->getJson('/api/v1/me')->assertUnauthorized()->assertJsonPath('code', 'unauthenticated');

        $teacher = User::where('email', 'math.teacher@carebridge.test')->first();
        $this->actingAs($teacher)->getJson('/api/v1/students')->assertForbidden()->assertJsonPath('code', 'forbidden');
        $this->actingAs($this->mainAdmin)->getJson('/api/v1/students/00000000-0000-0000-0000-000000000000')
            ->assertNotFound()->assertJsonPath('code', 'not_found');

        $this->actingAs($this->mainAdmin)->postJson('/api/v1/subjects', [])
            ->assertUnprocessable()
            ->assertJsonPath('code', 'validation_failed')
            ->assertJsonPath('error_codes.code', ['required'])
            ->assertJsonPath('error_codes.name', ['required']);
    }

    public function test_a_failed_sign_in_has_its_own_code_and_reveals_nothing(): void
    {
        foreach (['admin@carebridge.test', 'nobody@example.test'] as $email) {
            $this->postJson('/api/v1/auth/login', ['email' => $email, 'password' => 'wrong-password'])
                ->assertUnprocessable()
                ->assertJsonPath('error_codes.email', ['auth.failed'])
                ->assertJsonPath('errors.email', ['These credentials do not match our records.']);
        }
    }
}
