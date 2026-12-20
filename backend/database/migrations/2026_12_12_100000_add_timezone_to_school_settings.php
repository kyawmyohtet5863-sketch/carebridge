<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Schema;

/**
 * The school's timezone becomes a setting (planning report v1.1, section 6).
 * It starts with the value the server used so far (SCHOOL_TIMEZONE), so an
 * existing school keeps its days.
 */
return new class extends Migration
{
    public function up(): void
    {
        Schema::table('school_settings', function (Blueprint $table) {
            $table->string('timezone', 64)->default('UTC');
        });

        $current = (string) config('school.timezone');
        if (in_array($current, timezone_identifiers_list(DateTimeZone::ALL_WITH_BC), true)) {
            DB::table('school_settings')->update(['timezone' => $current]);
        }
    }

    public function down(): void
    {
        Schema::table('school_settings', function (Blueprint $table) {
            $table->dropColumn('timezone');
        });
    }
};
