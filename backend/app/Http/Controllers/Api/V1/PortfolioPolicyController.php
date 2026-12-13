<?php

namespace App\Http\Controllers\Api\V1;

use App\Exceptions\CodedValidationException;
use App\Http\Controllers\Controller;
use App\Models\PortfolioPolicy;
use App\Services\AuditLogger;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;
use Illuminate\Validation\Rule;

/**
 * Portfolio sharing (planning report v1.1, section 6): whom authors may share
 * growth entries with, and who is ticked in advance. Main Admin only, always
 * with a reason, and audited.
 *
 * It governs sharing from now on. It reads nothing and overrides nobody:
 * administrators still have no access to portfolio entries, drafts stay
 * private, and entries already shared keep their audience until their
 * author changes it or withdraws them.
 */
class PortfolioPolicyController extends Controller
{
    public function __construct(private readonly AuditLogger $audit) {}

    /** GET /portfolio-policy */
    public function show(): JsonResponse
    {
        return $this->present();
    }

    /** PUT /portfolio-policy { share_with_guardians, share_with_teachers, preselect, reason }: adds a version. */
    public function update(Request $request): JsonResponse
    {
        $data = $request->validate([
            'share_with_guardians' => ['required', 'boolean'],
            'share_with_teachers' => ['required', 'boolean'],
            'preselect' => ['required', Rule::in(PortfolioPolicy::PRESELECT)],
            'reason' => ['required', 'string', 'max:500'],
        ]);
        $rule = [
            'share_with_guardians' => $request->boolean('share_with_guardians'),
            'share_with_teachers' => $request->boolean('share_with_teachers'),
            'preselect' => $data['preselect'],
        ];
        if (! $rule['share_with_guardians'] && ! $rule['share_with_teachers']) {
            $rule['preselect'] = 'none'; // nobody to tick while sharing is paused
        } elseif ($rule['preselect'] === 'family' && ! $rule['share_with_guardians']) {
            throw CodedValidationException::withCodes(['preselect' => [
                'portfolio_preselect_not_allowed', 'The family cannot be ticked in advance while sharing with the family is not allowed.',
            ]]);
        }

        DB::transaction(function () use ($request, $data, $rule) {
            $current = PortfolioPolicy::query()->lockForUpdate()->orderByDesc('id')->firstOrFail();
            if ($current->only(array_keys($rule)) === $rule) {
                throw CodedValidationException::withCodes(['preselect' => [
                    'portfolio_policy_unchanged', 'This is already the rule.',
                ]]);
            }
            $policy = PortfolioPolicy::create([...$rule, 'reason' => $data['reason'], 'created_by' => $request->user()->id]);
            $this->audit->created('portfolio_policy', $policy);
        });

        return $this->present();
    }

    private function present(): JsonResponse
    {
        $policies = PortfolioPolicy::query()->with('author')->orderByDesc('id')->get();

        return response()->json(['data' => [
            ...$policies->first()->summary(),
            // Every change, newest first. The default the system started with is not one.
            'changes' => $policies->whereNotNull('created_by')->map(fn (PortfolioPolicy $p) => [
                'id' => $p->id,
                ...$p->summary(),
                'reason' => $p->reason,
                'changed_by' => $p->author?->name,
                'changed_at' => $p->created_at->toIso8601String(),
            ])->values(),
        ]]);
    }
}
