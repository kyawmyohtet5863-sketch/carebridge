<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Schema;

/**
 * An explicit "not assessed" state for a subject (planning report v1.1,
 * section 5): zero is a score, and a missing row means nothing has been
 * recorded yet. A not-assessed result has no mark.
 */
return new class extends Migration
{
    public function up(): void
    {
        Schema::table('assessment_results', function (Blueprint $table) {
            $table->decimal('mark', 5, 2)->nullable()->change();
            $table->boolean('not_assessed')->default(false)->after('mark');
        });

        if (DB::getDriverName() === 'pgsql') {
            DB::statement('ALTER TABLE assessment_results ADD CONSTRAINT assessment_results_mark_or_not_assessed
                CHECK ((not_assessed AND mark IS NULL) OR (NOT not_assessed AND mark IS NOT NULL))');
        }
    }

    public function down(): void
    {
        if (DB::getDriverName() === 'pgsql') {
            DB::statement('ALTER TABLE assessment_results DROP CONSTRAINT assessment_results_mark_or_not_assessed');
        }

        // Not-assessed results have no mark and cannot exist without the column.
        DB::table('assessment_results')->where('not_assessed', true)->delete();

        Schema::table('assessment_results', function (Blueprint $table) {
            $table->dropColumn('not_assessed');
            $table->decimal('mark', 5, 2)->nullable(false)->change();
        });
    }
};
