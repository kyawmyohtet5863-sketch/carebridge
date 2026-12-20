<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

/**
 * A guardian confirmed receiving one published version of a report (planning
 * report v1.1, section 3: "Acknowledgement means receipt, not agreement").
 * A corrected report is a new version, so it is confirmed again.
 */
return new class extends Migration
{
    public function up(): void
    {
        Schema::create('report_receipts', function (Blueprint $table) {
            $table->id();
            $table->foreignId('report_publication_id')->constrained();
            $table->foreignId('guardian_id')->constrained();
            $table->timestamp('received_at');

            $table->unique(['report_publication_id', 'guardian_id']);
            $table->index('guardian_id');
        });
    }

    public function down(): void
    {
        Schema::dropIfExists('report_receipts');
    }
};
