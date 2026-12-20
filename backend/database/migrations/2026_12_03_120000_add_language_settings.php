<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Schema;

/**
 * English / Myanmar (planning report v1.1, section 7).
 *
 * - The Main Admin chooses the school's default display language.
 * - Each account may choose its own; null means "use the school default".
 *
 * Language only changes labels. It never changes permissions, stored
 * workflow values, published academic values, or the school timezone.
 */
return new class extends Migration
{
    public function up(): void
    {
        Schema::table('users', function (Blueprint $table) {
            $table->string('locale', 5)->nullable();
        });

        // One row: settings for the single pilot school.
        Schema::create('school_settings', function (Blueprint $table) {
            $table->id();
            $table->string('default_locale', 5)->default('en');
            $table->foreignId('updated_by')->nullable()->constrained('users')->nullOnDelete();
            $table->timestamps();
        });

        DB::table('school_settings')->insert([
            'default_locale' => 'en',
            'created_at' => now(),
            'updated_at' => now(),
        ]);
    }

    public function down(): void
    {
        Schema::dropIfExists('school_settings');
        Schema::table('users', function (Blueprint $table) {
            $table->dropColumn('locale');
        });
    }
};
