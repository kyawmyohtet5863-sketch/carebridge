<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Schema;

/**
 * School calendar (planning report v1.1, section 6): which days are not school
 * days, so a holiday is never mistaken for missing attendance.
 *
 * - The weekly days off, as ISO weekdays (1 = Monday ... 7 = Sunday).
 * - Closures: holidays and other days without school, with a name.
 */
return new class extends Migration
{
    public function up(): void
    {
        Schema::table('school_settings', function (Blueprint $table) {
            $table->json('weekly_days_off')->nullable();
        });
        DB::table('school_settings')->update(['weekly_days_off' => json_encode([6, 7])]);

        Schema::create('school_closures', function (Blueprint $table) {
            $table->id();
            $table->string('name', 100);
            $table->date('starts_on');
            $table->date('ends_on');
            $table->foreignId('created_by')->nullable()->constrained('users')->nullOnDelete();
            $table->timestamps();

            $table->index(['starts_on', 'ends_on']);
        });
    }

    public function down(): void
    {
        Schema::dropIfExists('school_closures');
        Schema::table('school_settings', function (Blueprint $table) {
            $table->dropColumn('weekly_days_off');
        });
    }
};
