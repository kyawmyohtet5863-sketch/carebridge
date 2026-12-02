<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Schema;

/**
 * Planning report v1.1, section 4: four account roles, and Sub-admin
 * capabilities granted for a scope.
 *
 * - users.role: 'admin' becomes 'main_admin'; 'sub_admin' is added.
 * - access_grants: one capability for one Sub-admin, either school-wide
 *   (section_id null) or for one section. Grants are never deleted: revoking
 *   one records who did it and why, so the delegation history is kept.
 */
return new class extends Migration
{
    private const ROLES = ['main_admin', 'sub_admin', 'teacher', 'guardian'];

    public function up(): void
    {
        $pgsql = DB::getDriverName() === 'pgsql';

        if ($pgsql) {
            DB::statement('ALTER TABLE users DROP CONSTRAINT IF EXISTS users_role_check');
        }
        Schema::table('users', function (Blueprint $table) {
            $table->string('role', 20)->change();
        });
        DB::table('users')->where('role', 'admin')->update(['role' => 'main_admin']);
        if ($pgsql) {
            DB::statement("ALTER TABLE users ADD CONSTRAINT users_role_check CHECK (role IN ('".implode("','", self::ROLES)."'))");
        }

        Schema::create('access_grants', function (Blueprint $table) {
            $table->id();
            $table->foreignId('user_id')->constrained();                     // the Sub-admin
            $table->string('capability', 50);
            $table->foreignId('section_id')->nullable()->constrained();      // null = whole school
            $table->text('reason');
            $table->timestamp('expires_at')->nullable();
            $table->foreignId('granted_by')->constrained('users');
            $table->timestamp('revoked_at')->nullable();
            $table->foreignId('revoked_by')->nullable()->constrained('users');
            $table->text('revoke_reason')->nullable();
            $table->timestamps();

            $table->index(['user_id', 'capability']);
            $table->index('section_id');
        });
    }

    public function down(): void
    {
        Schema::dropIfExists('access_grants');

        $pgsql = DB::getDriverName() === 'pgsql';
        if ($pgsql) {
            DB::statement('ALTER TABLE users DROP CONSTRAINT IF EXISTS users_role_check');
        }
        // Sub-admins cannot exist in the old model; fail loudly rather than lose them silently.
        if (DB::table('users')->where('role', 'sub_admin')->exists()) {
            throw new RuntimeException('Remove sub_admin accounts before rolling back.');
        }
        DB::table('users')->where('role', 'main_admin')->update(['role' => 'admin']);
        if ($pgsql) {
            DB::statement("ALTER TABLE users ADD CONSTRAINT users_role_check CHECK (role IN ('admin','teacher','guardian'))");
        }
    }
};
