<?php

namespace Tests\Feature\Api\V1;

use App\Models\User;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Testing\TestResponse;
use Tests\TestCase;

class AuthTest extends TestCase
{
    use RefreshDatabase;

    public function test_user_can_log_in_and_receives_a_token(): void
    {
        $user = User::factory()->teacher()->create(['email' => 'teacher@example.test']);

        $response = $this->postJson('/api/v1/auth/login', [
            'email' => 'teacher@example.test',
            'password' => 'password',
        ]);

        $response->assertOk()
            ->assertJsonStructure(['data' => ['token', 'user' => ['id', 'name', 'email', 'role']]])
            ->assertJsonPath('data.user.id', $user->public_id)
            ->assertJsonPath('data.user.role', 'teacher')
            ->assertJsonMissingPath('data.user.password');
    }

    public function test_wrong_password_is_rejected_with_a_generic_message(): void
    {
        User::factory()->create(['email' => 'parent@example.test']);

        $this->postJson('/api/v1/auth/login', [
            'email' => 'parent@example.test',
            'password' => 'wrong-password',
        ])->assertUnprocessable()
            ->assertJsonPath('errors.email.0', 'These credentials do not match our records.');
    }

    public function test_unknown_email_gets_the_same_message_as_a_wrong_password(): void
    {
        $this->postJson('/api/v1/auth/login', [
            'email' => 'nobody@example.test',
            'password' => 'password',
        ])->assertUnprocessable()
            ->assertJsonPath('errors.email.0', 'These credentials do not match our records.');
    }

    public function test_inactive_user_cannot_log_in(): void
    {
        User::factory()->inactive()->create(['email' => 'old@example.test']);

        $this->postJson('/api/v1/auth/login', [
            'email' => 'old@example.test',
            'password' => 'password',
        ])->assertUnprocessable();
    }

    public function test_five_wrong_passwords_from_one_address_block_the_account_there_for_15_minutes(): void
    {
        User::factory()->create(['email' => 'parent@example.test']);
        for ($try = 0; $try < 5; $try++) {
            $this->login('parent@example.test', 'wrong-password')
                ->assertJsonPath('error_codes.email', ['auth.failed']);
        }

        // Now even the right password is refused, so guessing cannot go on.
        $this->login('Parent@Example.test ', 'password')
            ->assertUnprocessable()
            ->assertJsonPath('error_codes.email', ['auth.locked']);
        // Another address is not blocked by these five.
        $this->login('parent@example.test', 'password', '10.0.0.9')->assertOk();

        $this->travel(15)->minutes();
        $this->login('parent@example.test', 'password')->assertOk();
    }

    public function test_twenty_wrong_passwords_from_many_addresses_block_the_account_everywhere(): void
    {
        User::factory()->create(['email' => 'parent@example.test']);
        for ($try = 0; $try < 20; $try++) {
            $this->login('parent@example.test', 'wrong-password', "10.0.1.{$try}")
                ->assertJsonPath('error_codes.email', ['auth.failed']);
        }

        $this->login('parent@example.test', 'password', '10.0.2.1')
            ->assertJsonPath('error_codes.email', ['auth.locked']);
        // Other accounts are not affected.
        User::factory()->create(['email' => 'other@example.test']);
        $this->login('other@example.test', 'password', '10.0.2.1')->assertOk();
    }

    public function test_an_unknown_email_is_blocked_the_same_way(): void
    {
        for ($try = 0; $try < 5; $try++) {
            $this->login('nobody@example.test', 'password')->assertJsonPath('error_codes.email', ['auth.failed']);
        }

        $this->login('nobody@example.test', 'password')->assertJsonPath('error_codes.email', ['auth.locked']);
    }

    public function test_the_right_password_forgives_earlier_wrong_ones_from_that_address(): void
    {
        User::factory()->create(['email' => 'parent@example.test']);
        for ($try = 0; $try < 4; $try++) {
            $this->login('parent@example.test', 'wrong-password');
        }
        $this->login('parent@example.test', 'password')->assertOk();

        for ($try = 0; $try < 4; $try++) {
            $this->login('parent@example.test', 'wrong-password')->assertJsonPath('error_codes.email', ['auth.failed']);
        }
    }

    public function test_a_new_password_from_the_school_lifts_the_block_from_elsewhere(): void
    {
        $parent = User::factory()->create(['email' => 'parent@example.test']);
        for ($try = 0; $try < 20; $try++) {
            $this->login('parent@example.test', 'wrong-password', "10.0.1.{$try}");
        }

        $admin = User::factory()->admin()->create();
        $password = $this->actingAs($admin)
            ->postJson("/api/v1/accounts/{$parent->public_id}/password-reset", ['reason' => 'Checked at the office.'])
            ->assertOk()->json('data.password');

        $this->app['auth']->forgetGuards();
        $this->login('parent@example.test', $password, '10.0.2.1')->assertOk();
    }

    private function login(string $email, string $password, string $ip = '10.0.0.1'): TestResponse
    {
        return $this->withServerVariables(['REMOTE_ADDR' => $ip])
            ->postJson('/api/v1/auth/login', ['email' => $email, 'password' => $password]);
    }

    public function test_login_requires_email_and_password(): void
    {
        $this->postJson('/api/v1/auth/login', [])
            ->assertUnprocessable()
            ->assertJsonValidationErrors(['email', 'password']);
    }

    public function test_me_requires_authentication(): void
    {
        $this->getJson('/api/v1/me')->assertUnauthorized();
    }

    public function test_me_returns_the_current_user(): void
    {
        $user = User::factory()->admin()->create();
        $token = $user->createToken('test')->plainTextToken;

        $this->withToken($token)->getJson('/api/v1/me')
            ->assertOk()
            ->assertJsonPath('data.id', $user->public_id)
            ->assertJsonPath('data.role', 'main_admin');
    }

    public function test_logout_revokes_the_current_token(): void
    {
        $user = User::factory()->create();
        $token = $user->createToken('test')->plainTextToken;

        $this->withToken($token)->postJson('/api/v1/auth/logout')->assertNoContent();

        $this->assertDatabaseCount('personal_access_tokens', 0);
    }
}
