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

/** More than one Main Admin, and never none (planning report v1.1, section 4). */
class MainAdminTest extends TestCase
{
    use RefreshDatabase;

    private const SURE = ['reason' => 'Agreed with the head.', 'current_password' => 'password'];

    private User $first;

    private User $second;

    protected function setUp(): void
    {
        parent::setUp();
        $this->first = User::factory()->admin()->create(['name' => 'A First', 'email' => 'first@example.test']);
        $this->second = User::factory()->admin()->create(['name' => 'B Second', 'email' => 'second@example.test']);
    }

    /** @param array<string, mixed> $data */
    private function request(User $by, string $method, string $path = '', array $data = []): TestResponse
    {
        $this->app['auth']->forgetGuards();

        return $this->actingAs($by->fresh())->json($method, "/api/v1/main-admins{$path}", $data);
    }

    private function login(string $email, string $password): TestResponse
    {
        $this->app['auth']->forgetGuards();

        return $this->postJson('/api/v1/auth/login', ['email' => $email, 'password' => $password]);
    }

    /** @param array<string, mixed> $changes */
    private function add(array $changes = []): TestResponse
    {
        return $this->request($this->first, 'POST', '', [
            'name' => 'C Third', 'email' => ' Third@Example.TEST ', 'password' => 'first-password', ...self::SURE, ...$changes,
        ]);
    }

    public function test_a_main_admin_adds_another_who_chooses_their_own_password(): void
    {
        $this->add()->assertCreated()->assertJsonPath('data.email', 'third@example.test')->assertJsonMissingPath('data.password');

        $this->request($this->first, 'GET')->assertOk()->assertJsonPath('data.*.name', ['A First', 'B Second', 'C Third']);
        $this->login('third@example.test', 'first-password')->assertOk()
            ->assertJsonPath('data.user.role', 'main_admin')->assertJsonPath('data.user.must_change_password', true);

        $log = AuditLog::where('action', 'user.main_admin_added')->sole();
        $this->assertSame($this->first->id, $log->user_id);
        $this->assertEqualsCanonicalizing(
            ['name' => 'C Third', 'email' => 'third@example.test', 'reason' => 'Agreed with the head.'], $log->new_values,
        );
    }

    public function test_it_needs_a_reason_and_the_callers_own_password(): void
    {
        $this->add(['current_password' => 'wrong'])->assertUnprocessable()->assertJsonPath('error_codes.current_password', ['current_password']);
        $this->add(['reason' => ''])->assertUnprocessable()->assertJsonPath('error_codes.reason', ['required']);
        $this->add(['email' => 'second@example.test'])->assertUnprocessable()->assertJsonPath('error_codes.email', ['unique']);
        $this->assertSame(2, User::where('role', UserRole::MainAdmin)->count());
    }

    public function test_own_password_cannot_be_guessed_quickly(): void
    {
        foreach (range(1, 5) as $ignored) {
            $this->add(['current_password' => 'wrong'])->assertUnprocessable();
        }
        $this->add()->assertTooManyRequests();
    }

    public function test_deactivating_another_signs_them_out_and_can_be_undone(): void
    {
        $this->second->createToken('laptop');
        $path = "/{$this->second->public_id}";

        $this->request($this->first, 'PATCH', $path, ['is_active' => false, ...self::SURE, 'current_password' => 'wrong'])->assertUnprocessable();
        $this->request($this->first, 'PATCH', $path, ['is_active' => false, ...self::SURE])->assertOk()->assertJsonPath('data.is_active', false);
        $this->assertSame(0, $this->second->tokens()->count());
        $this->login('second@example.test', 'password')->assertUnprocessable();
        // Nothing changes the second time, and nothing is recorded twice.
        $this->request($this->first, 'PATCH', $path, ['is_active' => false, ...self::SURE])->assertOk();

        $this->request($this->first, 'PATCH', $path, ['is_active' => true, ...self::SURE])->assertOk()->assertJsonPath('data.is_active', true);
        $this->login('second@example.test', 'password')->assertOk();
        $this->assertSame(
            ['user.main_admin_deactivated', 'user.main_admin_reactivated'],
            AuditLog::orderBy('id')->pluck('action')->all(),
        );
    }

    public function test_nobody_changes_their_own_account_so_one_always_remains(): void
    {
        $path = "/{$this->first->public_id}";
        $this->request($this->first, 'PATCH', $path, ['is_active' => false, ...self::SURE])->assertConflict();
        $this->request($this->first, 'POST', "{$path}/password-reset", self::SURE)->assertConflict();
        $this->assertTrue($this->first->fresh()->is_active);
    }

    public function test_two_deactivating_each_other_at_once_leaves_one(): void
    {
        $asSecond = $this->second->fresh(); // Signed in, and the request has passed its first checks.
        $this->request($this->first, 'PATCH', "/{$this->second->public_id}", ['is_active' => false, ...self::SURE])->assertOk();

        $this->app['auth']->forgetGuards();
        $this->actingAs($asSecond)->patchJson("/api/v1/main-admins/{$this->first->public_id}", ['is_active' => false, ...self::SURE])->assertForbidden();
        $this->assertTrue($this->first->fresh()->is_active);
    }

    public function test_one_main_admin_helps_another_who_is_locked_out(): void
    {
        $path = "/{$this->second->public_id}/password-reset";
        $this->request($this->first, 'POST', $path, ['reason' => 'Met at the office.'])->assertUnprocessable();

        $response = $this->request($this->first, 'POST', $path, self::SURE)->assertOk();
        $this->assertStringContainsString('no-store', $response->headers->get('Cache-Control'));
        $this->login('second@example.test', $response->json('data.password'))->assertOk()->assertJsonPath('data.user.must_change_password', true);

        $this->second->fresh()->forceFill(['is_active' => false, 'password' => 'password'])->save();
        $this->request($this->first, 'POST', $path, self::SURE)->assertConflict();
        $this->assertTrue(Hash::check('password', $this->second->fresh()->password));
    }

    #[DataProvider('others')]
    public function test_only_main_admins_may_see_or_change_this(UserRole $role): void
    {
        $user = User::factory()->create(['role' => $role]);
        $path = "/{$this->second->public_id}";
        $this->request($user, 'GET')->assertForbidden();
        $this->request($user, 'POST', '', ['name' => 'X', 'email' => 'x@example.test', 'password' => 'first-password', ...self::SURE])->assertForbidden();
        $this->request($user, 'PATCH', $path, ['is_active' => false, ...self::SURE])->assertForbidden();
        $this->request($user, 'POST', "{$path}/password-reset", self::SURE)->assertForbidden();
        // And an account that is not a Main Admin is not found here.
        $this->request($this->first, 'PATCH', "/{$user->public_id}", ['is_active' => false, ...self::SURE])->assertNotFound();
    }

    /** @return array<string, array{UserRole}> */
    public static function others(): array
    {
        return ['sub-admin' => [UserRole::SubAdmin], 'teacher' => [UserRole::Teacher], 'guardian' => [UserRole::Guardian]];
    }
}
