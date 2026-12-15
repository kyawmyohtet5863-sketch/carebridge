<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Schema;

/**
 * Verified guardian links (planning report v1.1, section 5): link request ->
 * school verification -> active relationship -> expiry or revocation.
 *
 * - guardian_link_requests: what a guardian claims. Knowing a child's name or
 *   student number is not proof, so a request never grants access by itself.
 * - guardian_students gains who verified the link, how, and when it ends.
 *   Revoked links are kept as history, so only one *active* link per
 *   guardian and student is unique.
 */
return new class extends Migration
{
    public function up(): void
    {
        Schema::create('guardian_link_requests', function (Blueprint $table) {
            $table->id();
            $table->uuid('public_id')->unique();
            $table->foreignId('guardian_id')->constrained()->cascadeOnDelete();

            // What the guardian typed. Kept as entered, even if it does not match.
            $table->string('claimed_student_number', 50);
            $table->string('claimed_student_name', 150);
            $table->date('claimed_date_of_birth')->nullable();
            $table->string('relationship', 50);
            $table->text('guardian_note')->nullable();

            // The student whose number matched, if any. Only verifiers see it.
            $table->foreignId('student_id')->nullable()->constrained()->nullOnDelete();

            $table->string('status', 20)->default('pending')->index();
            $table->foreignId('decided_by')->nullable()->constrained('users')->nullOnDelete();
            $table->timestamp('decided_at')->nullable();
            $table->string('verification_method', 30)->nullable();
            // Seen only by verifiers, never by the family.
            $table->text('evidence_note')->nullable();
            $table->text('decision_reason')->nullable();
            $table->timestamps();

            $table->index(['guardian_id', 'status']);
        });

        Schema::table('guardian_students', function (Blueprint $table) {
            $table->string('verification_method', 30)->nullable();
            $table->text('verification_reason')->nullable();
            $table->foreignId('verified_by')->nullable()->constrained('users')->nullOnDelete();
            $table->timestamp('verified_at')->nullable();
            $table->foreignId('link_request_id')->nullable()->constrained('guardian_link_requests')->nullOnDelete();
            $table->timestamp('expires_at')->nullable();
            $table->timestamp('revoked_at')->nullable();
            $table->foreignId('revoked_by')->nullable()->constrained('users')->nullOnDelete();
            $table->text('revoke_reason')->nullable();
        });

        // Links made before this workflow existed were made by a Main Admin
        // without recorded evidence; say so instead of inventing it.
        DB::table('guardian_students')->update([
            'verification_method' => 'legacy',
            'verified_at' => DB::raw('created_at'),
        ]);

        Schema::table('guardian_students', function (Blueprint $table) {
            $table->dropUnique(['guardian_id', 'student_id']);
        });
        // Partial unique index: PostgreSQL and SQLite both support it.
        DB::statement('CREATE UNIQUE INDEX guardian_students_active_unique ON guardian_students (guardian_id, student_id) WHERE revoked_at IS NULL');
    }

    public function down(): void
    {
        if (DB::table('guardian_students')->whereNotNull('revoked_at')->exists()) {
            throw new RuntimeException('Revoked guardian links exist; rolling back would turn them back on. Remove them deliberately first.');
        }

        DB::statement('DROP INDEX guardian_students_active_unique');
        Schema::table('guardian_students', function (Blueprint $table) {
            $table->unique(['guardian_id', 'student_id']);
            $table->dropConstrainedForeignId('link_request_id');
            $table->dropConstrainedForeignId('verified_by');
            $table->dropConstrainedForeignId('revoked_by');
            $table->dropColumn(['verification_method', 'verification_reason', 'verified_at', 'expires_at', 'revoked_at', 'revoke_reason']);
        });
        Schema::dropIfExists('guardian_link_requests');
    }
};
