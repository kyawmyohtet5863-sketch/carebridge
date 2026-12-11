<?php

namespace App\Http\Controllers\Api\V1;

use App\Exceptions\CodedValidationException;
use App\Http\Controllers\Controller;
use App\Models\PublicationPolicy;
use App\Services\AuditLogger;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;

/**
 * The publishing rule: whether someone may publish a report they prepared
 * themselves. Main Admin only, always with a reason, and audited (planning
 * report v1.1, sections 5 and 6).
 */
class PublicationPolicyController extends Controller
{
    public function __construct(private readonly AuditLogger $audit) {}

    /** GET /publication-policy */
    public function show(): JsonResponse
    {
        return $this->present();
    }

    /** PUT /publication-policy { allows_own_reports, reason }: adds a version of the rule. */
    public function update(Request $request): JsonResponse
    {
        $data = $request->validate([
            'allows_own_reports' => ['required', 'boolean'],
            'reason' => ['required', 'string', 'max:500'],
        ]);
        $allows = $request->boolean('allows_own_reports');

        DB::transaction(function () use ($request, $data, $allows) {
            if (PublicationPolicy::current()->allows_own_reports === $allows) {
                throw CodedValidationException::withCodes(['allows_own_reports' => [
                    'publication_policy_unchanged', 'This is already the rule.',
                ]]);
            }
            $policy = PublicationPolicy::create([
                'allows_own_reports' => $allows,
                'reason' => $data['reason'],
                'created_by' => $request->user()->id,
            ]);
            $this->audit->created('publication_policy', $policy);
        });

        return $this->present();
    }

    private function present(): JsonResponse
    {
        $policies = PublicationPolicy::query()->with('author')->orderByDesc('id')->get();

        return response()->json(['data' => [
            'allows_own_reports' => $policies->first()->allows_own_reports,
            // Every change, newest first. The default the system started with is not one.
            'changes' => $policies->whereNotNull('created_by')->map(fn (PublicationPolicy $p) => [
                'id' => $p->id,
                'allows_own_reports' => $p->allows_own_reports,
                'reason' => $p->reason,
                'changed_by' => $p->author?->name,
                'changed_at' => $p->created_at->toIso8601String(),
            ])->values(),
        ]]);
    }
}
