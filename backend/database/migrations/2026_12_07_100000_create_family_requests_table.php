<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

/**
 * Requests from families (planning report v1.1, section 5, "Guardian linking
 * and requests"): a correction or a conversation, with an owner at the
 * school, a status and a written response.
 */
return new class extends Migration
{
    public function up(): void
    {
        Schema::create('family_requests', function (Blueprint $table) {
            $table->id();
            $table->uuid('public_id')->unique();
            $table->foreignId('student_id')->constrained();
            $table->foreignId('guardian_id')->constrained();

            $table->string('type', 20);   // correction, conversation
            $table->string('topic', 20);  // profile, attendance, report, support, other
            $table->date('related_on')->nullable(); // e.g. the attendance day in question
            $table->text('details');

            $table->string('status', 20)->default('submitted'); // submitted, in_progress, resolved, withdrawn
            $table->foreignId('owner_id')->nullable()->constrained('users');
            $table->timestamp('taken_at')->nullable();
            $table->string('outcome', 20)->nullable(); // corrected, arranged, declined
            $table->text('response')->nullable();      // shown to the family
            $table->timestamp('resolved_at')->nullable();
            $table->timestamp('withdrawn_at')->nullable();
            $table->timestamps();

            $table->index('status');
            $table->index('student_id');
            $table->index('guardian_id');
        });
    }

    public function down(): void
    {
        Schema::dropIfExists('family_requests');
    }
};
