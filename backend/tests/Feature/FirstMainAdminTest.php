<?php

namespace Tests\Feature;

use App\Enums\UserRole;
use App\Models\AuditLog;
use App\Models\User;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Facades\Artisan;
use Tests\TestCase;

/** A new server has tables but no people: one command starts the school. */
class FirstMainAdminTest extends TestCase
{
    use RefreshDatabase;

    private const COMMAND = 'carebridge:first-main-admin';

    public function test_a_new_school_starts_with_one_command(): void
    {
        $this->assertSame(0, User::count());

        $this->assertSame(0, Artisan::call(self::COMMAND, ['--name' => ' Demo Head ', '--email' => ' Head@Example.TEST ']));
        $output = Artisan::output();
        $this->assertMatchesRegularExpression('/Temporary password: ([a-z2-9]{4}-){2}[a-z2-9]{4}\R/', $output);
        preg_match('/Temporary password: (\S+)/', $output, $found);

        $token = $this->postJson('/api/v1/auth/login', ['email' => 'head@example.test', 'password' => $found[1]])->assertOk()
            ->assertJsonPath('data.user.name', 'Demo Head')
            ->assertJsonPath('data.user.role', 'main_admin')
            ->assertJsonPath('data.user.must_change_password', true)->json('data.token');
        $this->withToken($token);
        $this->putJson('/api/v1/me/password', [
            'current_password' => $found[1], 'password' => 'my own password', 'password_confirmation' => 'my own password',
        ])->assertNoContent();
        $this->app['auth']->forgetGuards();

        // The empty school opens, and its first steps work.
        foreach (['/overview', '/school/timezone', '/branding', '/calendar', '/main-admins', '/teachers', '/students', '/audit-log', '/publication-policy', '/portfolio-policy'] as $path) {
            $this->getJson("/api/v1{$path}")->assertOk();
        }
        $this->putJson('/api/v1/school/timezone', ['timezone' => 'Asia/Yangon'])->assertOk();
        $this->postJson('/api/v1/academic-years', [
            'name' => '2026-2027', 'starts_on' => '2026-06-01', 'ends_on' => '2027-03-31', 'is_current' => true,
        ])->assertCreated();
    }

    public function test_it_is_recorded_without_the_password(): void
    {
        Artisan::call(self::COMMAND, ['--name' => 'Demo Head', '--email' => 'head@example.test']);
        preg_match('/Temporary password: (\S+)/', Artisan::output(), $found);

        $log = AuditLog::sole();
        $this->assertSame('user.main_admin_added', $log->action);
        $this->assertNull($log->user_id);
        $this->assertStringNotContainsString($found[1], $log->toJson());
    }

    public function test_it_asks_for_what_was_left_out(): void
    {
        $this->artisan(self::COMMAND)
            ->expectsQuestion('Full name', 'Demo Head')
            ->expectsQuestion('Email', 'head@example.test')
            ->expectsOutputToContain('Demo Head is now the Main Admin.')
            ->assertSuccessful();
        $this->assertSame(UserRole::MainAdmin, User::sole()->role);
    }

    public function test_it_refuses_once_there_is_a_main_admin(): void
    {
        User::factory()->admin()->create(['is_active' => false]);
        $this->artisan(self::COMMAND, ['--name' => 'Someone', '--email' => 'someone@example.test'])
            ->expectsOutputToContain('already has a Main Admin')->assertFailed();
        $this->assertSame(1, User::count());
    }

    public function test_wrong_details_create_nothing(): void
    {
        $this->artisan(self::COMMAND, ['--name' => '', '--email' => 'not-an-email'])->assertFailed();
        User::factory()->teacher()->create(['email' => 'taken@example.test']);
        $this->artisan(self::COMMAND, ['--name' => 'Demo Head', '--email' => 'taken@example.test'])->assertFailed();
        $this->assertFalse(User::where('role', UserRole::MainAdmin)->exists());
    }
}
