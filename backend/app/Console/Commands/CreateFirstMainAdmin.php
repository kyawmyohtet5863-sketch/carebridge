<?php

namespace App\Console\Commands;

use App\Enums\UserRole;
use App\Models\User;
use App\Services\AccountService;
use App\Services\AuditLogger;
use Illuminate\Console\Command;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Validator;

/**
 * Starts a new school: php artisan carebridge:first-main-admin
 *
 * Only while there is no Main Admin at all; after that, Main Admins add each
 * other in the app, with a reason. The password is made here and shown once,
 * never typed on the command line, where it would stay in the shell's history.
 */
class CreateFirstMainAdmin extends Command
{
    protected $signature = 'carebridge:first-main-admin
        {--name= : Full name; asked for when left out}
        {--email= : Email to sign in with; asked for when left out}';

    protected $description = "Create a new school's first Main Admin, with a temporary password";

    public function handle(AccountService $accounts, AuditLogger $audit): int
    {
        if ($this->mainAdminExists()) {
            return $this->refuse();
        }

        $data = [
            'name' => trim((string) ($this->option('name') ?? $this->ask('Full name'))),
            'email' => strtolower(trim((string) ($this->option('email') ?? $this->ask('Email')))),
        ];
        $validator = Validator::make($data, [
            'name' => ['required', 'string', 'max:150'],
            'email' => ['required', 'string', 'email', 'max:255', 'unique:users,email'],
        ]);
        if ($validator->fails()) {
            foreach ($validator->errors()->all() as $message) {
                $this->error($message);
            }

            return self::FAILURE;
        }

        $password = $accounts->temporaryPassword();
        $created = DB::transaction(function () use ($accounts, $audit, $data, $password) {
            if ($this->mainAdminExists()) {
                return false;
            }
            $user = $accounts->create(UserRole::MainAdmin, [...$data, 'password' => $password]);
            $audit->record('user.main_admin_added', $user, null, [...$data, 'reason' => 'First Main Admin, created on the server.']);

            return true;
        });
        if (! $created) {
            return $this->refuse();
        }

        $this->info("{$data['name']} is now the Main Admin.");
        $this->line("  Email:              {$data['email']}");
        $this->line("  Temporary password: {$password}");
        $this->newLine();
        $this->line('The password is shown only this once. At the first sign-in they choose their own.');
        $this->line('Then: set the time zone under "Time zone", and add a second Main Admin under "Main Admins".');

        return self::SUCCESS;
    }

    private function mainAdminExists(): bool
    {
        return User::query()->where('role', UserRole::MainAdmin)->exists();
    }

    private function refuse(): int
    {
        $this->error('This school already has a Main Admin. They can add others in the app, under "Main Admins".');

        return self::FAILURE;
    }
}
