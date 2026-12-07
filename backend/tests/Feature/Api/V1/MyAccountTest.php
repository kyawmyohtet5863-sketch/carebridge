<?php

namespace Tests\Feature\Api\V1;

use App\Models\AuditLog;
use App\Models\User;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Facades\Hash;
use Illuminate\Testing\TestResponse;
use Tests\TestCase;

/** Each account's own password and signed-in devices (planning report v1.1, section 6). */
class MyAccountTest extends TestCase
{
    use RefreshDatabase;

    private User $user;

    private string $phone;

    private string $laptop;

    protected function setUp(): void
    {
        parent::setUp();
        $this->user = User::factory()->create(['email' => 'parent@example.test']);
        $this->phone = $this->user->createToken('Chrome, Android')->plainTextToken;
        $this->laptop = $this->user->createToken('Edge, Windows')->plainTextToken;
    }

    /** A request as a real device would send it. @param array<string, mixed> $data */
    private function send(string $token, string $method, string $path, array $data = []): TestResponse
    {
        $this->app['auth']->forgetGuards(); // Otherwise the test keeps the user of the previous request.

        return $this->withToken($token)->json($method, "/api/v1{$path}", $data);
    }

    /** @param array<string, string> $changes */
    private function changePassword(array $changes = []): TestResponse
    {
        return $this->send($this->phone, 'PUT', '/me/password', [
            'current_password' => 'password',
            'password' => 'a new long password',
            'password_confirmation' => $changes['password'] ?? 'a new long password',
            ...$changes,
        ]);
    }

    public function test_changing_the_password_signs_out_every_other_device(): void
    {
        $stranger = User::factory()->create()->createToken('other account')->plainTextToken;

        $this->changePassword()->assertNoContent();

        $this->send($this->phone, 'GET', '/me')->assertOk();
        $this->send($this->laptop, 'GET', '/me')->assertUnauthorized();
        $this->send($stranger, 'GET', '/me')->assertOk();

        $login = fn (string $password) => $this->postJson('/api/v1/auth/login', ['email' => 'parent@example.test', 'password' => $password]);
        $login('password')->assertUnprocessable();
        $login('a new long password')->assertOk();

        $log = AuditLog::where('action', 'user.password_changed')->sole();
        $this->assertSame($this->user->id, $log->user_id);
        $this->assertNull($log->old_values);
        $this->assertNull($log->new_values);
    }

    public function test_a_password_is_only_changed_by_someone_who_knows_it(): void
    {
        $refused = [
            [['current_password' => 'wrong'], 'current_password', 'current_password'],
            [['password' => 'short'], 'password', 'min'],
            [['password_confirmation' => 'something else'], 'password', 'confirmed'],
            [['password' => 'password'], 'password', 'password_unchanged'],
        ];
        foreach ($refused as [$changes, $field, $code]) {
            $this->changePassword($changes)->assertUnprocessable()->assertJsonPath("error_codes.{$field}", [$code]);
        }
        $this->assertTrue(Hash::check('password', $this->user->fresh()->password));
        $this->send($this->laptop, 'GET', '/me')->assertOk();

        // The fifth attempt is still answered, the sixth is not: no guessing from an open session.
        $this->changePassword(['current_password' => 'wrong again'])->assertUnprocessable();
        $this->changePassword()->assertTooManyRequests();
    }

    public function test_letters_bcrypt_would_ignore_are_refused(): void
    {
        $this->changePassword(['password' => str_repeat('က', 25)])->assertUnprocessable()->assertJsonPath('error_codes.password', ['max']);
        $this->changePassword(['password' => str_repeat('က', 24)])->assertNoContent();
    }

    public function test_an_account_sees_and_signs_out_only_its_own_devices(): void
    {
        $other = User::factory()->create();
        $other->createToken('not yours');

        $sessions = $this->send($this->phone, 'GET', '/me/sessions')->assertOk()->assertJsonCount(2, 'data')->json('data');
        $this->assertSame(['Chrome, Android', 'Edge, Windows'], array_column($sessions, 'device'));
        $this->assertSame([true, false], array_column($sessions, 'is_current'));
        $this->assertSame(['id', 'device', 'is_current', 'signed_in_at', 'last_used_at'], array_keys($sessions[0]));

        $this->send($this->phone, 'DELETE', '/me/sessions/'.$other->tokens()->value('id'))->assertNotFound();
        $this->send($this->phone, 'DELETE', '/me/sessions/not-a-number')->assertNotFound();
        $this->send($this->phone, 'DELETE', '/me/sessions/99999999999999999999')->assertNotFound();
        $this->send($this->phone, 'DELETE', "/me/sessions/{$sessions[0]['id']}")->assertConflict();

        $this->send($this->phone, 'DELETE', "/me/sessions/{$sessions[1]['id']}")->assertNoContent();
        $this->send($this->laptop, 'GET', '/me')->assertUnauthorized();
        $this->send($this->phone, 'GET', '/me')->assertOk();
        $this->assertSame(1, $other->tokens()->count());
        $this->assertTrue(AuditLog::where('action', 'user.sessions_revoked')->exists());
    }

    public function test_all_other_devices_can_be_signed_out_at_once(): void
    {
        $this->user->createToken('a third device');
        $other = User::factory()->create();
        $other->createToken('not yours');

        $this->send($this->phone, 'DELETE', '/me/sessions')->assertNoContent();

        $this->send($this->phone, 'GET', '/me/sessions')->assertJsonCount(1, 'data');
        $this->assertSame(1, $other->tokens()->count());
        $this->assertSame(['count' => 2], AuditLog::where('action', 'user.sessions_revoked')->sole()->new_values);
    }

    public function test_guests_have_no_account_page(): void
    {
        $this->getJson('/api/v1/me/sessions')->assertUnauthorized();
        $this->deleteJson('/api/v1/me/sessions')->assertUnauthorized();
        $this->putJson('/api/v1/me/password')->assertUnauthorized();
    }
}
