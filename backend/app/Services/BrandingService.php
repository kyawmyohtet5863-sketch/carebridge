<?php

namespace App\Services;

use App\Exceptions\BrandingChangedException;
use App\Exceptions\CodedValidationException;
use App\Models\Branding;
use App\Models\BrandingLogo;
use App\Models\User;
use Illuminate\Support\Facades\DB;

/**
 * School branding (planning report v1.1, section 6):
 * edit draft -> preview -> validate -> publish.
 *
 * - There is one draft, shared by everyone who may edit it. Every step names
 *   the draft revision it is based on, so nobody overwrites or publishes
 *   changes they have not seen.
 * - Publishing copies the draft to a new version. Versions are never changed:
 *   going back to an earlier one, or to the CareBridge default (version 0),
 *   puts it in the draft to be previewed and published like any other change.
 * - Only a name, a logo and two colours can be chosen: no CSS, no scripts.
 */
class BrandingService
{
    public function __construct(private readonly AuditLogger $audit) {}

    public function draft(): Branding
    {
        return Branding::query()->whereNull('version')->with(['logo', 'updater'])->firstOrFail();
    }

    /** @param array{name: string|null, primary_color: string|null, accent_color: string|null} $choices */
    public function update(User $user, int $revision, array $choices): void
    {
        foreach (['primary', 'accent'] as $role) {
            $color = $choices["{$role}_color"];
            $color = $color === null ? null : strtolower($color);
            // Picking the default colour means the default scale, exactly.
            $choices["{$role}_color"] = $color === config("branding.colors.{$role}.700") ? null : $color;
        }
        $this->change($user, $revision, 'draft_updated', $choices);
    }

    public function setLogo(User $user, int $revision, string $file): void
    {
        $png = LogoImage::clean($file);

        DB::transaction(function () use ($user, $revision, $png) {
            // Lock first: an unused logo may be removed by another change at the same time.
            $this->lockedDraft($revision);
            $logo = BrandingLogo::firstOrCreate(['hash' => hash('sha256', $png)], ['data' => base64_encode($png)]);
            $this->change($user, $revision, 'draft_updated', ['logo_id' => $logo->id]);
        });
    }

    public function removeLogo(User $user, int $revision): void
    {
        $this->change($user, $revision, 'draft_updated', ['logo_id' => null]);
    }

    /** Put a published version, or the CareBridge default (0), in the draft. */
    public function restore(User $user, int $revision, int $version): void
    {
        $source = $version === 0
            ? Branding::carebridge()
            : Branding::query()->where('version', $version)->first();
        if ($source === null) {
            throw CodedValidationException::withCodes(['version' => ['exists', 'This version was not found.']]);
        }
        $this->change($user, $revision, 'draft_restored', $source->choices(), ['from_version' => $version]);
    }

    public function publish(User $user, int $revision): void
    {
        DB::transaction(function () use ($user, $revision) {
            $draft = $this->lockedDraft($revision);
            if ($problems = $this->problems($draft)) {
                throw CodedValidationException::withCodes($problems);
            }
            $current = Branding::current();
            if (! $this->differs($draft, $current)) {
                abort(409, 'The draft is the same as the published branding.');
            }

            $published = new Branding;
            $published->forceFill($draft->choices());
            $published->version = $current->version + 1;
            $published->updated_by = $user->id;
            $published->published_at = now();
            $published->save();
            $this->audit->record('branding.published', $published, $current->choices(), [
                'version' => $published->version, ...$published->choices(),
            ]);
        });
    }

    public function differs(Branding $a, Branding $b): bool
    {
        return $a->choices() !== $b->choices();
    }

    /**
     * What must be fixed before the draft can be published.
     *
     * @return array<string, array{0: string, 1: string}> field => [code, English message]
     */
    public function problems(Branding $draft): array
    {
        $problems = [];
        if ($draft->name !== null && self::looksLikeZawgyi($draft->name)) {
            $problems['name'] = ['myanmar_encoding', 'This name is not typed in standard Myanmar Unicode, so many devices cannot show it correctly. Type it again with a Unicode keyboard.'];
        }
        foreach (['primary_color', 'accent_color'] as $field) {
            if ($draft->$field !== null && BrandPalette::lowestContrast($draft->$field) < BrandPalette::MIN_CONTRAST) {
                $problems[$field] = ['color_contrast', 'Text in this colour is too hard to read. Choose a darker colour.'];
            }
        }

        return $problems;
    }

    /**
     * Zawgyi stores Myanmar letters in the order they look, Unicode in the
     * order they are said. So in Unicode a vowel or medial sign never starts
     * a word, and the sign U+1031 never follows another vowel sign, tone mark or asat.
     */
    private static function looksLikeZawgyi(string $text): bool
    {
        return preg_match('/(?:^|[^\p{Myanmar}\p{Cf}])[\x{102B}-\x{103E}]|[\x{102B}-\x{1038}\x{103A}]\x{1031}/u', $text) === 1;
    }

    /**
     * @param  array<string, mixed>  $choices
     * @param  array<string, mixed>  $context  extra facts for the audit log
     */
    private function change(User $user, int $revision, string $action, array $choices, array $context = []): void
    {
        DB::transaction(function () use ($user, $revision, $action, $choices, $context) {
            $draft = $this->lockedDraft($revision);
            $before = $draft->choices();
            $draft->forceFill($choices);
            if (! $draft->isDirty()) {
                return;
            }
            $draft->revision++;
            $draft->updated_by = $user->id;
            $draft->save();
            $this->audit->record("branding.{$action}", $draft, $before, [...$draft->choices(), ...$context]);

            // Logos that were tried in a draft but never published.
            BrandingLogo::query()->whereDoesntHave('brandings')->delete();
        });
    }

    private function lockedDraft(int $revision): Branding
    {
        $draft = Branding::query()->whereNull('version')->lockForUpdate()->firstOrFail();
        if ($draft->revision !== $revision) {
            throw new BrandingChangedException('The branding draft has changed.');
        }

        return $draft;
    }
}
