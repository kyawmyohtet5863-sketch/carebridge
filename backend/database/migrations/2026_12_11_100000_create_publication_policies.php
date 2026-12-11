<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Schema;

/**
 * The publishing rule (planning report v1.1, section 5): a reviewer does not
 * publish their own report, unless the school has explicitly allowed it.
 *
 * Every change is a new row, so a publication can always name the version of
 * the rule it was made under. The first row is the default.
 */
return new class extends Migration
{
    public function up(): void
    {
        Schema::create('publication_policies', function (Blueprint $table) {
            $table->id();
            $table->boolean('allows_own_reports');
            $table->string('reason', 500)->nullable(); // only the default has none
            $table->foreignId('created_by')->nullable()->constrained('users');
            $table->timestamps();
        });
        DB::table('publication_policies')->insert([
            'allows_own_reports' => false, 'created_at' => now(), 'updated_at' => now(),
        ]);

        Schema::table('report_publications', function (Blueprint $table) {
            // Null: published before the rule existed, so not known.
            $table->foreignId('publication_policy_id')->nullable()->constrained('publication_policies');
            $table->boolean('own_report')->nullable();
        });
    }

    public function down(): void
    {
        Schema::table('report_publications', function (Blueprint $table) {
            $table->dropConstrainedForeignId('publication_policy_id');
            $table->dropColumn('own_report');
        });
        Schema::dropIfExists('publication_policies');
    }
};
