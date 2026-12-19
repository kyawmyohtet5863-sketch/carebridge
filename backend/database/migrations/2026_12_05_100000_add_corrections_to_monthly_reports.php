<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

/**
 * Correcting a published report (planning report v1.1, section 5): the
 * published version stays as it is; a correction is published as a new
 * version that links to the one it replaces and records why.
 */
return new class extends Migration
{
    public function up(): void
    {
        Schema::table('monthly_reports', function (Blueprint $table) {
            // Why the published report was reopened; moves to the new publication when it is published.
            $table->text('correction_reason')->nullable()->after('return_reason');
        });

        Schema::table('report_publications', function (Blueprint $table) {
            $table->foreignId('supersedes_id')->nullable()->after('revision')->constrained('report_publications');
            $table->text('correction_reason')->nullable()->after('supersedes_id');
        });
    }

    public function down(): void
    {
        Schema::table('report_publications', function (Blueprint $table) {
            $table->dropConstrainedForeignId('supersedes_id');
            $table->dropColumn('correction_reason');
        });

        Schema::table('monthly_reports', function (Blueprint $table) {
            $table->dropColumn('correction_reason');
        });
    }
};
