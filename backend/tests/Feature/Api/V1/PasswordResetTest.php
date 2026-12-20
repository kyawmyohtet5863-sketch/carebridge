<?php

namespace Tests\Feature\Api\V1;

use App\Enums\UserRole;
use App\Models\AuditLog;
use App\Models\User;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Facades\Hash;
use Illuminate\Testing\TestResponse;
use PHPUnit\Framework\Attributes\DataProvider;
use Tests\TestCase;

/** A Main Admin helps someone who cannot sign in; that person then chooses their own password. */
class PasswordResetTest extends TestCase
{
    use RefreshDatabase;

    private const REASON = 'Called the number on file.';

    private User $admin;

    private User $parent;

    protected function setUp(): void
    {
        parent::setUp();
        $this->admin = User::factory()->create(['role' => UserRole::MainAdmin]);
        $this->parent = User::factory()->create(['role' => UserRole::Guardian, 'email' => 'parent@example.test']);
    }

    /** @param array<string, mixed> $data */
    private function reset(User $account, ?User $by = null, array $data = ['reason' => self::REASON]): TestResponse
    {
        $this->app['auth']->forgetGuards();

        return $this->actingAs($by ?? $this->admin)->postJson("/api/v1/accounts/{$account->public_id}/password-reset", $data);
    }

    private function login(string $password): TestResponse
    {
        $this->app['auth']->forgetGuards();

        return $this->postJson('/api/v1/auth/login', ['email' => 'parent@example.test', 'password' => $password]);
    }

    /** @param array<string, mixed> $data */
    private function send(string $token, string $method, string $path, array $data = []): TestResponse
    {
        $this->app['auth']->forgetGuards();

        return $this->withToken($token)->json($method, "/api/v1{$path}", $data);
    }

    public function test_the_temporary_password_works_and_everything_else_is_signed_out(): void
    {
        $this->parent->createToken('phone');

        $response = $this->reset($this->parent)->assertOk();
        $this->assertStringContainsString('no-store', $response->headers->get('Cache-Control'));
        $password = $response->json('data.password');
        $this->assertMatchesRegularExpression('/^[a-hjkmnp-z2-9]{4}(-[a-hjkmnp-z2-9]{4}){2}$/', $password);
        $this->assertSame(0, $this->parent->tokens()->count());

        $this->login('password')->assertUnprocessable();
        $this->login($password)->assertOk()->assertJsonPath('data.user.must_change_password', true);
        $this->assertNotSame($password, $this->reset($this->parent)->json('data.password'));
    }

    public function test_nothing_opens_until_the_person_chooses_their_own_password(): void
    {
        $password = $this->reset($this->parent)->json('data.password');
        $token = $this->login($password)->json('data.token');

        foreach ([['GET', '/my/children'], ['GET', '/me/sessions'], ['GET', '/portfolio/students'], ['GET', '/overview']] as [$method, $path]) {
            $this->send($token, $method, $path)->assertForbidden()->assertJsonPath('code', 'password_change_required');
        }
        $this->send($token, 'GET', '/me')->assertOk()->assertJsonPath('data.must_change_password', true);
        $this->send($token, 'PATCH', '/me', ['locale' => 'my'])->assertOk();

        $change = fn (string $new) => $this->send($token, 'PUT', '/me/password', [
            'current_password' => $password, 'password' => $new, 'password_confirmation' => $new,
        ]);
        $change($password)->assertUnprocessable()->assertJsonPath('error_codes.password', ['password_unchanged']);
        $this->send($token, 'GET', '/my/children')->assertForbidden();

        $change('my own password')->assertNoContent();
        $this->send($token, 'GET', '/me')->assertOk()->assertJsonPath('data.must_change_password', false);
        $this->send($token, 'GET', '/me/sessions')->assertOk();
        $this->login($password)->assertUnprocessable();
        $this->login('my own password')->assertOk();
    }

    #[DataProvider('newAccounts')]
    public function test_a_new_account_chooses_its_own_password_at_the_first_sign_in(string $path, string $home): void
    {
        $this->actingAs($this->admin)->postJson("/api/v1{$path}", [
            'name' => 'New Person', 'email' => 'new@example.test', 'password' => 'first-password',
        ])->assertCreated();

        $login = fn (string $password) => $this->send('', 'POST', '/auth/login', ['email' => 'new@example.test', 'password' => $password]);
        $token = $login('first-password')->assertOk()->assertJsonPath('data.user.must_change_password', true)->json('data.token');
        $this->send($token, 'GET', $home)->assertForbidden()->assertJsonPath('code', 'password_change_required');

        $this->send($token, 'PUT', '/me/password', [
            'current_password' => 'first-password', 'password' => 'my own password', 'password_confirmation' => 'my own password',
        ])->assertNoContent();
        $this->send($token, 'GET', $home)->assertOk();
        $login('first-password')->assertUnprocessable();
        $login('my own password')->assertOk()->assertJsonPath('data.user.must_change_password', false);
    }

    /** @return array<string, array{string, string}> */
    public static function newAccounts(): array
    {
        return [
            'teacher' => ['/teachers', '/my/today'],
            'guardian' => ['/guardians', '/my/children'],
            'sub-admin' => ['/sub-admins', '/overview'],
        ];
    }

    public function test_changing_other_details_does_not_ask_for_a_new_password(): void
    {
        $this->parent->guardian()->create();
        $this->actingAs($this->admin)->patchJson("/api/v1/guardians/{$this->parent->public_id}", ['name' => 'New Name'])->assertOk();
        $this->login('password')->assertOk()->assertJsonPath('data.user.must_change_password', false);
    }

    public function test_someone_with_a_temporary_password_can_sign_out(): void
    {
        $token = $this->login($this->reset($this->parent)->json('data.password'))->json('data.token');
        $this->send($token, 'POST', '/auth/logout')->assertNoContent();
        $this->send($token, 'GET', '/me')->assertUnauthorized();
    }

    public function test_the_history_says_who_and_why_but_never_the_password(): void
    {
        $password = $this->reset($this->parent)->json('data.password');

        $log = AuditLog::where('action', 'user.password_reset')->sole();
        $this->assertSame($this->admin->id, $log->user_id);
        $this->assertSame($this->parent->id, $log->auditable_id);
        $this->assertSame(['reason' => self::REASON], $log->new_values);
        $this->assertStringNotContainsString($password, AuditLog::all()->toJson());

        $this->app['auth']->forgetGuards();
        $this->actingAs($this->admin)->getJson('/api/v1/audit-log?category=accounts')->assertOk()
            ->assertJsonPath('data.0.action', 'user.password_reset')
            ->assertJsonPath('data.0.record', $this->parent->name);
    }

    public function test_a_reason_is_needed_and_the_account_must_be_active(): void
    {
        $this->reset($this->parent, null, ['reason' => ' '])->assertUnprocessable()->assertJsonPath('error_codes.reason', ['required']);

        $this->parent->forceFill(['is_active' => false])->save();
        $this->reset($this->parent)->assertConflict();
        $this->assertTrue(Hash::check('password', $this->parent->fresh()->password));
        $this->assertFalse($this->parent->fresh()->must_change_password);
    }

    #[DataProvider('others')]
    public function test_only_a_main_admin_may_do_it(UserRole $role): void
    {
        $this->reset($this->parent, User::factory()->create(['role' => $role]))->assertForbidden();
        $this->assertTrue(Hash::check('password', $this->parent->fresh()->password));
    }

    /** @return array<string, array{UserRole}> */
    public static function others(): array
    {
        return [
            'sub-admin' => [UserRole::SubAdmin],
            'teacher' => [UserRole::Teacher],
            'guardian' => [UserRole::Guardian],
        ];
    }

    public function test_it_covers_teachers_and_sub_admins_but_not_main_admins(): void
    {
        $this->reset(User::factory()->create(['role' => UserRole::Teacher]))->assertOk();
        $this->reset(User::factory()->create(['role' => UserRole::SubAdmin]))->assertOk();
        $this->reset(User::factory()->create(['role' => UserRole::MainAdmin]))->assertNotFound();
        $this->reset($this->admin)->assertNotFound();
        $this->actingAs($this->admin)->postJson('/api/v1/accounts/not-a-uuid/password-reset', ['reason' => 'x'])->assertNotFound();
    }
}
